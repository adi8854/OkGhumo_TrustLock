"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Headphones, Mic, MicOff, PhoneCall, PhoneOff, Send, Volume2, VolumeX } from "lucide-react";
import type { AgentDecision, OperatorId, SoftHoldInfo, VantiqState } from "@/lib/rulesEngine";

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start(): void;
  abort(): void;
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
type Props = { queueControls: React.ReactNode; onContact: (phone: string) => void; operatorId: OperatorId; onState: (state: VantiqState) => void; sampleSlot: string };
type Session = { id: string; demo: boolean; phone: string };
type Turn = { speaker: "Caller" | "Booking desk"; text: string };
type Reply = { ok: boolean; decision: AgentDecision; state: VantiqState; reply?: string;
  silent?: boolean; softHold?: SoftHoldInfo; payment?: { status: string; link: string } };

export default function VoiceCallPanel(props: Props) {
  const [phone, setPhone] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  function start(demo: boolean) {
    const digits = phone.replace(/\D/g, "").slice(-10);
    const id = crypto.getRandomValues(new Uint32Array(4)).join("-");
    const contact = !demo && digits ? "+91" + digits : "call-" + id;
    props.onContact(contact);
    setSession({ id, demo, phone: contact });
  }
  if (session) return <ActiveCall {...props} session={session} onEnd={() => setSession(null)} />;
  return <><form className="call-idle" onSubmit={e => { e.preventDefault(); start(false); }}>
    <span className="call-icon"><Headphones size={28}/></span>
    <h3>24/7 AI Booking Desk</h3>
    <label>WhatsApp number <small>(optional, for your token link)</small>
      <input type="tel" autoComplete="tel" placeholder="+91" value={phone}
        pattern="(\+91[ ]?)?[6-9][0-9]{9}" onChange={e => setPhone(e.target.value)} /></label>
    <button className="call-primary"><PhoneCall size={16}/>Start Voice Call</button>
    <button type="button" onClick={() => start(true)}>Simulate Sample Call</button>
  </form><div className="call-queue">{props.queueControls}</div></>;
}

function ActiveCall({ session, queueControls, operatorId, sampleSlot, onState, onEnd }: Props & { session: Session; onEnd: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [interim, setInterim] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [micMuted, setMicMuted] = useState(session.demo);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [notice, setNotice] = useState("");
  const [escalated, setEscalated] = useState(false);
  const [result, setResult] = useState<Reply | null>(null);
  const [speech, setSpeech] = useState("");
  const [demoIndex, setDemoIndex] = useState(session.demo ? 0 : -1);
  const [script] = useState(() => {
    const rafting = operatorId === "shanti_rishikesh";
    return ["Hi!", `I'd like to book ${rafting ? "river rafting" : "a badminton court"} at ${sampleSlot} for ${rafting ? "4 people" : "1 person"}.`,
      rafting ? "Our youngest is 22 and our weight range is 55 to 75 kg." : "I am 24 years old."];
  });
  const pending = useRef<AbortController | null>(null);
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const began = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => { clearInterval(timer); pending.current?.abort(); };
  }, []);
  useEffect(() => { if (feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [turns, interim, result, notice]);

  async function send(text: string) {
    text = text.trim();
    if (!text || pending.current || escalated) return;
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setInput(""); setInterim(""); setSpeech(""); setNotice("");
    setTurns(prev => [...prev, { speaker: "Caller", text }]);
    try {
      const response = await fetch("/api/agent", { method: "POST", signal: request.signal,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({
          action: "chat", operatorId, channel: "call", callId: session.id, message: text, demo: session.demo,
          phone: session.phone, name: session.demo ? "Sample caller" : "Phone caller",
        }) });
      const data: Reply = await response.json();
      if (!response.ok || !data.ok) throw new Error("Call request failed");
      if (request.signal.aborted) return;
      onState(data.state);
      const paused = data.silent || data.decision.mode === "human";
      if (paused) { setEscalated(true); setDemoIndex(-1); }
      if (data.payment) setResult(data);
      if (data.reply) {
        const reply = data.reply;
        setTurns(prev => [...prev, { speaker: "Booking desk", text: reply }]);
        if (!paused) setSpeech(reply);
      }
    } catch {
      if (!request.signal.aborted) {
        setNotice("Connection interrupted. Check the transcript and inventory before retrying.");
        setDemoIndex(-1);
      }
    } finally {
      pending.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }
  const submitTurn = useEffectEvent(send);
  useEffect(() => {
    if (demoIndex < 0 || demoIndex >= script.length || busy || speaking || speech || escalated) return;
    const timer = setTimeout(() => {
      setDemoIndex(demoIndex + 1);
      void submitTurn(script[demoIndex]);
    }, 700);
    return () => clearTimeout(timer);
  }, [demoIndex, script, busy, speaking, speech, escalated]);

  useEffect(() => {
    if (!speech) return;
    if (voiceMuted || !window.speechSynthesis || !window.SpeechSynthesisUtterance) { setSpeech(""); return; }
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(speech);
    utterance.lang = "en-IN";
    utterance.voice = synth.getVoices().find(v => v.lang.toLowerCase() === "en-in") ?? null;
    const done = () => { setSpeaking(false); setSpeech(""); };
    utterance.onend = utterance.onerror = done;
    setSpeaking(true);
    // Some browsers omit the end event when system audio is unavailable.
    const timeout = setTimeout(done, Math.max(8000, speech.length * 140));
    try { synth.speak(utterance); } catch { done(); }
    return () => {
      clearTimeout(timeout); utterance.onend = utterance.onerror = null;
      synth.cancel(); setSpeaking(false);
    };
  }, [speech, voiceMuted]);

  useEffect(() => {
    if (micMuted || busy || speech || speaking || escalated || session.demo) return;
    const browser = window as SpeechWindow;
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    function unavailable() { setMicMuted(true); setNotice("Microphone unavailable. Type a message to continue."); }
    if (!Speech) { unavailable(); return; }
    const mic = new Speech();
    mic.lang = "en-IN"; mic.interimResults = true;
    let finished = false;
    let restart: ReturnType<typeof setTimeout>;
    function listen() {
      try { mic.start(); setListening(true); } catch { finished = true; unavailable(); }
    }
    mic.onresult = event => {
      const item = event.results[event.results.length - 1];
      if (finished || !item) return;
      if (item.isFinal) { finished = true; void submitTurn(item[0].transcript); }
      else setInterim(item[0].transcript);
    };
    mic.onerror = e => { if (e.error !== "no-speech") { finished = true; unavailable(); } };
    mic.onend = () => { setListening(false); if (!finished) restart = setTimeout(listen, 200); };
    listen();
    return () => {
      finished = true; clearTimeout(restart); mic.onresult = mic.onerror = mic.onend = null;
      mic.abort(); setListening(false); setInterim("");
    };
  }, [micMuted, busy, speech, speaking, escalated, session.demo]);

  const holdActive = result?.softHold && result.softHold.expiresAtMs > Date.now();
  const clock = [Math.floor(elapsed / 60), elapsed % 60].map(n => String(n).padStart(2, "0")).join(":");
  return <section className="call-active" aria-label="Voice call">
    <header><strong>Connected · {clock}</strong><span className="call-indicator" data-live={listening}>
      {speaking ? "Speaking" : listening ? "Listening" : busy ? "Checking…" : session.demo ? "Sample call" : "Mic paused"}</span></header>
    <div className="call-actions">
      <button disabled={session.demo || escalated} aria-pressed={micMuted} onClick={() => setMicMuted(!micMuted)}>
        {micMuted ? <MicOff/> : <Mic/>}{micMuted ? "Unmute Mic" : "Mute Mic"}</button>
      <button aria-pressed={voiceMuted} onClick={() => setVoiceMuted(!voiceMuted)}>
        {voiceMuted ? <VolumeX/> : <Volume2/>}{voiceMuted ? "Unmute Voice" : "Mute Voice"}</button>
      <button className="call-end" onClick={onEnd}><PhoneOff/>End Call</button>
    </div>
    {escalated && <div className="safety-banner" role="alert">Escalated to Human Manager</div>}
    <div className="thread" role="log" aria-label="Call transcript" ref={feed}>
      {turns.map((turn, i) => <div className={"message " + (turn.speaker === "Caller" ? "user" : "ai")} key={i}>
        <small>{turn.speaker}</small><p>{turn.text}</p></div>)}
      {queueControls}
      {interim && <p>{interim}…</p>}
      {notice && <p role="status">{notice}</p>}
      {holdActive && result?.softHold && result.payment && <div className="call-confirm" role="status">
        <strong>Slot Locked via Call · {result.payment.status === "sent" ? "₹200 UPI Token Link auto-sent to WhatsApp" :
          result.payment.status === "simulated" ? "WhatsApp token link simulated" : "WhatsApp delivery unavailable"}</strong>
        <small>{result.softHold.partySize} × ₹{result.softHold.tokenPerHead} · 15-minute hold</small>
        {!session.demo && <a href={result.payment.link}>Pay ₹{result.softHold.totalToken} via UPI</a>}
      </div>}
    </div>
    <form className="composer chat-controls" onSubmit={e => { e.preventDefault(); setDemoIndex(-1); void send(input); }}>
      <input aria-label="Type a call message" placeholder="Type a quick message…" value={input} disabled={escalated} onChange={e => setInput(e.target.value)}/>
      <button aria-label="Send call message" disabled={!input.trim() || escalated || busy}><Send size={16}/></button>
    </form>
  </section>;
}
