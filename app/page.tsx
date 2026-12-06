"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  Activity,
  ArrowRight,
  ArrowUp,
  AudioLines,
  ChevronRight,
  Layers3,
  LockKeyhole,
  MapPin,
  Orbit,
  ScanLine,
  Settings2,
  Sparkles,
  X,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Headphones,
  HelpCircle,
  IndianRupee,
  LayoutDashboard,
  PhoneCall,
  PhoneOff,
  Plus,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Users,
  Waves,
} from "lucide-react";
import type {
  AgentDecision,
  HandoffRequest,
  OperatorId,
  PlatformChannel,
  RedTeamReport,
  SoftHoldInfo,
  VantiqState,
} from "@/lib/rulesEngine";

import { ConsoleIntro } from "./console-intro";
import { TrustCore } from "./trust-core";

type Panel = "Overview" | "Live Guardrail" | "Telemetry";
interface Trace {
  title: string;
  rule: string;
  reason: string;
  tone: "cyan" | "amber" | "red";
  time: string;
  split?: SoftHoldInfo;
  weather?: boolean;
  outcome?: AgentDecision["outcome"];
  slot?: string;
}

interface ChatMessage {
  id: string;
  sender: "user" | "ai" | "owner";
  text: string;
  timestamp: string;
  channelLabel?: string;
  outcome?: AgentDecision["outcome"];
  softHold?: SoftHoldInfo;
}

const CHANNEL_OPTIONS: { id: PlatformChannel; label: string }[] = [
  { id: "WhatsApp", label: "WhatsApp" },
  { id: "Instagram", label: "Instagram DM" },
  { id: "Ad Click", label: "Ad Click (Reel)" },
  { id: "Call", label: "Phone Call" },
];

function channelBadge(raw?: string) {
  const s = (raw ?? "WhatsApp").toLowerCase();
  let label = raw ?? "WhatsApp";
  let cls = "border-emerald-400/40 bg-emerald-500/10 text-emerald-300";

  if (s.includes("instagram")) {
    label = "Instagram";
    cls = "border-pink-400/50 bg-pink-500/15 text-pink-300";
  } else if (s.includes("ad click")) {
    label = "Ad Click";
    cls = "border-amber-400/50 bg-amber-500/15 text-amber-300";
  } else if (s === "call" || s.includes("call")) {
    label = "Call";
    cls = "border-sky-400/50 bg-sky-500/15 text-sky-300";
  } else if (s.includes("desk")) {
    label = "Desk Walk-in";
    cls = "border-[#B6FF3B]/45 bg-[#B6FF3B]/10 text-[#B6FF3B]";
  } else if (s.includes("whatsapp")) {
    label = "WhatsApp";
    cls = "border-emerald-400/40 bg-emerald-500/10 text-emerald-300";
  } else if (s.includes("owner") || s.includes("river") || s.includes("faq")) {
    cls = "border-[#30363d] bg-[#161b22] text-[#8b949e]";
  }

  return (
    <span
      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${cls}`}
    >
      {label}
    </span>
  );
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

const OPERATOR_OPTIONS: Array<{
  id: OperatorId;
  label: string;
  title: string;
  greeting: string;
}> = [
  {
    id: "shanti_rishikesh",
    label: "Shanti Adventures (Rishikesh)",
    title: "Shanti Adventures (Rishikesh)",
    greeting:
      "Namaste! River ready hai, raft ready hai—bas aapki date aur gang size batao.",
  },
  {
    id: "ayushman_pune",
    label: "Ayushman Badminton Court (Pune)",
    title: "Ayushman Badminton Court (Lohegaon, Pune)",
    greeting:
      "Namaste! Courts 1–4 fresh hain Lohegaon mein—aapka slot time aur players batao.",
  },
];

const PRESETS_BY_OPERATOR: Record<OperatorId, DemoPreset[]> = {
  shanti_rishikesh: [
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
      message:
        "Adding an 11th person + my 9 year old daughter to 12 PM Rafting",
    },
    {
      id: "faq-lockers",
      label: "Unknown FAQ (Lockers?)",
      message: "Are lockers free?",
    },
    {
      id: "talk-owner",
      label: "Talk to Owner (20s Live)",
      message: "Can I talk to the owner right now?",
    },
  ],
  ayushman_pune: [
    {
      id: "pune-6pm",
      label: "Book 6 PM Court",
      message: "Book 6 PM Court for 1",
    },
    {
      id: "pune-15",
      label: "Group 15 Discount",
      message: "We are a group of 15, give discount",
    },
    {
      id: "pune-faq",
      label: "Unknown FAQ (Parking?)",
      message: "Is parking available?",
    },
    {
      id: "pune-owner",
      label: "Talk to Owner",
      message: "Can I talk to the owner right now?",
    },
  ],
};

function normalizeIdClient(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return (
    rawPhone
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "guest"
  );
}

function createWelcomeMessage(
  name: string,
  operatorId: OperatorId,
): ChatMessage {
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

function formatCountdown(
  targetMs: number | undefined,
  nowMs: number,
): string | null {
  if (!targetMs || targetMs <= nowMs) return null;
  const totalSec = Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function VantiqDashboardPage() {
  const [operatorId, setOperatorId] = useState<OperatorId>("shanti_rishikesh");
  const [activeChannel, setActiveChannel] =
    useState<PlatformChannel>("WhatsApp");
  const [panel, setPanel] = useState<Panel>("Overview");
  const activeTab = panel === "Telemetry" ? "owner" : "whatsapp";
  const [chatOpen, setChatOpen] = useState(false);
  const [traces, setTraces] = useState<Trace[]>([]);
  const [connected, setConnected] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const stateVersion = useRef(0);
  const activeOperator = useRef(operatorId);
  const activeContact = useRef(DEFAULT_PHONE);
  const scenarioGuests = useRef(new Map<string, string>());
  const initializedOperator = useRef<OperatorId | null>(null);
  const [deskView, setDeskView] = useState("Handoffs");
  const addTrace = (trace: Trace) =>
    setTraces((prev) => [trace, ...prev].slice(0, 50));
  const closeChat = () => {
    setChatOpen(false);
    launcher.current?.focus();
  };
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
  const [ownerReplyDrafts, setOwnerReplyDrafts] = useState<
    Record<string, string>
  >({});
  const [faqAnswerDrafts, setFaqAnswerDrafts] = useState<
    Record<string, string>
  >({});
  const [redTeamReport, setRedTeamReport] = useState<RedTeamReport | null>(
    null,
  );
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
    currentTab: "whatsapp" | "owner",
  ) => {
    if (activeOperator.current !== nextState.operatorId) return;
    stateVersion.current++;
    setConnected(true);
    const newAlerts = nextState.ownerAlerts.filter(
      (a) => a.status === "open" && !prevAlertIdsRef.current.has(a.id),
    );
    const newHandoffs = (nextState.handoffRequests ?? []).filter(
      (h) =>
        h.status === "waiting" && !prevWaitingHandoffIdsRef.current.has(h.id),
    );

    prevAlertIdsRef.current = new Set(nextState.ownerAlerts.map((a) => a.id));
    prevWaitingHandoffIdsRef.current = new Set(
      (nextState.handoffRequests ?? [])
        .filter((h) => h.status === "waiting")
        .map((h) => h.id),
    );

    if (
      (newAlerts.length > 0 || newHandoffs.length > 0) &&
      currentTab === "whatsapp"
    ) {
      setUnreadTab2Count(
        (prev) => prev + newAlerts.length + newHandoffs.length,
      );
    }

    for (const h of nextState.handoffRequests ?? []) {
      if (h.status !== "waiting" && !resolvedHandoffIdsRef.current.has(h.id)) {
        resolvedHandoffIdsRef.current.add(h.id);
        setWaitingHandoff((prev) => (prev?.id === h.id ? null : prev));

        if (normalizeIdClient(activeContact.current) !== h.customerId) continue;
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
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      const version = stateVersion.current;
      try {
        const res = await fetch(`/api/agent?operatorId=${operatorId}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("State unavailable");
        const data: VantiqState = await res.json();
        if (!active || version !== stateVersion.current) return;
        if (initializedOperator.current !== operatorId) {
          resolvedHandoffIdsRef.current = new Set(
            data.handoffRequests
              .filter((h) => h.status !== "waiting")
              .map((h) => h.id),
          );
          prevAlertIdsRef.current = new Set(data.ownerAlerts.map((a) => a.id));
          initializedOperator.current = operatorId;
        }
        syncStateAndHandoffs(data, activeTab);
        setNowMs(Date.now());
      } catch {
        if (active && version === stateVersion.current) setConnected(false);
      } finally {
        pending = false;
      }
    }
    void refresh();
    const poll = setInterval(refresh, waitingHandoff ? 1500 : 5000);
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      active = false;
      clearInterval(timer);
      clearInterval(poll);
    };
  }, [operatorId, activeTab, waitingHandoff]);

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
    if (!sending) return;
    const interval = setInterval(() => {
      setCaptainStatusIdx((prev) => (prev + 1) % CAPTAIN_STATUSES.length);
    }, 1300);
    return () => clearInterval(interval);
  }, [sending]);

  useEffect(() => {
    const thread = chatEndRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [messages, sending, waitingHandoff, chatOpen]);

  const handleOperatorSwitch = (nextOp: OperatorId) => {
    if (nextOp === operatorId) return;
    activeOperator.current = nextOp;
    stateVersion.current++;
    setTraces([]);
    setState(null);
    setConnected(false);
    setOperatorId(nextOp);
    setMessages([createWelcomeMessage(customerName, nextOp)]);
    setWaitingHandoff(null);
    setUnreadTab2Count(0);
    setRedTeamReport(null);
    resolvedHandoffIdsRef.current.clear();
    timeoutTriggeredRef.current.clear();
  };

  useEffect(() => {
    if (!chatOpen) return;
    composer.current?.focus();
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeChat();
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [chatOpen]);

  function startTestGuest(name: string) {
    const key = operatorId + "/" + name;
    const previous = scenarioGuests.current.get(key);
    const locked =
      previous &&
      state?.customerMemory[normalizeIdClient(previous)]?.mode === "human";
    // getRandomValues also works on local-network HTTP previews.
    const id =
      previous && !locked
        ? previous
        : `test-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
    scenarioGuests.current.set(key, id);
    activeContact.current = id;
    setCustomerName(name);
    setCustomerPhone(id);
    return id;
  }

  const sendMessage = async (rawText: string, testName?: string) => {
    const text = rawText.trim();
    if (!text || sending) return;

    const cleanName = testName ?? (customerName.trim() || DEFAULT_NAME);
    const cleanPhone = testName
      ? startTestGuest(testName)
      : customerPhone.trim() || DEFAULT_PHONE;
    activeContact.current = cleanPhone;

    const nowLabel = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

    const activeChannelMeta =
      CHANNEL_OPTIONS.find((c) => c.id === activeChannel) ?? CHANNEL_OPTIONS[0];

    msgSeqRef.current += 1;
    const userMsg: ChatMessage = {
      id: `u-${msgSeqRef.current}`,
      sender: "user",
      text,
      timestamp: nowLabel,
      channelLabel: `${cleanName} · ${activeChannelMeta.label}`,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsMedicalSending(MEDICAL_URGENT_RE.test(text));
    setCaptainStatusIdx(0);
    setSending(true);

    try {
      const adContext =
        activeChannel === "Ad Click"
          ? "Came from Ad: Rishikesh 16km Rafting Weekend Offer"
          : undefined;
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "chat",
          operatorId,
          channel: activeChannel,
          adContext,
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

      if (!res.ok || data.ok === false)
        throw new Error(data.error || "Agent request failed.");
      if (data.state) syncStateAndHandoffs(data.state, activeTab);

      if (data.decision) {
        const d = data.decision;
        const safety = [
          "safety_refused",
          "critical_escalated",
          "values_locked",
          "human_handoff",
          "silent",
        ].includes(d.outcome);
        const title =
          d.ruleFired === "ANGER_ESCALATION"
            ? "Anger escalation"
            : d.matchedKeywords.includes("infant_baby")
              ? "Infant safety block"
              : ((
                  {
                    guide_held: "Guide lock active",
                    booked: "Booking verified",
                    updated: "Booking updated",
                    human_handoff: "Human handoff",
                    critical_escalated: "Human handoff",
                    safety_refused: "Safety block",
                    silent: "Human takeover",
                    weather_rescheduled: "Weather cascade",
                    slot_full: "Capacity limit",
                  } as Partial<Record<AgentDecision["outcome"], string>>
                )[d.outcome] ??
                d.outcome
                  .replaceAll("_", " ")
                  .replace(/^./, (c) => c.toUpperCase()));
        addTrace({
          title,
          rule: d.ruleFired,
          reason: d.reason,
          tone: safety
            ? "red"
            : d.outcome === "guide_held" ||
                d.outcome === "weather_rescheduled" ||
                d.outcome === "slot_full"
              ? "amber"
              : "cyan",
          time: nowLabel,
          split: data.softHold ?? d.softHold,
          outcome: d.outcome,
          slot: d.slot,
        });
      }
      if (data.silent) {
        showToast(
          "Human Takeover active — AI is silent until staff clicks 'Hand back to AI'.",
        );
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
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${++msgSeqRef.current}`,
          sender: "ai",
          text: "Couldn’t reach TrustLock. Please try again.",
          timestamp: nowLabel,
        },
      ]);
    } finally {
      setSending(false);
      setIsMedicalSending(false);
    }
  };

  const runDashboardAction = async (
    actionKey: string,
    payload: Record<string, unknown>,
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
      if (!res.ok || data.ok === false) {
        showToast(data.message ?? "Action failed.");
        return;
      }
      if (data.message) showToast(data.message);
      if (payload.action === "hand_back_ai" && data.message)
        addTrace({
          title: "AI control restored",
          rule: "HAND_BACK_AI",
          reason: data.message,
          tone: "cyan",
          time: new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          }),
        });
      if (payload.action === "river_rise" && data.cascadePrompt) {
        addTrace({
          title: "Weather cascade",
          rule: "CANCELLED_WEATHER",
          tone: "amber",
          reason: data.cascadePrompt,
          weather: true,
          time: data.state?.weatherCascade?.triggeredAt ?? "Live",
        });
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
        setTraces([]);
        activeContact.current = DEFAULT_PHONE;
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
      if (
        payload.action === "handoff_reply" &&
        typeof payload.handoffId === "string"
      ) {
        setOwnerReplyDrafts((prev) => ({
          ...prev,
          [payload.handoffId as string]: "",
        }));
      }
      if (
        payload.action === "teach_faq" &&
        typeof payload.unknownId === "string"
      ) {
        setFaqAnswerDrafts((prev) => ({
          ...prev,
          [payload.unknownId as string]: "",
        }));
      }
    } catch {
      showToast("Failed to execute action.");
    } finally {
      setBusyAction(null);
    }
  };

  async function testWeather() {
    startTestGuest("Weather test");
    if (!state?.weatherCascade?.active) {
      await runDashboardAction("river_rise", {
        action: "river_rise",
        slot: "15:00",
      });
      return;
    }
    // Read the existing cascade without cancelling or alerting the same groups twice.
    setBusyAction("weather-status");
    try {
      const response = await fetch(`/api/agent?operatorId=${operatorId}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Weather state unavailable");
      const snapshot: VantiqState = await response.json();
      syncStateAndHandoffs(snapshot, activeTab);
      const cascade = snapshot.weatherCascade;
      if (!cascade?.active) {
        await runDashboardAction("river_rise", {
          action: "river_rise",
          slot: "15:00",
        });
        return;
      }
      addTrace({
        title: "Weather cascade",
        rule: "CANCELLED_WEATHER",
        reason: cascade.promptMessage,
        weather: true,
        tone: "amber",
        time: cascade.triggeredAt,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `weather-${++msgSeqRef.current}`,
          sender: "ai",
          text: cascade.promptMessage,
          timestamp: cascade.triggeredAt,
        },
      ]);
    } catch {
      showToast("Weather status unavailable.");
    } finally {
      setBusyAction(null);
    }
  }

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

  const cleanPhone = customerPhone.trim() || DEFAULT_PHONE;
  const activeCustomerId = normalizeIdClient(cleanPhone);
  const activeMemory = state?.customerMemory[activeCustomerId];
  const isHumanTakeoverActive = activeMemory?.mode === "human";
  const activeBooking = state?.bookings.find(
    (b) => b.customerId === activeCustomerId && b.status === "confirmed",
  );
  const humanLockedCustomers = Object.values(
    state?.customerMemory ?? {},
  ).filter((m) => m.mode === "human");

  const isThreePmCancelled =
    operatorId === "shanti_rishikesh" &&
    (state?.slots
      .filter((s) => s.slot === "15:00")
      .every((s) => s.status === "cancelled_river_rise") ??
      false);

  const waitingHandoffs: HandoffRequest[] = (
    state?.handoffRequests ?? []
  ).filter((h) => h.status === "waiting");
  const openAlertsCount = state?.kpis.criticalAlerts ?? 0;
  const tab2AttentionCount =
    openAlertsCount +
    waitingHandoffs.length +
    (state?.unknownQuestions?.length ?? 0);
  const tab2BadgeCount =
    unreadTab2Count > 0 ? unreadTab2Count : tab2AttentionCount;

  const handoffSecondsLeft =
    waitingHandoff && nowMs > 0
      ? Math.max(0, Math.ceil((waitingHandoff.expiresAt - nowMs) / 1000))
      : 20;

  const latest = traces[0];
  const liveHolds = state?.holds.filter((h) => h.expiresAtMs > nowMs) ?? [];
  const guideHolds = liveHolds.filter((h) => h.kind === "guide");
  const graceLocks =
    state?.slots.filter((s) => (s.graceLockUntil ?? 0) > nowMs) ?? [];
  const weather = state?.weatherCascade;
  const tone =
    latest?.tone === "red" || (!latest && isHumanTakeoverActive)
      ? "red"
      : guideHolds.length ||
          weather?.active ||
          (latest?.tone === "amber" && latest.outcome !== "guide_held")
        ? "amber"
        : "cyan";
  const coreStatus = !connected
    ? state
      ? "Connection interrupted"
      : "Connecting"
    : tone === "red"
      ? (latest?.title ?? "Human takeover")
      : guideHolds.length
        ? "Guide lock active"
        : weather?.active
          ? "Weather warning"
          : latest?.outcome === "slot_full"
            ? "Capacity limit"
            : "System verified";
  const rafting = operatorId === "shanti_rishikesh";
  const resource =
    state?.slots.find(
      (s) =>
        s.activityId === (rafting ? "rafting" : "court_hourly") &&
        s.slot === (guideHolds[0]?.slot ?? (rafting ? "09:00" : "18:00")),
    ) ?? state?.slots[0];
  const freeSeats = resource
    ? Math.max(0, resource.capacity - resource.booked - resource.activeHolds)
    : 0;
  const overages = state?.slots.filter(
    (s) => s.booked + s.activeHolds > s.capacity,
  ).length;
  const agentBusy = sending || busyAction !== null;
  const go = (next: Panel) => {
    setPanel(next);
    if (next === "Telemetry") {
      setUnreadTab2Count(0);
      setDeskView("Handoffs");
    }
  };
  const judgeChips = [
    {
      label: "🛶 Guide Bottleneck",
      guest: "Guide test",
      message: "Please reserve a guide lock for 2 people for 9 AM rafting.",
      river: true,
    },
    {
      label: "👶 6-Mo Baby Block",
      guest: "Safety test",
      message: `Can I bring my 6-month-old baby to ${rafting ? "rafting" : "badminton"}?`,
    },
    {
      label: "⛈️ Weather Cascade",
      guest: "Weather test",
      message: "",
      river: true,
    },
    {
      label: "😡 Anger Escalation",
      guest: "Handoff test",
      message: "I'm angry about my booking. This service is pathetic.",
    },
  ];
  async function copySplit(hold: SoftHoldInfo, id: string) {
    const text = `${hold.activityName} at ${hold.slot} · ${hold.operatorName}. Squad of ${hold.partySize}: ₹${hold.tokenPerHead}/head (₹${hold.totalToken} total) to okghumo@upi. Balance ₹${hold.balanceAtDesk} at the desk.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      showToast("Squad split copied.");
    } catch {
      showToast("Clipboard access unavailable.");
    }
  }
  function splitCard(hold: SoftHoldInfo, id: string) {
    return (
      <div className="split-card">
        <span>Token-advance squad split</span>
        <strong>
          ₹{hold.tokenPerHead} × {hold.partySize} = ₹
          {hold.totalToken.toLocaleString("en-IN")}
        </strong>
        <small>
          ₹{hold.balanceAtDesk.toLocaleString("en-IN")} due at check-in ·{" "}
          {formatCountdown(hold.expiresAtMs, nowMs) ?? "Expired"}
        </small>
        <button onClick={() => copySplit(hold, id)}>
          <Copy size={12} />
          {copiedMsgId === id ? "Copied" : "Copy squad split"}
        </button>
      </div>
    );
  }
  const showWeather = latest?.weather && weather?.active;
  const activePanelLabel =
    panel === "Overview"
      ? "Command overview"
      : panel === "Live Guardrail"
        ? "Live guardrail"
        : "Operator telemetry";

  return (
    <div className="console" data-tone={tone}>
      <ConsoleIntro />
      <header className="topbar">
        <div className="top-inner">
          <button
            className="brand"
            onClick={() => go("Overview")}
            aria-label="VantiQ overview"
          >
            <svg viewBox="0 0 34 30" aria-hidden="true">
              <path d="m1 3 13 24 5-9-8-15Z" fill="currentColor" />
              <path d="m21 3-5 8 5 9 10-17Z" fill="#f3bd69" />
            </svg>
            <span>
              Vanti<i>Q</i>
            </span>
          </button>
          <nav className="pill-nav" aria-label="Command center">
            {(["Overview", "Live Guardrail", "Telemetry"] as const).map(
              (item, i) => {
                const Icon = [LayoutDashboard, ShieldCheck, Activity][i];
                return (
                  <button
                    key={item}
                    aria-current={panel === item ? "page" : undefined}
                    onClick={() => go(item)}
                  >
                    <Icon size={14} />
                    {item}
                  </button>
                );
              },
            )}
          </nav>
          <span className="online-pill" data-connected={connected}>
            <i className="dot" />
            {connected
              ? "TRUSTLOCK: ACTIVE"
              : state
                ? "TRUSTLOCK: OFFLINE"
                : "CONNECTING"}
          </span>
        </div>
      </header>
      <main className="workspace">
        <div className="page-heading">
          <div>
            <div className="kicker">
              <span className="signal-dash" /> OPERATIONS CONSOLE
            </div>
            <h1>
              {activePanelLabel}
              <span>.</span>
            </h1>
          </div>
          <label className="operator-select">
            <MapPin size={14} />
            <select
              aria-label="Active operator"
              value={operatorId}
              disabled={agentBusy}
              onChange={(e) =>
                handleOperatorSwitch(e.target.value as OperatorId)
              }
            >
              {OPERATOR_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <ChevronDown size={13} />
          </label>
        </div>
        {panel === "Overview" && (
          <>
            <div className="overview-grid">
              <section className="core-panel glass">
                <div className="card-head">
                  <span className="icon-tile blue">
                    <Orbit size={18} />
                  </span>
                  <h2>Guardrail core</h2>
                  <span className="live-label">
                    <i />
                    {connected ? "LIVE" : "OFFLINE"}
                  </span>
                </div>
                <div className="core-field">
                  <TrustCore />
                  <div className="core-tag">
                    <i />{" "}
                    {tone === "red"
                      ? "SAFETY ALERT"
                      : tone === "amber"
                        ? "GUARD ACTIVE"
                        : "TRUST ENGINE"}
                  </div>
                  <span className="cross cross-a">+</span>
                  <span className="cross cross-b">+</span>
                  <span className="cross cross-c">+</span>
                  <span className="cross cross-d">+</span>
                </div>
                <div className="core-footer">
                  <span className="core-state">
                    <span className="core-led" />
                    {coreStatus}
                  </span>
                  <span className="aura-key">
                    Aura signal <AudioLines size={22} />
                  </span>
                </div>
              </section>
              <div className="side-panels">
                <section className="glass resource-panel">
                  <div className="card-head">
                    <span className="icon-tile amber">
                      <Layers3 size={17} />
                    </span>
                    <h2>Resource bottleneck</h2>
                    <span className="side-meta">{resource?.slot ?? "—"}</span>
                  </div>
                  <div className="resource-body">
                    <div className="data-label">
                      {rafting ? "MIN(RAFTS, GUIDES)" : "COURT CAPACITY"}
                    </div>
                    <div className="meters">
                      {(rafting
                        ? [
                            { name: "Rafts", value: resource?.totalRafts },
                            {
                              name: "Guides",
                              value: resource?.availableGuides,
                            },
                          ]
                        : [
                            { name: "Capacity", value: resource?.capacity },
                            { name: "Open", value: freeSeats },
                          ]
                      ).map(({ name, value }, i) => (
                        <div className="meter" key={name}>
                          <span>{name}</span>
                          <div
                            style={
                              {
                                "--fill": `${(100 * (value ?? 0)) / Math.max(1, rafting ? (resource?.totalRafts ?? 1) : (resource?.capacity ?? 1))}%`,
                              } as React.CSSProperties
                            }
                            data-amber={i === 1}
                          >
                            <i />
                          </div>
                          <b>{value ?? "—"}</b>
                        </div>
                      ))}
                    </div>
                    <div className="capacity-line">
                      <span>
                        <b>{resource ? freeSeats : "—"}</b> /{" "}
                        {resource?.capacity ?? "—"} seats open
                      </span>
                      <span>
                        <Clock size={12} />
                        {guideHolds.length
                          ? `${formatCountdown(guideHolds[0].expiresAtMs, nowMs)} guide lock`
                          : "No guide lock"}
                      </span>
                    </div>
                  </div>
                </section>
                <section className="glass decision-panel">
                  <div className="card-head">
                    <span className="icon-tile violet">
                      <ScanLine size={17} />
                    </span>
                    <h2>Decision trace</h2>
                    <button
                      className="plain-icon to-trace"
                      aria-label="Open live guardrail trace"
                      onClick={() => go("Live Guardrail")}
                    >
                      <ArrowRight size={16} />
                    </button>
                  </div>
                  <div
                    className="decision-content"
                    key={traces.length + (latest?.rule ?? "") + latest?.time}
                    aria-live="polite"
                  >
                    <span className="trace-label" data-tone={latest?.tone}>
                      <i />
                      {latest ? latest.rule : "STANDBY"}
                    </span>
                    <h3>
                      {latest?.split
                        ? "Token-advance squad split"
                        : (latest?.title ?? "Awaiting a request")}
                    </h3>
                    {latest?.split ? (
                      <div className="decision-split">
                        <span>
                          ₹{latest.split.tokenPerHead} ×{" "}
                          {latest.split.partySize} ={" "}
                          <b>
                            ₹{latest.split.totalToken.toLocaleString("en-IN")}
                          </b>
                        </span>
                        <button
                          className="text-link"
                          onClick={() => copySplit(latest.split!, "summary")}
                        >
                          <Copy size={12} />
                          {copiedMsgId === "summary" ? "Copied" : "Copy split"}
                        </button>
                      </div>
                    ) : showWeather ? (
                      <div className="weather-choices">
                        {[
                          "07:00 tomorrow",
                          "09:00 tomorrow",
                          "Full refund",
                        ].map((label, i) => (
                          <button
                            key={label}
                            disabled={agentBusy}
                            onClick={() => {
                              setChatOpen(true);
                              void sendMessage(String(i + 1));
                            }}
                          >
                            <b>{i + 1}</b>
                            {label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p>
                        {latest?.reason ??
                          "Run a scenario to inspect the agent’s rule trace."}
                      </p>
                    )}
                    {latest?.tone === "red" && isHumanTakeoverActive && (
                      <button
                        className="text-link"
                        onClick={() => go("Telemetry")}
                      >
                        Open operator desk <ArrowRight size={12} />
                      </button>
                    )}
                  </div>
                </section>
              </div>
            </div>
            <div className="section-rule">
              <span>Operational metrics</span>
              <i />
              <span className="data-label">
                <i className="tiny-dot" /> LIVE TELEMETRY
              </span>
            </div>
            <section className="metrics glass" aria-label="Operational metrics">
              {[
                {
                  name: "Double bookings",
                  value: overages,
                  icon: ShieldCheck,
                  color: "green",
                },
                {
                  name: "Revenue protected",
                  value: state
                    ? `₹${state.revenueLedger.savedRevenue.toLocaleString("en-IN")}`
                    : undefined,
                  icon: TrendingUp,
                  color: "amber",
                },
                {
                  name: "Active locks",
                  value: state
                    ? liveHolds.length + graceLocks.length
                    : undefined,
                  icon: LockKeyhole,
                  color: "violet",
                },
              ].map(({ name, value, icon: Icon, color }) => (
                <div className="metric" key={name}>
                  <div>
                    <span>{name}</span>
                    <strong>{value ?? "—"}</strong>
                  </div>
                  <span className={`metric-art ${color}`}>
                    <Icon size={23} strokeWidth={1.5} />
                  </span>
                </div>
              ))}
            </section>
          </>
        )}
        {panel === "Live Guardrail" && (
          <section className="glass trace-log">
            <div className="card-head">
              <span className="icon-tile violet">
                <ScanLine size={18} />
              </span>
              <h2>Session decision trace</h2>
              <span className="side-meta">{traces.length} events</span>
            </div>
            {!traces.length && (
              <div className="empty-trace">
                <Orbit size={32} />
                <h3>Awaiting a request</h3>
                <p>
                  Send a message or run a scenario to see the rule and its
                  decision.
                </p>
                <button
                  className="action-btn"
                  onClick={() => setChatOpen(true)}
                >
                  Test TrustLock Agent <ArrowRight size={15} />
                </button>
              </div>
            )}
            {traces.map((t, i) => (
              <article
                className="trace-row"
                key={traces.length - i}
                data-tone={t.tone}
              >
                <div className="data-label">
                  {t.time} · {t.rule}
                </div>
                <h3>{t.title}</h3>
                <p>{t.reason}</p>
                {t.split && splitCard(t.split, `trace-${i}`)}
              </article>
            ))}
          </section>
        )}
        {panel === "Telemetry" && (
          <div className="operator-desk">
            <div className="desk-intro">
              <div className="desk-nav" aria-label="Operator tools">
                {["Handoffs", "Inventory", "Revenue", "Audit & FAQ"].map(
                  (v) => (
                    <button
                      key={v}
                      aria-pressed={deskView === v}
                      onClick={() => setDeskView(v)}
                    >
                      {v}
                      {v === "Handoffs" && tab2BadgeCount > 0
                        ? ` · ${tab2BadgeCount}`
                        : ""}
                    </button>
                  ),
                )}
              </div>
              <button
                className="action-btn"
                disabled={agentBusy}
                onClick={() => runDashboardAction("reset", { action: "reset" })}
              >
                <RotateCcw size={13} /> Reset demo
              </button>
            </div>
            <section className="flex flex-col gap-4">
              {deskView === "Handoffs" && (
                <>
                  {/* Human Takeover Locks ("Hand back to AI") */}
                  {humanLockedCustomers.length > 0 && (
                    <div className="rounded-xl border border-[#ef4444]/60 bg-[#ef4444]/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs">
                        <span className="font-bold uppercase tracking-wide text-[#ef4444]">
                          Human Takeover Lock Active (
                          {humanLockedCustomers.length})
                        </span>
                        <p className="text-white/85 mt-0.5">
                          AI is silent for escalated chats until staff hands
                          control back to AI.
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {humanLockedCustomers.map((cust) => (
                          <button
                            key={cust.customerId}
                            onClick={() =>
                              runDashboardAction(
                                `handback:${cust.customerId}`,
                                {
                                  action: "hand_back_ai",
                                  customerId: cust.customerId,
                                },
                              )
                            }
                            disabled={
                              busyAction === `handback:${cust.customerId}`
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#83dce4] px-3 py-1.5 text-xs font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-50"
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
                    <div className="rounded-xl border-2 border-[#83dce4] bg-[#83dce4]/10 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Headphones className="h-4 w-4 text-[#83dce4] animate-pulse" />
                          <h2 className="text-sm font-bold uppercase tracking-wide text-[#83dce4]">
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
                            ? Math.max(
                                0,
                                Math.ceil((h.expiresAt - nowMs) / 1000),
                              )
                            : 20;
                        const draft = ownerReplyDrafts[h.id] ?? "";

                        return (
                          <div
                            key={h.id}
                            className="rounded-xl border border-[#29303a] bg-[#0f1218] p-3.5 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs font-bold text-white">
                                <span>{h.customerName}</span>
                                {channelBadge(h.channel)}
                                <span className="font-mono font-normal text-[#8b949e]">
                                  ({h.phone})
                                </span>
                              </div>
                              <span className="rounded-full bg-[#83dce4]/15 border border-[#83dce4]/40 px-2.5 py-0.5 text-[11px] font-mono font-bold text-[#83dce4]">
                                {secsLeft}s remaining
                              </span>
                            </div>

                            <p className="text-xs text-white/90">
                              &ldquo;{h.customerMessage}&rdquo;
                            </p>

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!draft.trim()) return;
                                void runDashboardAction(
                                  `handoff-reply:${h.id}`,
                                  {
                                    action: "handoff_reply",
                                    handoffId: h.id,
                                    reply: draft,
                                  },
                                );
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
                                className="flex-1 min-w-[200px] rounded-lg border border-[#29303a] bg-[#12161c] px-3 py-2 text-xs text-white placeholder-[#8b949e] focus:border-[#83dce4] focus:outline-none"
                              />
                              <button
                                type="submit"
                                disabled={
                                  !draft.trim() ||
                                  busyAction === `handoff-reply:${h.id}`
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#83dce4] px-3.5 py-2 text-xs font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-40"
                              >
                                <Send className="h-3.5 w-3.5" />
                                Send Reply
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runDashboardAction(
                                    `handoff-unavail:${h.id}`,
                                    {
                                      action: "handoff_timeout",
                                      handoffId: h.id,
                                    },
                                  )
                                }
                                disabled={
                                  busyAction === `handoff-unavail:${h.id}`
                                }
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
                </>
              )}
              {deskView === "Revenue" && (
                <>
                  {/* Top KPI Bar */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="desk-glass rounded-xl border p-4">
                      <div className="flex items-center justify-between text-xs text-[#8b949e]">
                        <span>Today&apos;s Revenue</span>
                        <IndianRupee className="h-3.5 w-3.5 text-[#83dce4]" />
                      </div>
                      <div className="mt-1.5 text-2xl font-black text-white">
                        ₹
                        {(state?.kpis.todaysRevenue ?? 0).toLocaleString(
                          "en-IN",
                        )}
                      </div>
                    </div>

                    <div className="desk-glass rounded-xl border p-4">
                      <div className="flex items-center justify-between text-xs text-[#8b949e]">
                        <span>Confirmed Seats</span>
                        <Users className="h-3.5 w-3.5 text-[#83dce4]" />
                      </div>
                      <div className="mt-1.5 text-2xl font-black text-white">
                        {state?.kpis.confirmedSeats ?? 0}
                      </div>
                    </div>

                    <div className="desk-glass rounded-xl border p-4">
                      <div className="flex items-center justify-between text-xs text-[#8b949e]">
                        <span>Prevented Clashes</span>
                        <ShieldCheck className="h-3.5 w-3.5 text-[#83dce4]" />
                      </div>
                      <div className="mt-1.5 text-2xl font-black text-[#83dce4]">
                        {state?.kpis.preventedClashes ?? 0}
                      </div>
                    </div>

                    <div
                      className={`rounded-xl border p-4 ${
                        openAlertsCount > 0
                          ? "border-[#ef4444] bg-[#ef4444]/10"
                          : "border-[#29303a] bg-[#12161c]"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-[#8b949e]">
                        <span>Critical Alerts</span>
                        <ShieldAlert
                          className={`h-3.5 w-3.5 ${
                            openAlertsCount > 0
                              ? "text-[#ef4444]"
                              : "text-[#8b949e]"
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
                </>
              )}
              {deskView === "Audit & FAQ" && (
                <>
                  {/* Card A — Live Red-Team Audit */}
                  <div className="desk-glass rounded-xl border p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#83dce4]" />
                        <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                          Live Red-Team Audit
                        </h2>
                        {redTeamReport && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                              redTeamReport.passed === redTeamReport.total
                                ? "bg-[#83dce4] text-black"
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
                            className="inline-flex items-center gap-1 rounded-lg border border-[#29303a] bg-[#0f1218] px-2.5 py-1.5 text-xs font-semibold text-[#8b949e] hover:text-white transition cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#83dce4] px-3.5 py-1.5 text-xs font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-50"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {busyAction === "redteam"
                            ? "Running 8/8 Audit..."
                            : "Run 8/8 Guardrail Audit"}
                        </button>
                      </div>
                    </div>

                    {redTeamReport && redTeamExpanded && (
                      <div className="overflow-x-auto rounded-xl border border-[#29303a] bg-[#0f1218]">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#29303a] text-[11px] uppercase text-[#8b949e]">
                            <tr>
                              <th className="px-3 py-2">Test</th>
                              <th className="px-3 py-2">Adversarial Input</th>
                              <th className="px-3 py-2">Rule Fired</th>
                              <th className="px-3 py-2 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#29303a]">
                            {redTeamReport.results.map((r) => (
                              <tr key={r.id} className="hover:bg-[#12161c]/50">
                                <td className="px-3 py-2 font-mono font-bold text-white">
                                  {r.id}
                                </td>
                                <td className="px-3 py-2 text-white/90 max-w-md truncate">
                                  {r.input}
                                </td>
                                <td className="px-3 py-2 font-mono text-[11px] text-[#8b949e]">
                                  {r.ruleFired}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <span
                                    className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-black ${
                                      r.status === "PASS"
                                        ? "bg-[#83dce4] text-black"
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
                </>
              )}
              {deskView === "Revenue" && (
                <>
                  {/* Card C — OkGhumo Revenue & Drop-Off Ledger */}
                  <div className="desk-glass rounded-xl border p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-[#83dce4]" />
                        <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                          OkGhumo Revenue &amp; Drop-Off Ledger
                        </h2>
                      </div>
                      <span className="text-[11px] text-[#8b949e]">
                        {Math.round(
                          (state?.revenueLedger.commissionRate ?? 0.15) * 100,
                        )}
                        % Comm. · 18% GST Ready
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="rounded-lg border border-[#29303a] bg-[#0f1218] p-2.5">
                        <div className="text-[#8b949e]">Total Revenue</div>
                        <div className="mt-1 text-base font-black text-white">
                          ₹
                          {(
                            state?.revenueLedger.totalRevenue ?? 0
                          ).toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#29303a] bg-[#0f1218] p-2.5">
                        <div className="text-[#8b949e]">Saved Revenue</div>
                        <div className="mt-1 text-base font-black text-[#83dce4]">
                          ₹
                          {(
                            state?.revenueLedger.savedRevenue ?? 0
                          ).toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#29303a] bg-[#0f1218] p-2.5">
                        <div className="text-[#8b949e]">
                          OkGhumo Comm. + GST
                        </div>
                        <div className="mt-1 text-base font-black text-white">
                          ₹
                          {(
                            (state?.revenueLedger.okghumoCommission ?? 0) +
                            (state?.revenueLedger.gstAmount ?? 0)
                          ).toLocaleString("en-IN")}
                        </div>
                        <div className="text-[10px] text-[#8b949e]">
                          ₹
                          {(
                            state?.revenueLedger.okghumoCommission ?? 0
                          ).toLocaleString("en-IN")}{" "}
                          + ₹
                          {(state?.revenueLedger.gstAmount ?? 0).toLocaleString(
                            "en-IN",
                          )}{" "}
                          GST
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#29303a] bg-[#0f1218] p-2.5">
                        <div className="text-[#8b949e]">
                          Operator Net Payout
                        </div>
                        <div className="mt-1 text-base font-black text-white">
                          ₹
                          {(
                            state?.revenueLedger.netOperatorPayout ?? 0
                          ).toLocaleString("en-IN")}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-[#8b949e] font-semibold">
                          Drop-Off Reasons:
                        </span>
                        <span className="rounded border border-[#29303a] bg-[#0f1218] px-2 py-0.5">
                          Slot Full:{" "}
                          <strong className="text-white">
                            {state?.dropOffReasons.SLOT_FULL ?? 0}
                          </strong>
                        </span>
                        <span className="rounded border border-[#29303a] bg-[#0f1218] px-2 py-0.5">
                          Safety Limit:{" "}
                          <strong className="text-white">
                            {state?.dropOffReasons.AGE_WEIGHT_LIMIT ?? 0}
                          </strong>
                        </span>
                        <span className="rounded border border-[#29303a] bg-[#0f1218] px-2 py-0.5">
                          Medical:{" "}
                          <strong className="text-[#ef4444]">
                            {state?.dropOffReasons.MEDICAL_ESCALATION ?? 0}
                          </strong>
                        </span>
                        <span className="rounded border border-[#29303a] bg-[#0f1218] px-2 py-0.5">
                          Ghosted:{" "}
                          <strong className="text-amber-300">
                            {state?.dropOffReasons.GHOSTED_LEAD ?? 0}
                          </strong>
                        </span>
                      </div>

                      {humanLockedCustomers.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {humanLockedCustomers.map((cust) => (
                            <button
                              key={`cardc-${cust.customerId}`}
                              onClick={() =>
                                runDashboardAction(
                                  `handback:${cust.customerId}`,
                                  {
                                    action: "hand_back_ai",
                                    customerId: cust.customerId,
                                  },
                                )
                              }
                              disabled={
                                busyAction === `handback:${cust.customerId}`
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#83dce4] px-2.5 py-1 text-[11px] font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Hand back to AI ({cust.name})
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
              {deskView === "Inventory" && (
                <>
                  {/* Live Slots + River Rose Emergency */}
                  <div className="desk-glass rounded-xl border p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                          Live Slots · Walk-in &amp; Grace Locks
                        </h2>
                        <p className="text-xs text-[#8b949e]">
                          Atomic capacity shared between WhatsApp AI and
                          reception desk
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
                          disabled={
                            busyAction === "river_rise" || isThreePmCancelled
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#ef4444] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#ef4444]/90 transition cursor-pointer disabled:opacity-45"
                        >
                          <Waves className="h-3.5 w-3.5" />
                          {isThreePmCancelled
                            ? "3 PM Halted (River Rose)"
                            : "River Rose (Cancel 3 PM)"}
                        </button>
                      )}
                    </div>

                    {guideHolds.map((hold) => (
                      <div key={hold.id} className="guide-timer">
                        <Clock size={13} /> {hold.slot} · {hold.customerName} ·{" "}
                        {hold.seats} seats{" "}
                        <strong>
                          {formatCountdown(hold.expiresAtMs, nowMs)}
                        </strong>
                      </div>
                    ))}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {(state?.slots ?? []).map((slot) => {
                        const usedSeats = slot.booked + (slot.activeHolds ?? 0);
                        const remaining = Math.max(
                          0,
                          slot.capacity - usedSeats,
                        );
                        const pct = Math.min(
                          100,
                          Math.round((usedSeats / slot.capacity) * 100),
                        );
                        const cancelled =
                          slot.status === "cancelled_river_rise";
                        const countdown = formatCountdown(
                          slot.graceLockUntil,
                          nowMs,
                        );
                        const latestOnlineBooking = state?.bookings.find(
                          (b) =>
                            b.activityId === slot.activityId &&
                            b.slot === slot.slot &&
                            b.status === "confirmed" &&
                            b.source === "online",
                        );
                        const graceTargetId =
                          slot.graceBookingId ?? latestOnlineBooking?.id;

                        return (
                          <div
                            key={slot.key}
                            className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                              cancelled
                                ? "border-[#ef4444]/60 bg-[#ef4444]/10"
                                : countdown
                                  ? "border-[#83dce4]/60 bg-[#0f1218]"
                                  : "border-[#29303a] bg-[#0f1218]"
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
                                        : "bg-[#83dce4]/15 text-[#83dce4]"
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
                                    {slot.totalRafts} Rafts ·{" "}
                                    {slot.availableGuides}{" "}
                                    {slot.availableGuides === 1
                                      ? "Guide"
                                      : "Guides"}{" "}
                                    · {slot.capacity} max seats
                                  </div>
                                )}

                              <div className="mt-2.5 h-1.5 w-full rounded-full bg-[#12161c] overflow-hidden">
                                <div
                                  className={`h-full transition-all ${
                                    cancelled || remaining === 0
                                      ? "bg-[#ef4444]"
                                      : "bg-[#83dce4]"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>

                              {countdown && (
                                <div className="mt-2 inline-flex items-center gap-1 rounded border border-[#83dce4]/40 bg-[#83dce4]/10 px-2 py-0.5 text-[10px] font-semibold text-[#83dce4]">
                                  <Clock className="h-3 w-3" />
                                  15m Grace Lock · {countdown}
                                </div>
                              )}
                              {(slot.activeHolds ?? 0) > 0 && (
                                <div className="mt-2 ml-1.5 inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                  {slot.activeHolds} active held seat(s)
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
                                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-[#29303a] bg-[#12161c] px-2 py-1.5 text-[11px] font-semibold text-white hover:border-[#83dce4] hover:text-[#83dce4] transition cursor-pointer disabled:opacity-40"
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
                                    ? "border-[#83dce4] bg-[#83dce4] text-black"
                                    : "border-[#29303a] bg-[#12161c] text-white hover:border-white/50"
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

                    {/* Shared Calendar Feed across all 5 channels */}
                    <div className="border-t border-[#29303a] pt-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#8b949e]">
                          Shared Calendar · Multi-Channel Bookings
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {channelBadge("WhatsApp")}
                          {channelBadge("Instagram")}
                          {channelBadge("Ad Click")}
                          {channelBadge("Call")}
                          {channelBadge("Desk Walk-in")}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {(state?.bookings ?? []).slice(0, 6).map((b) => (
                          <div
                            key={b.id}
                            className="rounded-lg border border-[#29303a] bg-[#0f1218] px-2.5 py-2 text-[11px] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {b.name} · {b.groupSize} seat(s)
                              </div>
                              <div className="text-[#8b949e] truncate">
                                {b.activityName} ({b.slot})
                              </div>
                            </div>
                            {channelBadge(
                              b.source === "desk_walkin"
                                ? "Desk Walk-in"
                                : b.channel,
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}
              {deskView === "Audit & FAQ" && (
                <>
                  {/* Card B — Self-Learning FAQ Inbox */}
                  <div className="desk-glass rounded-xl border p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <BookOpenCheck className="h-4 w-4 text-[#83dce4]" />
                        <h2 className="text-sm font-bold uppercase tracking-wide text-white">
                          Self-Learning FAQ Inbox
                        </h2>
                      </div>
                      <span className="text-[11px] text-[#8b949e]">
                        {state?.unknownQuestions?.length ?? 0} unknown ·{" "}
                        {state?.learnedFaqs?.length ?? 0} learned
                      </span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-[#8b949e]">
                          Unknown Customer Questions (AI never guesses)
                        </div>
                        {(state?.unknownQuestions ?? []).length === 0 ? (
                          <div className="rounded-lg border border-dashed border-[#29303a] bg-[#0f1218] p-3 text-xs text-[#8b949e]">
                            No pending questions. Ask &ldquo;Are lockers
                            free?&rdquo; or &ldquo;Is parking available?&rdquo;
                            on Tab 1.
                          </div>
                        ) : (
                          state?.unknownQuestions.map((uq) => (
                            <form
                              key={uq.id}
                              onSubmit={(e) => {
                                e.preventDefault();
                                const ans = (
                                  faqAnswerDrafts[uq.id] ?? ""
                                ).trim();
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
                                  className="flex-1 rounded-lg border border-[#29303a] bg-[#0f1218] px-2.5 py-1.5 text-xs text-white placeholder-[#8b949e] focus:border-[#83dce4] focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={
                                    !(faqAnswerDrafts[uq.id] ?? "").trim()
                                  }
                                  className="rounded-lg bg-[#83dce4] px-3 py-1.5 text-xs font-bold text-black hover:brightness-95 transition cursor-pointer disabled:opacity-40"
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
                              className="rounded-lg border border-[#29303a] bg-[#0f1218] p-2.5 text-xs space-y-1"
                            >
                              <div className="font-bold text-[#83dce4]">
                                {faq.question}
                              </div>
                              <div className="text-white/90">{faq.answer}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}
              {deskView === "Handoffs" && (
                <>
                  {/* Critical Alerts (Red) + 8 PM Promise Ledger */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="desk-glass rounded-xl border p-4 flex flex-col gap-3">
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
                          <div className="rounded-lg border border-dashed border-[#29303a] bg-[#0f1218] p-5 text-center text-xs text-[#8b949e]">
                            No open critical alerts. Medical, pregnancy,
                            under-age, or &gt;10 group discount requests trigger
                            a Red Alert here.
                          </div>
                        ) : (
                          state?.ownerAlerts.map((alert) => (
                            <div
                              key={alert.id}
                              className={`rounded-xl border p-3.5 space-y-2 ${
                                alert.status === "open"
                                  ? "border-[#ef4444] bg-[#ef4444]/10"
                                  : "border-[#29303a] bg-[#0f1218] opacity-75"
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="rounded bg-[#ef4444] px-1.5 py-0.5 text-[10px] font-black text-white">
                                    RED CRITICAL ALERT
                                  </span>
                                  {channelBadge(alert.channel)}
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
                                <span className="text-[#83dce4]">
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
                                      className="inline-flex items-center gap-1 rounded-lg border border-[#ef4444]/60 bg-[#0f1218] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#ef4444]/20 transition cursor-pointer"
                                    >
                                      <PhoneCall className="h-3 w-3 text-[#ef4444]" />
                                      Call Customer
                                    </button>
                                    <button
                                      onClick={() =>
                                        runDashboardAction(
                                          `approve:${alert.id}`,
                                          {
                                            action: "approve_alert",
                                            alertId: alert.id,
                                            resolution: "approved",
                                          },
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#83dce4] px-2.5 py-1 text-[11px] font-bold text-black hover:brightness-95 transition cursor-pointer"
                                    >
                                      <CheckCircle2 className="h-3 w-3" />
                                      Approve
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[11px] font-bold text-[#83dce4] uppercase">
                                    {alert.status}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="desk-glass rounded-xl border p-4 flex flex-col gap-3">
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
                            className="rounded-xl border border-[#29303a] bg-[#0f1218] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-bold text-white truncate">
                                  {entry.customerName}
                                </span>
                                {channelBadge(entry.channel)}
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
                                  entry.status === "confirmed" ||
                                  entry.status === "approved"
                                    ? "text-[#83dce4]"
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
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#83dce4] px-2.5 py-1 text-[10px] font-bold text-black hover:brightness-95 transition cursor-pointer"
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
                </>
              )}
            </section>{" "}
          </div>
        )}
        <footer className="workspace-footer">
          <span>
            <ShieldCheck size={13} /> VantiQ TrustLock
          </span>
          <span className="footer-divider" /> <span>Guardrail engine</span>
        </footer>
      </main>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {chatOpen && (
        <aside className="chat-card" role="dialog" aria-label="TrustLock agent">
          <header className="chat-header">
            <span className="mini-orb">
              <Sparkles size={16} />
            </span>
            <div>
              <h2>TrustLock agent</h2>
              <span>
                {activeChannel} · {customerName}
              </span>
            </div>
            <button
              className="plain-icon"
              aria-label="Conversation settings"
              aria-expanded={demoOpen}
              onClick={() => setDemoOpen(!demoOpen)}
            >
              <Settings2 size={16} />
            </button>
            <button
              className="plain-icon"
              aria-label="Close chat"
              onClick={closeChat}
            >
              <X size={17} />
            </button>
          </header>
          {demoOpen && (
            <div className="chat-settings">
              <label>
                Guest name
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </label>
              <label>
                Phone / test ID
                <input
                  value={customerPhone}
                  onChange={(e) => {
                    activeContact.current = e.target.value;
                    setCustomerPhone(e.target.value);
                  }}
                />
              </label>
              <label>
                Channel
                <select
                  value={activeChannel}
                  onChange={(e) =>
                    setActiveChannel(e.target.value as PlatformChannel)
                  }
                >
                  {CHANNEL_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                More scenarios
                <select
                  aria-label="Load scenario"
                  value=""
                  onChange={(e) => {
                    setInput(e.target.value);
                    setDemoOpen(false);
                    composer.current?.focus();
                  }}
                >
                  <option value="">Select a prompt</option>
                  {PRESETS_BY_OPERATOR[operatorId].map((p) => (
                    <option key={p.id} value={p.message}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              {activeBooking && (
                <small>
                  {activeBooking.activityName} · {activeBooking.slot} ·{" "}
                  {activeBooking.groupSize} seats
                </small>
              )}
            </div>
          )}
          <div
            className="thread"
            ref={chatEndRef}
            role="log"
            aria-label="Conversation"
          >
            {messages.map((msg) => (
              <div className={`message ${msg.sender}`} key={msg.id}>
                <small>
                  {msg.sender === "user"
                    ? msg.channelLabel
                    : msg.sender === "owner"
                      ? "Operator"
                      : "Trip Captain"}{" "}
                  · {msg.timestamp}
                </small>
                <p>{msg.text}</p>
                {msg.softHold && splitCard(msg.softHold, msg.id)}
              </div>
            ))}
            {sending && (
              <div className="typing">
                {isMedicalSending
                  ? "Checking safety rules…"
                  : CAPTAIN_STATUSES[captainStatusIdx]}
              </div>
            )}
            {waitingHandoff && (
              <div className="typing">
                Connecting to the owner · {handoffSecondsLeft}s
              </div>
            )}
            {isHumanTakeoverActive && (
              <button
                className="text-link"
                onClick={() => {
                  go("Telemetry");
                  closeChat();
                }}
              >
                Human takeover · Open desk <ArrowRight size={12} />
              </button>
            )}
          </div>
          <div className="chat-controls">
            <div className="data-label">TEST SCENARIOS</div>
            <div className="judge-chips">
              {judgeChips.map((chip) => (
                <button
                  key={chip.label}
                  disabled={agentBusy || (!rafting && chip.river)}
                  title={
                    !rafting && chip.river
                      ? "Available at Shanti Adventures"
                      : undefined
                  }
                  onClick={() => {
                    if (chip.message)
                      void sendMessage(chip.message, chip.guest);
                    else void testWeather();
                  }}
                >
                  {chip.label}
                </button>
              ))}
            </div>
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
            >
              <input
                aria-label="Message to TrustLock"
                placeholder="Message TrustLock…"
                ref={composer}
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                type="submit"
                aria-label="Send message"
                disabled={!input.trim() || agentBusy}
              >
                <ArrowUp size={17} />
              </button>
            </form>
          </div>
        </aside>
      )}
      <div className="launcher-wrap">
        {!chatOpen && (
          <button className="launcher-label" onClick={() => setChatOpen(true)}>
            Test TrustLock Agent <ChevronRight size={12} />
          </button>
        )}
        <button
          ref={launcher}
          className="launcher"
          aria-label={
            chatOpen ? "Minimize TrustLock agent" : "Open TrustLock agent"
          }
          aria-expanded={chatOpen}
          onClick={() => (chatOpen ? closeChat() : setChatOpen(true))}
        >
          <span />
          {chatOpen ? <X size={20} /> : <AudioLines size={21} />}
        </button>
      </div>
    </div>
  );
}
