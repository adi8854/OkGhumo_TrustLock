"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Headphones, Mic, MicOff, PhoneCall, PhoneOff, Send, Volume2, VolumeX } from "lucide-react";
import type { AgentDecision, OperatorId, SoftHoldInfo, VantiqState } from "@/lib/rulesEngine";

import type Vapi from "@vapi-ai/web";

const publicKey = process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY?.trim();
const assistantId = process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID?.trim();
const toolInstructions = "For every caller turn, call trustlock_booking_engine exactly once with the caller's verbatim words before responding. Speak only its decision. Follow its manager takeover instruction and stop automated booking.";

type Props = { takeover: boolean; holdCard: React.ReactNode; queueControls: React.ReactNode; onContact: (phone: string) => void; operatorId: OperatorId; onState: (state: VantiqState) => void; sampleSlot: string };
type Session = { id: string; demo: boolean; phone: string };
type Turn = { speaker: "Caller" | "Booking desk"; text: string };
type Reply = { ok: boolean; decision: AgentDecision; state: VantiqState; reply?: string;
  silent?: boolean; softHold?: SoftHoldInfo; payment?: { status: string; link: string } };

export default function VoiceCallPanel(props: Props) {
  const [phone, setPhone] = useState("");
  const [session, setSession] = useState<Session | null>(null);
  const [failure, setFailure] = useState("");
  function start(demo: boolean) {
    if (!demo && (!publicKey || !assistantId)) return;
    setFailure("");
    const digits = phone.replace(/\D/g, "").slice(-10);
    const id = crypto.getRandomValues(new Uint32Array(4)).join("-");
    const contact = !demo && digits ? "+91" + digits : "call-" + id;
    props.onContact(contact);
    setSession({ id, demo, phone: contact });
  }
  if (session) return <ActiveCall {...props} session={session} onEnd={error => { setFailure(error ?? ""); setSession(null); }} />;
  return <><form className="call-idle" onSubmit={e => { e.preventDefault(); start(false); }}>
    <span className="call-icon"><Headphones size={28}/></span>
    <h3>24/7 AI Booking Desk</h3>
    <label>WhatsApp number <small>(optional, for your token link)</small>
      <input type="tel" autoComplete="tel" placeholder="+91" value={phone}
        pattern="(\+91[ ]?)?[6-9][0-9]{9}" onChange={e => setPhone(e.target.value)} /></label>
    {!publicKey || !assistantId ? <small>Add Vapi keys in .env.local for live voice</small> : null}
    {failure && <p role="alert">{failure}</p>}
    {props.takeover && <p className="safety-banner">Escalated to Human Manager</p>}
    <button disabled={!publicKey || !assistantId} className="call-primary"><PhoneCall size={16}/>Start Voice Call</button>
    <button type="button" onClick={() => start(true)}>Simulate Sample Call</button>
  </form><div className="call-queue">{props.queueControls}</div></>;
}

function ActiveCall({ session, queueControls, takeover, holdCard, operatorId, sampleSlot, onState, onEnd }: Props & { session: Session; onEnd: (error?: string) => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const vapi = useRef<Vapi | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(() => session.demo ? Date.now() : null);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [micMuted, setMicMuted] = useState(session.demo);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [notice, setNotice] = useState("");
  const [demoEscalated, setEscalated] = useState(false);
  const escalated = session.demo ? demoEscalated : takeover;
  const listening = !session.demo && startedAt !== null && !speaking && !micMuted && !escalated;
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
    if (startedAt === null) return;
    const began = startedAt;
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - began) / 1000)), 1000);
    return () => { clearInterval(timer); pending.current?.abort(); };
  }, [startedAt]);
  useEffect(() => { if (feed.current) feed.current.scrollTop = feed.current.scrollHeight; }, [turns, result, notice]);

  async function send(text: string) {
    text = text.trim();
    if (!text || pending.current || escalated) return;
    if (!session.demo) {
      if (!vapi.current || startedAt === null) return;
      vapi.current.send({ type: "add-message", message: { role: "user", content: text }, triggerResponseEnabled: true });
      setInput("");
      setTurns(prev => [...prev, { speaker: "Caller", text }]);
      return;
    }
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setInput(""); setSpeech(""); setNotice("");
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

  const finish = useEffectEvent((error?: string) => onEnd(error));
  useEffect(() => {
    if (session.demo || !publicKey || !assistantId) return;
    const key = publicKey;
    const assistant = assistantId;
    let disposed = false;
    let client: Vapi | undefined;
    function close(error?: string) {
      if (disposed) return;
      disposed = true;
      finish(error);
    }
    const fail = () => close("Voice connection failed. Check microphone access or try the sample call.");
    async function connect() {
      const { default: VapiClient } = await import("@vapi-ai/web");
      if (disposed) return;
      client = new VapiClient(key);
      vapi.current = client;
      client.on("error", fail);
      client.on("call-start", () => {
        if (disposed) return;
        setStartedAt(Date.now());
        client?.send({ type: "add-message", message: { role: "system", content: toolInstructions }, triggerResponseEnabled: false });
      });
      client.on("speech-start", () => { if (!disposed) setSpeaking(true); });
      client.on("speech-end", () => { if (!disposed) setSpeaking(false); });
      client.on("call-end", () => close());
      client.on("message", msg => {
        if (!disposed && msg?.type === "transcript" && msg.transcriptType === "final" &&
            (msg.role === "user" || msg.role === "assistant") && typeof msg.transcript === "string" && msg.transcript.trim()) {
          setTurns(prev => [...prev, { speaker: msg.role === "user" ? "Caller" : "Booking desk", text: msg.transcript }]);
        }
      });
      const call = await client.start(assistant, {
        variableValues: { operatorId, contact: session.phone, sessionId: session.id },
        "tools:append": [{
          type: "function", async: false,
          server: { url: process.env.NEXT_PUBLIC_VAPI_WEBHOOK_URL || new URL("/api/vapi", window.location.origin).href },
          function: { name: "trustlock_booking_engine", description: toolInstructions,
            parameters: { type: "object", required: ["customerMessage"], properties: {
              customerMessage: { type: "string", description: "The complete latest customer utterance, verbatim." },
              operatorId: { type: "string", enum: [operatorId] },
            } },
          },
        }],
      });
      if (disposed) await client.stop();
      else if (!call) fail();
    }
    void connect().catch(fail);
    return () => {
      disposed = true;
      vapi.current = null;
      if (client) {
        client.removeAllListeners();
        client.on("error", () => {}); // Late SDK errors can arrive during teardown.
        void client.stop().catch(() => {});
      }
    };
  }, [session, operatorId]);

  useEffect(() => {
    if (!session.demo && startedAt !== null) {
      vapi.current?.setMuted(escalated || micMuted);
      vapi.current?.setVolume(escalated || voiceMuted ? 0 : 1);
    }
  }, [session.demo, startedAt, escalated, micMuted, voiceMuted]);

  const holdActive = result?.softHold && result.softHold.expiresAtMs > Date.now();
  const clock = [Math.floor(elapsed / 60), elapsed % 60].map(n => String(n).padStart(2, "0")).join(":");
  return <section className="call-active" aria-label="Voice call">
    <header><strong>{startedAt === null ? "Connecting…" : "Connected · " + clock}</strong><span className="call-indicator" data-live={speaking || listening}>
      {speaking ? "Speaking" : listening ? "Listening" : busy ? "Checking…" : session.demo ? "Sample call" : "Mic paused"}</span></header>
    <div className="call-actions">
      <button disabled={session.demo || escalated || startedAt === null} aria-pressed={micMuted} onClick={() => setMicMuted(!micMuted)}>
        {micMuted ? <MicOff/> : <Mic/>}{micMuted ? "Unmute Mic" : "Mute Mic"}</button>
      <button aria-pressed={voiceMuted} onClick={() => setVoiceMuted(!voiceMuted)}>
        {voiceMuted ? <VolumeX/> : <Volume2/>}{voiceMuted ? "Unmute Voice" : "Mute Voice"}</button>
      <button className="call-end" onClick={() => onEnd()}><PhoneOff/>End Call</button>
    </div>
    {escalated && <div className="safety-banner" role="alert">Escalated to Human Manager</div>}
    <div className="thread" role="log" aria-label="Call transcript" ref={feed}>
      {turns.map((turn, i) => <div className={"message " + (turn.speaker === "Caller" ? "user" : "ai")} key={i}>
        <small>{turn.speaker}</small><p>{turn.text}</p></div>)}
      {queueControls}
      {!session.demo && holdCard}
      {notice && <p role="status">{notice}</p>}
      {holdActive && result?.softHold && result.payment && <div className="call-confirm" role="status">
        <strong>Slot Locked via Call · {result.payment.status === "sent" ? "₹200 UPI Token Link auto-sent to WhatsApp" :
          result.payment.status === "simulated" ? "WhatsApp token link simulated" : "WhatsApp delivery unavailable"}</strong>
        <small>{result.softHold.partySize} × ₹{result.softHold.tokenPerHead} · 15-minute hold</small>
        {!session.demo && <a href={result.payment.link}>Pay ₹{result.softHold.totalToken} via UPI</a>}
      </div>}
    </div>
    <form className="composer chat-controls" onSubmit={e => { e.preventDefault(); setDemoIndex(-1); void send(input); }}>
      <input aria-label="Type a call message" placeholder="Type a quick message…" value={input} disabled={escalated || startedAt === null} onChange={e => setInput(e.target.value)}/>
      <button aria-label="Send call message" disabled={!input.trim() || escalated || busy}><Send size={16}/></button>
    </form>
  </section>;
}
