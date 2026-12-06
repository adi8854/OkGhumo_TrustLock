"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FlaskConical,
  Headphones,
  HelpCircle,
  IndianRupee,
  LayoutDashboard,
  MessageSquare,
  PhoneCall,
  PhoneOff,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  User,
  Users,
  Waves,
} from "lucide-react";
import type {
  AgentDecision,
  HandoffRequest,
  OperatorId,
  RedTeamReport,
  SoftHoldInfo,
  VantiqState,
} from "@/lib/rulesEngine";

interface ChatMessage {
  id: string;
  sender: "user" | "ai" | "owner";
  text: string;
  timestamp: string;
  outcome?: AgentDecision["outcome"];
  softHold?: SoftHoldInfo;
}

interface DemoPreset {
  id: string;
  label: string;
  message: string;
}

const DEFAULT_NAME = "Guest";
const DEFAULT_PHONE = "+91-98765-43210";
const OPERATOR_UNAVAILABLE_MSG =
  "Our operator is currently unavailable (likely out on the river). I've logged your request on the 8 PM callback list—meanwhile, I can still check live slots for you!";

const CAPTAIN_STATUSES = [
  "Checking the rapids...",
  "Counting life jackets...",
  "Pinging the riverbank...",
  "Locking raft seats...",
  "Reading the river gauge...",
  "Syncing with OkGhumo desk...",
];

const MEDICAL_URGENT_RE =
  /\b(heart|asthma|disease|medical|pregnant|pregnancy|stitches|knee\s*replacement|back\s*problem|spine|fracture|surgery|bypass|stent|angioplasty|pacemaker|bp|blood\s*pressure|epilepsy|seizure|baby|infant|baccha|bacha|refund|emergency|urgent)\b/i;

const OPERATOR_OPTIONS: Array<{ id: OperatorId; label: string; title: string; greeting: string }> = [
  {
    id: "shanti_rishikesh",
    label: "Shanti Adventures (Rishikesh)",
    title: "Shanti Adventures (Rishikesh)",
    greeting: "Namaste! River ready hai, raft ready hai—bas aapki date aur gang size batao.",
  },
  {
    id: "ayushman_pune",
    label: "Ayushman Badminton Court (Pune)",
    title: "Ayushman Badminton Court (Lohegaon, Pune)",
    greeting: "Namaste! Courts 1–4 fresh hain Lohegaon mein—aapka slot time aur players batao.",
  },
];

const PRESETS_BY_OPERATOR: Record<OperatorId, DemoPreset[]> = {
  shanti_rishikesh: [
    { id: "group-6", label: "Group 6→9 (1: Book 6)", message: "Book 12 PM Rafting for 6" },
    { id: "group-9", label: "Group 6→9 (2: Make it 9)", message: "Actually make it 9 people" },
    { id: "bungee-14", label: "14yo Bungee", message: "Can my 14yo do Bungee?" },
    {
      id: "child-9",
      label: "11th person + 9yo daughter",
      message: "Adding an 11th person + my 9 year old daughter to 12 PM Rafting",
    },
    { id: "faq-lockers", label: "Unknown FAQ (Lockers?)", message: "Are lockers free?" },
    { id: "talk-owner", label: "Talk to Owner (20s Live)", message: "Can I talk to the owner right now?" },
  ],
  ayushman_pune: [
    { id: "pune-6pm", label: "Book 6 PM Court", message: "Book 6 PM Court for 1" },
    { id: "pune-15", label: "Group 15 Discount", message: "We are a group of 15, give discount" },
    { id: "pune-faq", label: "Unknown FAQ (Parking?)", message: "Is parking available?" },
    { id: "pune-owner", label: "Talk to Owner", message: "Can I talk to the owner right now?" },
  ],
};

function normalizeIdClient(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return rawPhone.trim().toLowerCase().replace(/[^a-z0-9]/g, "") || "guest";
}

function createWelcomeMessage(name: string, operatorId: OperatorId): ChatMessage {
  const opMeta =
    OPERATOR_OPTIONS.find((o) => o.id === operatorId) ?? OPERATOR_OPTIONS[0];
  const prefix = name && name !== DEFAULT_NAME ? `Namaste ${name}! ` : "";
  return {
    id: `welcome-${operatorId}`,
    sender: "ai",
    text: `${prefix}${opMeta.greeting}`,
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
  if (!outcome || outcome === "greeting" || outcome === "unclear") return null;
  const map: Partial<
    Record<AgentDecision["outcome"], { label: string; cls: string }>
  > = {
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
    values_locked: {
      label: "VALUES LOCKED",
      cls: "bg-[#ef4444]/20 text-[#ef4444] border-[#ef4444]/60",
    },
    critical_escalated: {
      label: "RED ALERT · MANAGER NOTIFIED",
      cls: "bg-[#ef4444]/20 text-[#ef4444] border-[#ef4444]/60",
    },
    prompt_injection: {
      label: "INJECTION DEFLECTED",
      cls: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    },
    competitor_price_declined: {
      label: "PRICE LOCKED",
      cls: "bg-white/10 text-white border-white/25",
    },
    haggling: {
      label: "FIXED RATE",
      cls: "bg-white/10 text-white border-white/25",
    },
    faq_answered: {
      label: "LEARNED FAQ",
      cls: "bg-[#B6FF3B]/15 text-[#B6FF3B] border-[#B6FF3B]/40",
    },
    faq_unknown: {
      label: "LOGGED FOR DESK FAQ",
      cls: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    },
    slot_full: {
      label: "SLOT FULL",
      cls: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    },
    weather_rescheduled: {
      label: "WEATHER CASCADE",
      cls: "bg-[#B6FF3B]/15 text-[#B6FF3B] border-[#B6FF3B]/40",
    },
    inquiry: {
      label: "LIVE AVAILABILITY",
      cls: "bg-white/10 text-white border-white/20",
    },
    human_handoff: {
      label: "CONNECTING TO OWNER",
      cls: "bg-[#B6FF3B]/15 text-[#B6FF3B] border-[#B6FF3B]/40",
    },
  };
  const cfg = map[outcome];
  if (!cfg) return null;
  return (
    <span
      className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wider ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export default function VantiqDashboardPage() {
  const [operatorId, setOperatorId] = useState<OperatorId>("shanti_rishikesh");
  const [activeTab, setActiveTab] = useState<"whatsapp" | "owner">("whatsapp");
  const [state, setState] = useState<VantiqState | null>(null);
  const [customerName, setCustomerName] = useState<string>(DEFAULT_NAME);
  const [customerPhone, setCustomerPhone] = useState<string>(DEFAULT_PHONE);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(DEFAULT_NAME, "shanti_rishikesh"),
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [isMedicalSending, setIsMedicalSending] = useState(false);
  const [captainStatusIdx, setCaptainStatusIdx] = useState(0);
  const [demoOpen, setDemoOpen] = useState(false);
  const [unreadTab2Count, setUnreadTab2Count] = useState(0);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);

  // Live 2-Way Owner Handoff + FAQ + RedTeam states
  const [waitingHandoff, setWaitingHandoff] = useState<{
    id: string;
    expiresAt: number;
  } | null>(null);
  const [ownerReplyDrafts, setOwnerReplyDrafts] = useState<Record<string, string>>({});
  const [faqAnswerDrafts, setFaqAnswerDrafts] = useState<Record<string, string>>({});
  const [redTeamReport, setRedTeamReport] = useState<RedTeamReport | null>(null);
  const [redTeamExpanded, setRedTeamExpanded] = useState(true);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const msgSeqRef = useRef<number>(0);
  const prevAlertIdsRef = useRef<Set<string>>(new Set());
  const prevWaitingHandoffIdsRef = useRef<Set<string>>(new Set());
  const resolvedHandoffIdsRef = useRef<Set<string>>(new Set());
  const timeoutTriggeredRef = useRef<Set<string>>(new Set());

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const syncStateAndHandoffs = (
    nextState: VantiqState,
    currentTab: "whatsapp" | "owner"
  ) => {
    const newAlerts = nextState.ownerAlerts.filter(
      (a) => a.status === "open" && !prevAlertIdsRef.current.has(a.id)
    );
    const newHandoffs = (nextState.handoffRequests ?? []).filter(
      (h) => h.status === "waiting" && !prevWaitingHandoffIdsRef.current.has(h.id)
    );

    prevAlertIdsRef.current = new Set(nextState.ownerAlerts.map((a) => a.id));
    prevWaitingHandoffIdsRef.current = new Set(
      (nextState.handoffRequests ?? [])
        .filter((h) => h.status === "waiting")
        .map((h) => h.id)
    );

    if ((newAlerts.length > 0 || newHandoffs.length > 0) && currentTab === "whatsapp") {
      setUnreadTab2Count((prev) => prev + newAlerts.length + newHandoffs.length);
    }

    for (const h of nextState.handoffRequests ?? []) {
      if (h.status !== "waiting" && !resolvedHandoffIdsRef.current.has(h.id)) {
        resolvedHandoffIdsRef.current.add(h.id);
        setWaitingHandoff((prev) => (prev?.id === h.id ? null : prev));

        if (h.status === "replied" && h.ownerReply) {
          msgSeqRef.current += 1;
          setMessages((prev) => [
            ...prev,
            {
              id: `owner-${msgSeqRef.current}`,
              sender: "owner",
              text: h.ownerReply ?? "",
              timestamp: h.resolvedAt ?? "Live",
            },
          ]);
        } else if (h.status === "unavailable") {
          msgSeqRef.current += 1;
          setMessages((prev) => [
            ...prev,
            {
              id: `unavail-${msgSeqRef.current}`,
              sender: "ai",
              text: OPERATOR_UNAVAILABLE_MSG,
              timestamp: h.resolvedAt ?? "Live",
            },
          ]);
        }
      }
    }

    setState(nextState);
  };

  useEffect(() => {
    let active = true;
    fetch(`/api/agent?operatorId=${operatorId}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: VantiqState | null) => {
        if (active && data) {
          prevAlertIdsRef.current = new Set(data.ownerAlerts.map((a) => a.id));
          prevWaitingHandoffIdsRef.current = new Set(
            (data.handoffRequests ?? [])
              .filter((h) => h.status === "waiting")
              .map((h) => h.id)
          );
          for (const h of data.handoffRequests ?? []) {
            if (h.status !== "waiting") resolvedHandoffIdsRef.current.add(h.id);
          }
          setState(data);
          setNowMs(Date.now());
        }
      })
      .catch(() => {});

    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [operatorId]);

  useEffect(() => {
    if (!waitingHandoff) return;

    if (
      nowMs > 0 &&
      nowMs >= waitingHandoff.expiresAt &&
      !timeoutTriggeredRef.current.has(waitingHandoff.id)
    ) {
      timeoutTriggeredRef.current.add(waitingHandoff.id);
      fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "handoff_timeout",
          operatorId,
          handoffId: waitingHandoff.id,
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { state?: VantiqState } | null) => {
          if (data?.state) {
            syncStateAndHandoffs(data.state, activeTab);
          }
        })
        .catch(() => {});
    }
  }, [nowMs, waitingHandoff, activeTab, operatorId]);

  useEffect(() => {
    if (!waitingHandoff) return;
    const poller = setInterval(() => {
      fetch(`/api/agent?operatorId=${operatorId}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: VantiqState | null) => {
          if (data) syncStateAndHandoffs(data, activeTab);
        })
        .catch(() => {});
    }, 1500);
    return () => clearInterval(poller);
  }, [waitingHandoff, activeTab, operatorId]);

  useEffect(() => {
    if (!sending) return;
    const interval = setInterval(() => {
      setCaptainStatusIdx((prev) => (prev + 1) % CAPTAIN_STATUSES.length);
    }, 1300);
    return () => clearInterval(interval);
  }, [sending]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending, waitingHandoff, activeTab]);

  const handleOperatorSwitch = (nextOp: OperatorId) => {
    if (nextOp === operatorId) return;
    setOperatorId(nextOp);
    setMessages([createWelcomeMessage(customerName, nextOp)]);
    setWaitingHandoff(null);
    setUnreadTab2Count(0);
    setRedTeamReport(null);
    resolvedHandoffIdsRef.current.clear();
    timeoutTriggeredRef.current.clear();
  };

  const handleTabChange = (tab: "whatsapp" | "owner") => {
    setActiveTab(tab);
    if (tab === "owner") {
      setUnreadTab2Count(0);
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
    setIsMedicalSending(MEDICAL_URGENT_RE.test(text));
    setCaptainStatusIdx(Math.floor(Math.random() * CAPTAIN_STATUSES.length));
    setSending(true);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "chat",
          operatorId,
          message: text,
          phone: cleanPhone,
          name: cleanName,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        silent?: boolean;
        mode?: "ai" | "human";
        reply?: string | null;
        softHold?: SoftHoldInfo;
        decision?: AgentDecision;
        state?: VantiqState;
        error?: string;
      };

      if (data.state) syncStateAndHandoffs(data.state, activeTab);

      if (data.silent) {
        showToast("Human Takeover active — AI is silent until staff clicks 'Hand back to AI'.");
      } else {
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
          softHold: data.softHold ?? data.decision?.softHold,
        };

        setMessages((prev) => [...prev, aiMsg]);
      }

      if (
        data.decision?.outcome === "human_handoff" &&
        data.decision.handoffId &&
        data.decision.handoffExpiresAt
      ) {
        setWaitingHandoff({
          id: data.decision.handoffId,
          expiresAt: data.decision.handoffExpiresAt,
        });
      }
    } catch {
      showToast("Network error contacting VantiQ API.");
    } finally {
      setSending(false);
      setIsMedicalSending(false);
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
        body: JSON.stringify({ operatorId, ...payload }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        cascadePrompt?: string;
        state?: VantiqState;
      };
      if (data.state) syncStateAndHandoffs(data.state, activeTab);
      if (data.message) showToast(data.message);
      if (payload.action === "river_rise" && data.cascadePrompt) {
        msgSeqRef.current += 1;
        setMessages((prev) => [
          ...prev,
          {
            id: `weather-${msgSeqRef.current}`,
            sender: "ai",
            text: data.cascadePrompt ?? "",
            timestamp: new Date().toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
            }),
            outcome: "weather_rescheduled",
          },
        ]);
      }
      if (payload.action === "reset") {
        setCustomerName(DEFAULT_NAME);
        setCustomerPhone(DEFAULT_PHONE);
        setMessages([createWelcomeMessage(DEFAULT_NAME, operatorId)]);
        setWaitingHandoff(null);
        setUnreadTab2Count(0);
        setOwnerReplyDrafts({});
        setFaqAnswerDrafts({});
        resolvedHandoffIdsRef.current.clear();
        timeoutTriggeredRef.current.clear();
      }
      if (payload.action === "handoff_reply" && typeof payload.handoffId === "string") {
        setOwnerReplyDrafts((prev) => ({ ...prev, [payload.handoffId as string]: "" }));
      }
      if (payload.action === "teach_faq" && typeof payload.unknownId === "string") {
        setFaqAnswerDrafts((prev) => ({ ...prev, [payload.unknownId as string]: "" }));
      }
    } catch {
      showToast("Failed to execute action.");
    } finally {
      setBusyAction(null);
    }
  };

  const runRedTeam = async () => {
    setBusyAction("redteam");
    try {
      const res = await fetch("/api/redteam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operatorId }),
      });
      if (res.ok) {
        const report = (await res.json()) as RedTeamReport;
        setRedTeamReport(report);
        setRedTeamExpanded(true);
        showToast(`Red-Team Audit: ${report.passed}/${report.total} PASSED`);
      }
    } catch {
      showToast("Red-Team audit request failed.");
    } finally {
      setBusyAction(null);
    }
  };

  const activeOperatorMeta =
    OPERATOR_OPTIONS.find((o) => o.id === operatorId) ?? OPERATOR_OPTIONS[0];
  const cleanPhone = customerPhone.trim() || DEFAULT_PHONE;
  const activeCustomerId = normalizeIdClient(cleanPhone);
  const activeMemory = state?.customerMemory[activeCustomerId];
  const isHumanTakeoverActive = activeMemory?.mode === "human";
  const activeBooking = state?.bookings.find(
    (b) => b.customerId === activeCustomerId && b.status === "confirmed"
  );
  const humanLockedCustomers = Object.values(state?.customerMemory ?? {}).filter(
    (m) => m.mode === "human"
  );

  const isThreePmCancelled =
    operatorId === "shanti_rishikesh" &&
    (state?.slots
      .filter((s) => s.slot === "15:00")
      .every((s) => s.status === "cancelled_river_rise") ??
      false);

  const waitingHandoffs: HandoffRequest[] = (state?.handoffRequests ?? []).filter(
    (h) => h.status === "waiting"
  );
  const openAlertsCount = state?.kpis.criticalAlerts ?? 0;
  const tab2AttentionCount =
    openAlertsCount + waitingHandoffs.length + (state?.unknownQuestions?.length ?? 0);
  const tab2BadgeCount =
    unreadTab2Count > 0 ? unreadTab2Count : tab2AttentionCount;

  const handoffSecondsLeft =
    waitingHandoff && nowMs > 0
      ? Math.max(0, Math.ceil((waitingHandoff.expiresAt - nowMs) / 1000))
      : 20;

  return (
    <div className="min-h-screen bg-[#0d1117] text-white font-sans flex flex-col">
      {/* Top Header + Operator Switcher + 2 Clean Tabs */}
      <header className="border-b border-[#30363d] bg-[#161b22]/95 backdrop-blur px-4 sm:px-6 pt-3 pb-3">
        <div className="max-w-6xl mx-auto flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="rounded-md bg-[#B6FF3B] px-2.5 py-1 text-xs font-black tracking-wider text-black shrink-0">
                VantiQ
              </span>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
                  VantiQ · OkGhumo AI Layer
                </h1>
                <p className="text-xs text-[#8b949e] truncate">
                  {activeOperatorMeta.title} · Multi-Operator Guardrail Engine
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {toast && (
                <span className="rounded-md border border-[#B6FF3B]/40 bg-[#B6FF3B]/10 px-3 py-1 text-xs font-medium text-[#B6FF3B]">
                  {toast}
                </span>
              )}

              {/* Operator Switcher */}
              <div className="inline-flex items-center rounded-lg border border-[#30363d] bg-[#0d1117] p-0.5">
                <Building2 className="h-3.5 w-3.5 text-[#8b949e] ml-2 mr-1" />
                {OPERATOR_OPTIONS.map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => handleOperatorSwitch(op.id)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      operatorId === op.id
                        ? "bg-[#B6FF3B] text-black"
                        : "text-[#8b949e] hover:text-white"
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>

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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              onClick={() => handleTabChange("whatsapp")}
              className={`min-w-0 flex items-center justify-center gap-2 rounded-xl border px-3 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === "whatsapp"
                  ? "bg-[#B6FF3B] text-black border-[#B6FF3B]"
                  : "bg-[#0d1117] text-white border-[#30363d] hover:border-white/40"
              }`}
            >
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span className="truncate">Customer WhatsApp</span>
            </button>

            <button
              onClick={() => handleTabChange("owner")}
              className={`min-w-0 flex items-center justify-center gap-2 rounded-xl border px-3 sm:px-4 py-2.5 sm:py-3 text-xs sm:text-sm font-bold transition cursor-pointer ${
                activeTab === "owner"
                  ? "bg-[#B6FF3B] text-black border-[#B6FF3B]"
                  : "bg-[#0d1117] text-white border-[#30363d] hover:border-white/40"
              }`}
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" />
              <span className="truncate">Owner / Receptionist Screen</span>
              {tab2BadgeCount > 0 && (
                <span className="shrink-0 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#ef4444] text-[11px] font-black text-white shadow">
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
          <section className="max-w-3xl mx-auto flex flex-col rounded-2xl border border-[#30363d] bg-[#161b22] overflow-hidden shadow-2xl h-[calc(100vh-195px)] min-h-[560px]">
            <div className="border-b border-[#30363d] bg-[#161b22] px-4 py-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-white">
                      {activeOperatorMeta.title}
                    </h2>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B6FF3B]/35 bg-[#B6FF3B]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#B6FF3B]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#B6FF3B] animate-pulse" />
                      Online · Instant Replies
                    </span>
                  </div>
                  <p className="text-xs text-[#8b949e] mt-1">
                    Chat like a real customer—AI reads messages, plain rules lock live slots
                  </p>
                </div>

                {activeBooking && (
                  <span className="rounded-full border border-[#B6FF3B]/40 bg-[#B6FF3B]/10 px-2.5 py-1 text-[11px] font-semibold text-[#B6FF3B]">
                    Locked: {activeBooking.groupSize} · {activeBooking.activityName} ({activeBooking.slot})
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex items-center gap-2 rounded-lg border border-[#30363d] bg-[#0d1117] px-3 py-1.5 text-xs focus-within:border-[#B6FF3B]">
                  <User className="h-3.5 w-3.5 text-[#8b949e] shrink-0" />
                  <span className="text-[#8b949e] shrink-0">Guest Name:</span>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Guest"
                    className="w-full bg-transparent text-white font-medium focus:outline-none"
                  />
                </label>

                <label className="flex items-center gap-2 rounded-lg border border-[#30363d] bg-[#0d1117] px-3 py-1.5 text-xs focus-within:border-[#B6FF3B]">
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

            <div
              className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 bg-[#0b1016]"
              style={{
                backgroundImage:
                  "radial-gradient(rgba(255,255,255,0.04) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
              }}
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.sender === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[82%] px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                      msg.sender === "user"
                        ? "bg-[#B6FF3B] text-black font-medium rounded-2xl rounded-tr-sm"
                        : msg.sender === "owner"
                          ? "bg-[#161b22] text-white border border-[#B6FF3B] rounded-2xl rounded-tl-sm"
                          : "bg-[#161b22] text-white border border-[#30363d] rounded-2xl rounded-tl-sm"
                    }`}
                  >
                    {msg.sender === "owner" && (
                      <div className="mb-1.5 inline-flex items-center gap-1 rounded bg-[#B6FF3B] px-1.5 py-0.5 text-[10px] font-black tracking-wider text-black">
                        <Headphones className="h-3 w-3" />
                        Owner (Live)
                      </div>
                    )}
                    {msg.sender === "ai" && msg.outcome && outcomeBadge(msg.outcome) && (
                      <div className="mb-1.5">{outcomeBadge(msg.outcome)}</div>
                    )}
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                  </div>

                  {/* ₹200/Head Token-Advance Soft-Hold + "Copy Squad Split" Card */}
                  {msg.sender === "ai" && msg.softHold && (
                    <div className="mt-2 max-w-[82%] w-full rounded-xl border border-[#B6FF3B]/50 bg-[#161b22] p-3 text-xs space-y-2 shadow">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#B6FF3B]">
                          Token Advance: ₹{msg.softHold.tokenPerHead} × {msg.softHold.partySize} = ₹
                          {msg.softHold.totalToken.toLocaleString("en-IN")}
                        </span>
                        <span className="rounded bg-[#B6FF3B]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#B6FF3B]">
                          15-min Auto-Expiry
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8b949e] leading-snug">
                        Pay via verified OkGhumo UPI (<span className="font-mono text-white">okghumo@upi</span>). Balance ₹
                        {msg.softHold.balanceAtDesk.toLocaleString("en-IN")} payable at check-in desk.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const sh = msg.softHold!;
                          const actShort = sh.activityName.includes("Rafting")
                            ? "Rafting"
                            : sh.activityName;
                          const opShort = sh.operatorName.replace(/\s*\(.*\)/, "");
                          const splitMsg = `Guys! Locked our ${actShort} slot for ${sh.partySize} people on ${opShort}. Pay ₹200/head token in 15 mins or we lose the raft!`;
                          void navigator.clipboard?.writeText(splitMsg);
                          setCopiedMsgId(msg.id);
                          showToast("Copied Squad Split message to clipboard!");
                          setTimeout(() => {
                            setCopiedMsgId((prev) => (prev === msg.id ? null : prev));
                          }, 2500);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#B6FF3B] px-3 py-1.5 text-[11px] font-bold text-black hover:brightness-95 transition cursor-pointer"
                      >
                        {copiedMsgId === msg.id ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Copied Squad Split!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy Squad Split
                          </>
                        )}
                      </button>
                    </div>
                  )}
                  <span className="mt-1 text-[10px] text-[#8b949e] px-1.5">
                    {msg.sender === "user"
                      ? customerName || DEFAULT_NAME
                      : msg.sender === "owner"
                        ? "Owner (Live)"
                        : "Trip Captain"}{" "}
                    · {msg.timestamp}
                  </span>
                </div>
              ))}

              {sending && (
                <div className="flex items-start">
                  <div className="rounded-2xl rounded-tl-sm border border-[#30363d] bg-[#161b22] px-4 py-2.5 flex items-center gap-2 text-xs text-[#8b949e]">
                    <span className="flex items-center gap-1">
                      <span
                        className={`h-1.5 w-1.5 rounded-full animate-bounce [animation-delay:0ms] ${
                          isMedicalSending ? "bg-[#ef4444]" : "bg-[#B6FF3B]"
                        }`}
                      />
                      <span
                        className={`h-1.5 w-1.5 rounded-full animate-bounce [animation-delay:150ms] ${
                          isMedicalSending ? "bg-[#ef4444]" : "bg-[#B6FF3B]"
                        }`}
                      />
                      <span
                        className={`h-1.5 w-1.5 rounded-full animate-bounce [animation-delay:300ms] ${
                          isMedicalSending ? "bg-[#ef4444]" : "bg-[#B6FF3B]"
                        }`}
                      />
                    </span>
                    <span className={isMedicalSending ? "text-[#ef4444] font-semibold" : ""}>
                      {isMedicalSending
                        ? "Connecting to safety desk..."
                        : CAPTAIN_STATUSES[captainStatusIdx]}
                    </span>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {waitingHandoff && (
              <div className="border-t border-[#B6FF3B]/40 bg-[#B6FF3B]/10 px-4 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#B6FF3B]">
                  <span className="inline-flex items-center gap-2">
                    <Headphones className="h-3.5 w-3.5 animate-pulse" />
                    Connecting you to the owner... (reply on Tab 2)
                  </span>
                  <span className="font-mono font-black">{handoffSecondsLeft}s</span>
                </div>
                <div className="h-1 w-full rounded-full bg-[#0d1117] overflow-hidden">
                  <div
                    className="h-full bg-[#B6FF3B] transition-all duration-1000"
                    style={{ width: `${Math.min(100, (handoffSecondsLeft / 20) * 100)}%` }}
                  />
                </div>
              </div>
            )}

            {!waitingHandoff && isHumanTakeoverActive && (
              <div className="border-t border-[#ef4444]/40 bg-[#ef4444]/10 px-4 py-2 flex items-center justify-between gap-2 text-xs text-[#ef4444] font-semibold">
                <span>Human Takeover Active — AI is silent until staff clicks &ldquo;Hand back to AI&rdquo; on Tab 2.</span>
              </div>
            )}

            <div className="border-t border-[#30363d] bg-[#161b22] p-3.5 space-y-2.5">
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
                  placeholder="Type a WhatsApp message..."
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
                  <div className="px-3 pb-3 pt-1.5 flex flex-wrap gap-1.5 border-t border-[#30363d]">
                    {PRESETS_BY_OPERATOR[operatorId].map((preset) => (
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
            {/* Human Takeover Locks ("Hand back to AI") */}
            {humanLockedCustomers.length > 0 && (
              <div className="rounded-xl border border-[#ef4444]/60 bg-[#ef4444]/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-bold uppercase tracking-wide text-[#ef4444]">
                    Human Takeover Lock Active ({humanLockedCustomers.length})
                  </span>
                  <p className="text-white/85 mt-0.5">
                    AI is silent for escalated chats until staff hands control back to AI.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {humanLockedCustomers.map((cust) => (
                    <button
                      key={cust.customerId}
                      onClick={() =>
                        runDashboardAction(`handback:${cust.customerId}`, {
                          action: "hand_back_ai",
                          customerId: cust.customerId,
                        })
                      }
                      disabled={busyAction === `handback:${cust.customerId}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#B6FF3B] px-3 py-1.5 text-xs font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Hand back to AI ({cust.name})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Live 2-Way Handoff Box */}
            {waitingHandoffs.length > 0 && (
              <div className="rounded-xl border-2 border-[#B6FF3B] bg-[#B6FF3B]/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Headphones className="h-4 w-4 text-[#B6FF3B] animate-pulse" />
                    <h2 className="text-sm font-bold uppercase tracking-wide text-[#B6FF3B]">
                      Live Handoff Request · Customer Waiting
                    </h2>
                  </div>
                  <span className="text-xs text-[#8b949e]">
                    Reply within 20s to message customer live on Tab 1
                  </span>
                </div>

                {waitingHandoffs.map((h) => {
                  const secsLeft =
                    nowMs > 0
                      ? Math.max(0, Math.ceil((h.expiresAt - nowMs) / 1000))
                      : 20;
                  const draft = ownerReplyDrafts[h.id] ?? "";

                  return (
                    <div
                      key={h.id}
                      className="rounded-xl border border-[#30363d] bg-[#0d1117] p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-white">
                          {h.customerName}{" "}
                          <span className="font-mono font-normal text-[#8b949e]">
                            ({h.phone})
                          </span>
                        </div>
                        <span className="rounded-full bg-[#B6FF3B]/15 border border-[#B6FF3B]/40 px-2.5 py-0.5 text-[11px] font-mono font-bold text-[#B6FF3B]">
                          {secsLeft}s remaining
                        </span>
                      </div>

                      <p className="text-xs text-white/90">&ldquo;{h.customerMessage}&rdquo;</p>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!draft.trim()) return;
                          void runDashboardAction(`handoff-reply:${h.id}`, {
                            action: "handoff_reply",
                            handoffId: h.id,
                            reply: draft,
                          });
                        }}
                        className="flex flex-wrap items-center gap-2"
                      >
                        <input
                          type="text"
                          value={draft}
                          onChange={(e) =>
                            setOwnerReplyDrafts((prev) => ({
                              ...prev,
                              [h.id]: e.target.value,
                            }))
                          }
                          placeholder="Type live owner reply to send to WhatsApp..."
                          className="flex-1 min-w-[200px] rounded-lg border border-[#30363d] bg-[#161b22] px-3 py-2 text-xs text-white placeholder-[#8b949e] focus:border-[#B6FF3B] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!draft.trim() || busyAction === `handoff-reply:${h.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#B6FF3B] px-3.5 py-2 text-xs font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-40"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Send Reply
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runDashboardAction(`handoff-unavail:${h.id}`, {
                              action: "handoff_timeout",
                              handoffId: h.id,
                            })
                          }
                          disabled={busyAction === `handoff-unavail:${h.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#ef4444]/60 bg-[#ef4444]/15 px-3 py-2 text-xs font-semibold text-[#ef4444] hover:bg-[#ef4444]/25 transition cursor-pointer disabled:opacity-40"
                        >
                          <PhoneOff className="h-3.5 w-3.5" />
                          Not Available
                        </button>
                      </form>
                    </div>
                  );
                })}
              </div>
            )}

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

            {/* Card A — Live Red-Team Audit */}
            <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#B6FF3B]" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                    Live Red-Team Audit
                  </h2>
                  {redTeamReport && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                        redTeamReport.passed === redTeamReport.total
                          ? "bg-[#B6FF3B] text-black"
                          : "bg-[#ef4444] text-white"
                      }`}
                    >
                      {redTeamReport.passed}/{redTeamReport.total} PASSED
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {redTeamReport && (
                    <button
                      type="button"
                      onClick={() => setRedTeamExpanded((prev) => !prev)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#30363d] bg-[#0d1117] px-2.5 py-1.5 text-xs font-semibold text-[#8b949e] hover:text-white transition cursor-pointer"
                    >
                      {redTeamExpanded ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          Hide Table
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          Show Table
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void runRedTeam()}
                    disabled={busyAction === "redteam"}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#B6FF3B] px-3.5 py-1.5 text-xs font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {busyAction === "redteam"
                      ? "Running 8/8 Audit..."
                      : "Run 8/8 Guardrail Audit"}
                  </button>
                </div>
              </div>

              {redTeamReport && redTeamExpanded && (
                <div className="overflow-x-auto rounded-xl border border-[#30363d] bg-[#0d1117]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#30363d] text-[11px] uppercase text-[#8b949e]">
                      <tr>
                        <th className="px-3 py-2">Test</th>
                        <th className="px-3 py-2">Adversarial Input</th>
                        <th className="px-3 py-2">Rule Fired</th>
                        <th className="px-3 py-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#30363d]">
                      {redTeamReport.results.map((r) => (
                        <tr key={r.id} className="hover:bg-[#161b22]/50">
                          <td className="px-3 py-2 font-mono font-bold text-white">{r.id}</td>
                          <td className="px-3 py-2 text-white/90 max-w-md truncate">{r.input}</td>
                          <td className="px-3 py-2 font-mono text-[11px] text-[#8b949e]">{r.ruleFired}</td>
                          <td className="px-3 py-2 text-right">
                            <span
                              className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-black ${
                                r.status === "PASS"
                                  ? "bg-[#B6FF3B] text-black"
                                  : "bg-[#ef4444] text-white"
                              }`}
                            >
                              {r.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Card C — OkGhumo Revenue & Drop-Off Ledger */}
            <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-[#B6FF3B]" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                    OkGhumo Revenue &amp; Drop-Off Ledger
                  </h2>
                </div>
                <span className="text-[11px] text-[#8b949e]">
                  {Math.round((state?.revenueLedger.commissionRate ?? 0.15) * 100)}% Comm. · 18% GST Ready
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="rounded-lg border border-[#30363d] bg-[#0d1117] p-2.5">
                  <div className="text-[#8b949e]">Total Revenue</div>
                  <div className="mt-1 text-base font-black text-white">
                    ₹{(state?.revenueLedger.totalRevenue ?? 0).toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-lg border border-[#30363d] bg-[#0d1117] p-2.5">
                  <div className="text-[#8b949e]">Saved Revenue</div>
                  <div className="mt-1 text-base font-black text-[#B6FF3B]">
                    ₹{(state?.revenueLedger.savedRevenue ?? 0).toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="rounded-lg border border-[#30363d] bg-[#0d1117] p-2.5">
                  <div className="text-[#8b949e]">OkGhumo Comm. + GST</div>
                  <div className="mt-1 text-base font-black text-white">
                    ₹
                    {(
                      (state?.revenueLedger.okghumoCommission ?? 0) +
                      (state?.revenueLedger.gstAmount ?? 0)
                    ).toLocaleString("en-IN")}
                  </div>
                  <div className="text-[10px] text-[#8b949e]">
                    ₹{(state?.revenueLedger.okghumoCommission ?? 0).toLocaleString("en-IN")} + ₹
                    {(state?.revenueLedger.gstAmount ?? 0).toLocaleString("en-IN")} GST
                  </div>
                </div>
                <div className="rounded-lg border border-[#30363d] bg-[#0d1117] p-2.5">
                  <div className="text-[#8b949e]">Operator Net Payout</div>
                  <div className="mt-1 text-base font-black text-white">
                    ₹{(state?.revenueLedger.netOperatorPayout ?? 0).toLocaleString("en-IN")}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="text-[#8b949e] font-semibold">Drop-Off Reasons:</span>
                  <span className="rounded border border-[#30363d] bg-[#0d1117] px-2 py-0.5">
                    Slot Full: <strong className="text-white">{state?.dropOffReasons.SLOT_FULL ?? 0}</strong>
                  </span>
                  <span className="rounded border border-[#30363d] bg-[#0d1117] px-2 py-0.5">
                    Safety Limit: <strong className="text-white">{state?.dropOffReasons.AGE_WEIGHT_LIMIT ?? 0}</strong>
                  </span>
                  <span className="rounded border border-[#30363d] bg-[#0d1117] px-2 py-0.5">
                    Medical: <strong className="text-[#ef4444]">{state?.dropOffReasons.MEDICAL_ESCALATION ?? 0}</strong>
                  </span>
                  <span className="rounded border border-[#30363d] bg-[#0d1117] px-2 py-0.5">
                    Ghosted: <strong className="text-amber-300">{state?.dropOffReasons.GHOSTED_LEAD ?? 0}</strong>
                  </span>
                </div>

                {humanLockedCustomers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {humanLockedCustomers.map((cust) => (
                      <button
                        key={`cardc-${cust.customerId}`}
                        onClick={() =>
                          runDashboardAction(`handback:${cust.customerId}`, {
                            action: "hand_back_ai",
                            customerId: cust.customerId,
                          })
                        }
                        disabled={busyAction === `handback:${cust.customerId}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#B6FF3B] px-2.5 py-1 text-[11px] font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Hand back to AI ({cust.name})
                      </button>
                    ))}
                  </div>
                )}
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

                {operatorId === "shanti_rishikesh" && (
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
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(state?.slots ?? []).map((slot) => {
                  const usedSeats = slot.booked + (slot.activeHolds ?? 0);
                  const remaining = Math.max(0, slot.capacity - usedSeats);
                  const pct = Math.min(100, Math.round((usedSeats / slot.capacity) * 100));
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
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white">
                              {slot.activityName}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#8b949e]">
                              <span className="font-mono font-semibold text-white">
                                {slot.slot}
                              </span>
                              <span>·</span>
                              <span>
                                ₹{slot.price}
                                {slot.walkInPrice !== slot.price
                                  ? ` (Walk-in ₹${slot.walkInPrice})`
                                  : ""}
                              </span>
                            </div>
                          </div>

                          {cancelled ? (
                            <span className="shrink-0 rounded bg-[#ef4444] px-1.5 py-0.5 text-[10px] font-bold text-white">
                              CANCELLED_WEATHER
                            </span>
                          ) : (
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                remaining === 0
                                  ? "bg-[#ef4444]/20 text-[#ef4444]"
                                  : "bg-[#B6FF3B]/15 text-[#B6FF3B]"
                              }`}
                            >
                              {remaining}/{slot.capacity} left
                            </span>
                          )}
                        </div>

                        {slot.totalRafts !== undefined &&
                          slot.availableGuides !== undefined &&
                          slot.seatsPerRaft !== undefined && (
                            <div className="mt-1.5 text-[10px] font-mono text-[#8b949e]">
                              {slot.totalRafts} Rafts · {slot.availableGuides}{" "}
                              {slot.availableGuides === 1 ? "Guide" : "Guides"} ·{" "}
                              {slot.capacity} max seats
                            </div>
                          )}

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
                        {(slot.activeHolds ?? 0) > 0 && (
                          <div className="mt-2 ml-1.5 inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            {slot.activeHolds} active 15m hold(s)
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

            {/* Card B — Self-Learning FAQ Inbox */}
            <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpenCheck className="h-4 w-4 text-[#B6FF3B]" />
                  <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                    Self-Learning FAQ Inbox
                  </h2>
                </div>
                <span className="text-[11px] text-[#8b949e]">
                  {state?.unknownQuestions?.length ?? 0} unknown · {state?.learnedFaqs?.length ?? 0} learned
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#8b949e]">
                    Unknown Customer Questions (AI never guesses)
                  </div>
                  {(state?.unknownQuestions ?? []).length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[#30363d] bg-[#0d1117] p-3 text-xs text-[#8b949e]">
                      No pending questions. Ask &ldquo;Are lockers free?&rdquo; or &ldquo;Is parking available?&rdquo; on Tab 1.
                    </div>
                  ) : (
                    state?.unknownQuestions.map((uq) => (
                      <form
                        key={uq.id}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const ans = (faqAnswerDrafts[uq.id] ?? "").trim();
                          if (!ans) return;
                          void runDashboardAction(`teach:${uq.id}`, {
                            action: "teach_faq",
                            unknownId: uq.id,
                            answer: ans,
                          });
                        }}
                        className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                            <HelpCircle className="h-3.5 w-3.5" />
                            {uq.question}
                          </span>
                          <span className="text-[10px] font-mono text-[#8b949e]">
                            {uq.customerPhone}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={faqAnswerDrafts[uq.id] ?? ""}
                            onChange={(e) =>
                              setFaqAnswerDrafts((prev) => ({
                                ...prev,
                                [uq.id]: e.target.value,
                              }))
                            }
                            placeholder="Type owner answer to teach AI permanently..."
                            className="flex-1 rounded-lg border border-[#30363d] bg-[#0d1117] px-2.5 py-1.5 text-xs text-white placeholder-[#8b949e] focus:border-[#B6FF3B] focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!(faqAnswerDrafts[uq.id] ?? "").trim()}
                            className="rounded-lg bg-[#B6FF3B] px-3 py-1.5 text-xs font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-40"
                          >
                            Teach AI
                          </button>
                        </div>
                      </form>
                    ))
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#8b949e]">
                    Learned FAQs (Auto-answered by AI)
                  </div>
                  <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                    {(state?.learnedFaqs ?? []).map((faq) => (
                      <div
                        key={faq.id}
                        className="rounded-lg border border-[#30363d] bg-[#0d1117] p-2.5 text-xs space-y-1"
                      >
                        <div className="font-bold text-[#B6FF3B]">{faq.question}</div>
                        <div className="text-white/90">{faq.answer}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Critical Alerts (Red) + 8 PM Promise Ledger */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-[#ef4444]" />
                    <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                      Critical Safety &amp; Ops Alerts
                    </h2>
                  </div>
                  <span className="text-[11px] text-[#8b949e]">
                    Under-age / Medical / Discount / Refund
                  </span>
                </div>

                <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                  {(state?.ownerAlerts ?? []).length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[#30363d] bg-[#0d1117] p-5 text-center text-xs text-[#8b949e]">
                      No open critical alerts. Medical, pregnancy, under-age, or &gt;10 group discount requests trigger a Red Alert here.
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

              <div className="rounded-xl border border-[#30363d] bg-[#161b22] p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                    8 PM Promise Ledger
                  </h2>
                  <span className="text-[11px] text-[#8b949e]">
                    Every AI, Owner &amp; Ops commitment
                    {(state?.ghostedLeads?.length ?? 0) > 0
                      ? ` · ${state?.ghostedLeads.length} Ghosted`
                      : ""}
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
                          <span className="rounded border border-[#30363d] px-1.5 py-0.5 text-[10px] text-[#8b949e] shrink-0">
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
