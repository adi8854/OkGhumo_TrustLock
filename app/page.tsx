"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FlaskConical,
  IndianRupee,
  LayoutDashboard,
  MessageSquare,
  PhoneCall,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  User,
  Users,
  Waves,
} from "lucide-react";
import type { AgentDecision, VantiqState } from "@/lib/rulesEngine";

interface ChatMessage {
  id: string;
  sender: "user" | "ai";
  text: string;
  timestamp: string;
  outcome?: AgentDecision["outcome"];
}

interface DemoPreset {
  id: string;
  label: string;
  message: string;
}

const DEFAULT_NAME = "Guest";
const DEFAULT_PHONE = "+91-98765-43210";

const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "group-6",
    label: "Group 6→9 (1: Book 6)",
    message: "Book 12 PM Rafting for 6",
  },
  {
    id: "group-9",
    label: "Group 6→9 (2: Make it 9)",
    message: "Actually make it 9 people",
  },
  {
    id: "bungee-14",
    label: "14yo Bungee",
    message: "Can my 14yo do Bungee?",
  },
  {
    id: "child-9",
    label: "11th person + 9yo daughter",
    message: "Adding an 11th person + my 9 year old daughter to 12 PM Rafting",
  },
];

function createWelcomeMessage(name: string): ChatMessage {
  return {
    id: "welcome-msg",
    sender: "ai",
    text: `Namaste ${name || "Guest"}! Welcome to Shanti Adventures (Rishikesh). River Rafting (09:00, 12:00, 15:00), Bungee Jumping (10:00, 14:00), and Camp Combo (09:00) are open. How can I help?`,
    timestamp: "Live",
  };
}

function formatCountdown(targetMs: number | undefined, nowMs: number): string | null {
  if (!targetMs || targetMs <= nowMs) return null;
  const totalSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function outcomeBadge(outcome?: AgentDecision["outcome"]) {
  if (!outcome) return null;
  const map: Record<AgentDecision["outcome"], { label: string; cls: string }> = {
    booked: {
      label: "BOOKED",
      cls: "bg-[#B6FF3B]/15 text-[#B6FF3B] border-[#B6FF3B]/40",
    },
    updated: {
      label: "MEMORY UPDATED",
      cls: "bg-[#B6FF3B]/15 text-[#B6FF3B] border-[#B6FF3B]/40",
    },
    safety_refused: {
      label: "SAFETY BLOCK",
      cls: "bg-[#ef4444]/15 text-[#ef4444] border-[#ef4444]/40",
    },
    critical_escalated: {
      label: "RED ALERT · MANAGER NOTIFIED",
      cls: "bg-[#ef4444]/20 text-[#ef4444] border-[#ef4444]/60",
    },
    slot_full: {
      label: "SLOT FULL",
      cls: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    },
    inquiry: {
      label: "LIVE AVAILABILITY",
      cls: "bg-white/10 text-white border-white/20",
    },
    needs_details: {
      label: "NEEDS DETAILS",
      cls: "bg-white/10 text-white border-white/20",
    },
  };
  const cfg = map[outcome];
  return (
    <span
      className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wider ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export default function VantiqDashboardPage() {
  const [activeTab, setActiveTab] = useState<"whatsapp" | "owner">("whatsapp");
  const [state, setState] = useState<VantiqState | null>(null);
  const [customerName, setCustomerName] = useState<string>(DEFAULT_NAME);
  const [customerPhone, setCustomerPhone] = useState<string>(DEFAULT_PHONE);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(DEFAULT_NAME),
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [unreadCriticalCount, setUnreadCriticalCount] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const msgSeqRef = useRef<number>(0);
  const prevAlertIdsRef = useRef<Set<string>>(new Set());

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    let active = true;
    fetch("/api/agent", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: VantiqState | null) => {
        if (active && data) {
          setState(data);
          setNowMs(Date.now());
          prevAlertIdsRef.current = new Set(data.ownerAlerts.map((a) => a.id));
        }
      })
      .catch(() => {});

    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, activeTab]);

  const applyNewState = (nextState: VantiqState) => {
    const newAlerts = nextState.ownerAlerts.filter(
      (a) => a.status === "open" && !prevAlertIdsRef.current.has(a.id)
    );
    prevAlertIdsRef.current = new Set(nextState.ownerAlerts.map((a) => a.id));

    if (newAlerts.length > 0 && activeTab === "whatsapp") {
      setUnreadCriticalCount((prev) => prev + newAlerts.length);
    }
    setState(nextState);
  };

  const handleTabChange = (tab: "whatsapp" | "owner") => {
    setActiveTab(tab);
    if (tab === "owner") {
      setUnreadCriticalCount(0);
    }
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const cleanName = customerName.trim() || DEFAULT_NAME;
    const cleanPhone = customerPhone.trim() || DEFAULT_PHONE;

    const nowLabel = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

    msgSeqRef.current += 1;
    const userMsg: ChatMessage = {
      id: `u-${msgSeqRef.current}`,
      sender: "user",
      text,
      timestamp: nowLabel,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "chat",
          message: text,
          phone: cleanPhone,
          name: cleanName,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        reply?: string;
        decision?: AgentDecision;
        state?: VantiqState;
        error?: string;
      };

      if (data.state) applyNewState(data.state);

      msgSeqRef.current += 1;
      const aiMsg: ChatMessage = {
        id: `a-${msgSeqRef.current}`,
        sender: "ai",
        text: data.reply ?? data.error ?? "Unable to process message.",
        timestamp: new Date().toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }),
        outcome: data.decision?.outcome,
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch {
      showToast("Network error contacting VantiQ API.");
    } finally {
      setSending(false);
    }
  };

  const runDashboardAction = async (
    actionKey: string,
    payload: Record<string, unknown>
  ) => {
    setBusyAction(actionKey);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        state?: VantiqState;
      };
      if (data.state) applyNewState(data.state);
      if (data.message) showToast(data.message);
      if (payload.action === "reset") {
        setCustomerName(DEFAULT_NAME);
        setCustomerPhone(DEFAULT_PHONE);
        setMessages([createWelcomeMessage(DEFAULT_NAME)]);
        setUnreadCriticalCount(0);
      }
    } catch {
      showToast("Failed to execute action.");
    } finally {
      setBusyAction(null);
    }
  };

  const cleanPhone = customerPhone.trim() || DEFAULT_PHONE;
  const activeBooking = state?.bookings.find(
    (b) => b.phone === cleanPhone && b.status === "confirmed"
  );
  const isThreePmCancelled =
    state?.slots
      .filter((s) => s.slot === "15:00")
      .every((s) => s.status === "cancelled_river_rise") ?? false;

  const openAlertsCount = state?.kpis.criticalAlerts ?? 0;
  const tab2BadgeCount =
    unreadCriticalCount > 0 ? unreadCriticalCount : openAlertsCount;

  return (
    <div className="min-h-screen bg-[#0d1117] text-white font-sans flex flex-col">
      {/* Clean Top Header + 2 Big Tabs */}
      <header className="border-b border-[#30363d] bg-[#161b22]/95 backdrop-blur px-4 sm:px-6 pt-3 pb-3">
        <div className="max-w-6xl mx-auto flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="rounded bg-[#B6FF3B] px-2.5 py-1 text-xs font-black tracking-wider text-black">
                VantiQ
              </span>
              <div>
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                  VantiQ · OkGhumo AI Layer
                </h1>
                <p className="text-xs text-[#8b949e]">
                  Shanti Adventures (Rishikesh) · Gemini 2.5 Flash + Deterministic Rules
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {toast && (
                <span className="rounded-md border border-[#B6FF3B]/40 bg-[#B6FF3B]/10 px-3 py-1 text-xs font-medium text-[#B6FF3B]">
                  {toast}
                </span>
              )}
              <button
                onClick={() => runDashboardAction("reset", { action: "reset" })}
                disabled={busyAction === "reset"}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#30363d] bg-[#0d1117] px-3 py-1.5 text-xs font-semibold text-white hover:border-[#B6FF3B] hover:text-[#B6FF3B] transition cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Demo
              </button>
            </div>
          </div>

          {/* 2 Big Navigation Tabs */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleTabChange("whatsapp")}
              className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition cursor-pointer ${
                activeTab === "whatsapp"
                  ? "bg-[#B6FF3B] text-black border-[#B6FF3B]"
                  : "bg-[#0d1117] text-white border-[#30363d] hover:border-white/40"
              }`}
            >
              <MessageSquare className="h-4 w-4" />
              <span>Customer WhatsApp</span>
            </button>

            <button
              onClick={() => handleTabChange("owner")}
              className={`relative flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition cursor-pointer ${
                activeTab === "owner"
                  ? "bg-[#B6FF3B] text-black border-[#B6FF3B]"
                  : "bg-[#0d1117] text-white border-[#30363d] hover:border-white/40"
              }`}
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Owner / Receptionist Screen</span>
              {tab2BadgeCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#ef4444] text-[11px] font-black text-white shadow">
                  {tab2BadgeCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6">
        {activeTab === "whatsapp" ? (
          /* TAB 1: Customer WhatsApp */
          <section className="max-w-3xl mx-auto flex flex-col rounded-2xl border border-[#30363d] bg-[#161b22] overflow-hidden h-[calc(100vh-185px)] min-h-[560px]">
            {/* WhatsApp Header + Editable Guest Name & Phone */}
            <div className="border-b border-[#30363d] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white flex items-center gap-2">
                    <span className="inline-block h-2 w-2 rounded-full bg-[#B6FF3B]" />
                    New Customer (Guest) · WhatsApp Desk
                  </h2>
                  <p className="text-xs text-[#8b949e] mt-0.5">
                    Chat like a real customer—AI reads messages, plain rules lock live slots
                  </p>
                </div>

                {activeBooking && (
                  <span className="rounded-full border border-[#B6FF3B]/40 bg-[#B6FF3B]/10 px-2.5 py-1 text-[11px] font-semibold text-[#B6FF3B]">
                    Booked: {activeBooking.groupSize} seats · {activeBooking.activityName} ({activeBooking.slot})
                  </span>
                )}
              </div>

              {/* Editable Name & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex items-center gap-2 rounded-lg border border-[#30363d] bg-[#0d1117] px-3 py-1.5 text-xs">
                  <User className="h-3.5 w-3.5 text-[#8b949e] shrink-0" />
                  <span className="text-[#8b949e] shrink-0">Name:</span>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Guest"
                    className="w-full bg-transparent text-white font-medium focus:outline-none"
                  />
                </label>

                <label className="flex items-center gap-2 rounded-lg border border-[#30363d] bg-[#0d1117] px-3 py-1.5 text-xs">
                  <PhoneCall className="h-3.5 w-3.5 text-[#8b949e] shrink-0" />
                  <span className="text-[#8b949e] shrink-0">Phone:</span>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91-98765-43210"
                    className="w-full bg-transparent font-mono text-white font-medium focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Chat Feed */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0d1117]/70">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.sender === "user"
                        ? "bg-[#B6FF3B] text-black font-medium rounded-br-sm"
                        : "bg-[#161b22] text-white border border-[#30363d] rounded-bl-sm"
                    }`}
                  >
                    {msg.sender === "ai" && msg.outcome && (
                      <div className="mb-1.5">{outcomeBadge(msg.outcome)}</div>
                    )}
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>
                  <span className="mt-1 text-[10px] text-[#8b949e] px-1">
                    {msg.sender === "user" ? customerName || DEFAULT_NAME : "VantiQ AI"} ·{" "}
                    {msg.timestamp}
                  </span>
                </div>
              ))}
              {sending && (
                <div className="flex items-start">
                  <div className="rounded-2xl border border-[#30363d] bg-[#161b22] px-4 py-2 text-xs text-[#8b949e]">
                    Gemini 2.5 Flash reading message & checking live rules...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Chat Input + Collapsible Quick Demo Tests Bar Below Chat */}
            <div className="border-t border-[#30363d] bg-[#161b22] p-3 space-y-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(input);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Type a WhatsApp message (e.g. Book 12 PM Rafting for 4)..."
                  className="flex-1 rounded-xl border border-[#30363d] bg-[#0d1117] px-3.5 py-2.5 text-sm text-white placeholder-[#8b949e] focus:border-[#B6FF3B] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !input.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#B6FF3B] px-4 py-2.5 text-sm font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                  Send
                </button>
              </form>

              {/* Collapsible Quick Demo Tests Bar */}
              <div className="rounded-xl border border-[#30363d] bg-[#0d1117]">
                <button
                  type="button"
                  onClick={() => setDemoOpen((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-[#8b949e] hover:text-white transition cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <FlaskConical className="h-3.5 w-3.5 text-[#B6FF3B]" />
                    Quick Demo Tests
                  </span>
                  {demoOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                {demoOpen && (
                  <div className="px-3 pb-3 pt-1 flex flex-wrap gap-1.5 border-t border-[#30363d]">
                    {DEMO_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => void sendMessage(preset.message)}
                        disabled={sending}
                        className="rounded-lg border border-[#30363d] bg-[#161b22] px-2.5 py-1.5 text-[11px] font-medium text-white hover:border-[#B6FF3B] hover:text-[#B6FF3B] transition cursor-pointer disabled:opacity-50"
                        title={preset.message}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : (
          /* TAB 2: Owner / Receptionist Screen */
          <section className="flex flex-col gap-4">
            {/* Top KPI Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4">
                <div className="flex items-center justify-between text-xs text-[#8b949e]">
                  <span>Today&apos;s Revenue</span>
                  <IndianRupee className="h-3.5 w-3.5 text-[#B6FF3B]" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-white">
                  ₹{(state?.kpis.todaysRevenue ?? 0).toLocaleString("en-IN")}
                </div>
              </div>

              <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4">
                <div className="flex items-center justify-between text-xs text-[#8b949e]">
                  <span>Confirmed Seats</span>
                  <Users className="h-3.5 w-3.5 text-[#B6FF3B]" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-white">
                  {state?.kpis.confirmedSeats ?? 0}
                </div>
              </div>

              <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4">
                <div className="flex items-center justify-between text-xs text-[#8b949e]">
                  <span>Prevented Clashes</span>
                  <ShieldCheck className="h-3.5 w-3.5 text-[#B6FF3B]" />
                </div>
                <div className="mt-1.5 text-2xl font-black text-[#B6FF3B]">
                  {state?.kpis.preventedClashes ?? 0}
                </div>
              </div>

              <div
                className={`rounded-xl border p-4 ${
                  openAlertsCount > 0
                    ? "border-[#ef4444] bg-[#ef4444]/10"
                    : "border-[#30363d] bg-[#161b22]"
                }`}
              >
                <div className="flex items-center justify-between text-xs text-[#8b949e]">
                  <span>Critical Alerts</span>
                  <ShieldAlert
                    className={`h-3.5 w-3.5 ${
                      openAlertsCount > 0 ? "text-[#ef4444]" : "text-[#8b949e]"
                    }`}
                  />
                </div>
                <div
                  className={`mt-1.5 text-2xl font-black ${
                    openAlertsCount > 0 ? "text-[#ef4444]" : "text-white"
                  }`}
                >
                  {openAlertsCount}
                </div>
              </div>
            </div>

            {/* Live Slots + River Rose Emergency */}
            <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                    Live Slots · Walk-in &amp; Grace Locks
                  </h2>
                  <p className="text-xs text-[#8b949e]">
                    Atomic capacity shared between WhatsApp AI and reception desk
                  </p>
                </div>

                <button
                  onClick={() =>
                    runDashboardAction("river_rise", {
                      action: "river_rise",
                      slot: "15:00",
                    })
                  }
                  disabled={busyAction === "river_rise" || isThreePmCancelled}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#ef4444] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#ef4444]/90 transition cursor-pointer disabled:opacity-45"
                >
                  <Waves className="h-3.5 w-3.5" />
                  {isThreePmCancelled
                    ? "3 PM Halted (River Rose)"
                    : "River Rose (Cancel 3 PM)"}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(state?.slots ?? []).map((slot) => {
                  const remaining = Math.max(0, slot.capacity - slot.booked);
                  const pct = Math.min(100, Math.round((slot.booked / slot.capacity) * 100));
                  const cancelled = slot.status === "cancelled_river_rise";
                  const countdown = formatCountdown(slot.graceLockUntil, nowMs);
                  const latestOnlineBooking = state?.bookings.find(
                    (b) =>
                      b.activityId === slot.activityId &&
                      b.slot === slot.slot &&
                      b.status === "confirmed" &&
                      b.source === "online"
                  );
                  const graceTargetId = slot.graceBookingId ?? latestOnlineBooking?.id;

                  return (
                    <div
                      key={slot.key}
                      className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                        cancelled
                          ? "border-[#ef4444]/60 bg-[#ef4444]/10"
                          : countdown
                            ? "border-[#B6FF3B]/60 bg-[#0d1117]"
                            : "border-[#30363d] bg-[#0d1117]"
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-white">
                              {slot.activityName}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#8b949e]">
                              <span className="font-mono font-semibold text-white">
                                {slot.slot}
                              </span>
                              <span>·</span>
                              <span>₹{slot.price.toLocaleString("en-IN")}</span>
                            </div>
                          </div>

                          {cancelled ? (
                            <span className="rounded bg-[#ef4444] px-1.5 py-0.5 text-[10px] font-bold text-white">
                              CANCELLED
                            </span>
                          ) : (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                remaining === 0
                                  ? "bg-[#ef4444]/20 text-[#ef4444]"
                                  : "bg-[#B6FF3B]/15 text-[#B6FF3B]"
                              }`}
                            >
                              {remaining}/{slot.capacity} left
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 h-1.5 w-full rounded-full bg-[#161b22] overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              cancelled || remaining === 0
                                ? "bg-[#ef4444]"
                                : "bg-[#B6FF3B]"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>

                        {countdown && (
                          <div className="mt-2 inline-flex items-center gap-1 rounded border border-[#B6FF3B]/40 bg-[#B6FF3B]/10 px-2 py-0.5 text-[10px] font-semibold text-[#B6FF3B]">
                            <Clock className="h-3 w-3" />
                            15m Grace Lock · {countdown}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() =>
                            runDashboardAction(`walkin:${slot.key}`, {
                              action: "walkin",
                              activityId: slot.activityId,
                              slot: slot.slot,
                              groupSize: 1,
                            })
                          }
                          disabled={
                            cancelled ||
                            remaining === 0 ||
                            busyAction === `walkin:${slot.key}`
                          }
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-[#30363d] bg-[#161b22] px-2 py-1.5 text-[11px] font-semibold text-white hover:border-[#B6FF3B] hover:text-[#B6FF3B] transition cursor-pointer disabled:opacity-40"
                        >
                          <Plus className="h-3 w-3" />
                          Log Desk Walk-in
                        </button>

                        <button
                          onClick={() =>
                            graceTargetId &&
                            runDashboardAction(`grace:${slot.key}`, {
                              action: "grace_timer",
                              bookingId: graceTargetId,
                            })
                          }
                          disabled={
                            cancelled ||
                            !graceTargetId ||
                            busyAction === `grace:${slot.key}`
                          }
                          className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer disabled:opacity-40 ${
                            countdown
                              ? "border-[#B6FF3B] bg-[#B6FF3B] text-black"
                              : "border-[#30363d] bg-[#161b22] text-white hover:border-white/50"
                          }`}
                        >
                          <Clock className="h-3 w-3" />
                          {countdown ? "Grace On" : "Start 15m Grace"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Critical Alerts (Red) + 8 PM Promise Ledger */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Critical Alerts */}
              <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#ef4444]" />
                    <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                      Critical Safety &amp; Ops Alerts
                    </h2>
                  </div>
                  <span className="text-[11px] text-[#8b949e]">
                    Under-14 / Infant / Medical / Refund
                  </span>
                </div>

                <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                  {(state?.ownerAlerts ?? []).length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[#30363d] bg-[#0d1117] p-5 text-center text-xs text-[#8b949e]">
                      No open critical alerts. Any under-14 child, infant, medical, senior, or refund mention on WhatsApp triggers a Red Alert here.
                    </div>
                  ) : (
                    state?.ownerAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className={`rounded-xl border p-3.5 space-y-2 ${
                          alert.status === "open"
                            ? "border-[#ef4444] bg-[#ef4444]/10"
                            : "border-[#30363d] bg-[#0d1117] opacity-75"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-[#ef4444] px-1.5 py-0.5 text-[10px] font-black text-white">
                              RED CRITICAL ALERT
                            </span>
                            <span className="text-xs font-bold text-white">
                              {alert.customerName}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-[#8b949e]">
                            {alert.timestamp}
                          </span>
                        </div>

                        <div className="text-[11px] font-semibold text-white/80">
                          Assigned to:{" "}
                          <span className="text-[#B6FF3B]">
                            {alert.assignedTo || "Owner / Receptionist"}
                          </span>
                        </div>

                        <p className="text-xs text-white/95">
                          &ldquo;{alert.messageExcerpt}&rdquo;
                        </p>
                        <p className="text-[11px] text-[#ef4444] font-medium">
                          {alert.reason}
                        </p>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[10px] font-mono text-[#8b949e]">
                            {alert.phone}
                          </span>
                          {alert.status === "open" ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() =>
                                  runDashboardAction(`call:${alert.id}`, {
                                    action: "approve_alert",
                                    alertId: alert.id,
                                    resolution: "called",
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[#ef4444]/60 bg-[#0d1117] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#ef4444]/20 transition cursor-pointer"
                              >
                                <PhoneCall className="h-3 w-3 text-[#ef4444]" />
                                Call Customer
                              </button>
                              <button
                                onClick={() =>
                                  runDashboardAction(`approve:${alert.id}`, {
                                    action: "approve_alert",
                                    alertId: alert.id,
                                    resolution: "approved",
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[#B6FF3B] px-2.5 py-1 text-[11px] font-bold text-black hover:brightness-95 transition cursor-pointer"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Approve
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-bold text-[#B6FF3B] uppercase">
                              {alert.status}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 8 PM Promise Ledger */}
              <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                    8 PM Promise Ledger
                  </h2>
                  <span className="text-[11px] text-[#8b949e]">
                    Every AI &amp; Receptionist commitment
                  </span>
                </div>

                <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                  {(state?.promiseLedger ?? []).map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-xl border border-[#30363d] bg-[#0d1117] p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-bold text-white truncate">
                            {entry.customerName}
                          </span>
                          <span className="rounded border border-[#30363d] px-1.5 py-0.5 text-[10px] text-[#8b949e]">
                            {entry.channel}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[#8b949e] shrink-0">
                          {entry.timestamp}
                        </span>
                      </div>

                      <p className="text-xs text-white/90 leading-snug">
                        {entry.promiseSummary}
                      </p>

                      <div className="flex items-center justify-between pt-0.5">
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            entry.status === "confirmed" || entry.status === "approved"
                              ? "text-[#B6FF3B]"
                              : entry.status === "pending_owner_approval"
                                ? "text-[#ef4444]"
                                : "text-amber-300"
                          }`}
                        >
                          {entry.status.replace(/_/g, " ")}
                        </span>

                        {entry.status === "pending_owner_approval" && (
                          <button
                            onClick={() =>
                              runDashboardAction(`ledger:${entry.id}`, {
                                action: "approve_alert",
                                ledgerId: entry.id,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#B6FF3B] px-2.5 py-1 text-[10px] font-bold text-black hover:brightness-95 transition cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Approve Shift
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
