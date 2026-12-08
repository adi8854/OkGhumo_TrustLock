"use client";

import { upcomingBrief } from "@/lib/upcomingBrief";
import VoiceCallPanel from "@/components/VoiceCallPanel";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  ArrowRight,
  LockKeyhole,
  MapPin,
  Tent, Search, Globe, X, MessageCircle, Camera, FlaskConical, HeartPulse, CircleDot, Cable, EllipsisVertical,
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
  ExtractedIntent,
  HandoffRequest,
  OperatorId,
  PlatformChannel,
  RedTeamReport,
  RushReport,
  SlotState,
  SoftHoldInfo,
  VantiqState,
} from "@/lib/rulesEngine";



type Panel = "Customer View" | "Operator / Owner View";
const emptyBooking = { name: "", phone: "", activity: "", slot: "", party: "", age: "", weight: "", youngest: "", lightest: "", heaviest: "" };
type BookingField = keyof typeof emptyBooking;
const fieldLabels: Record<BookingField, string> = {
  name: "Name", phone: "Phone", activity: "Activity", slot: "Slot",
  party: "Party Size", age: "Age", weight: "Weight (kg)", youngest: "Youngest Age in Group", lightest: "Lightest weight (kg)", heaviest: "Heaviest weight (kg)",
};
function contactDetails(message: string) {
  const phone = message.match(/(?<![\d+])(?:\+?91[ -]?)?[6-9](?:[ -]?\d){9}(?!\d)/)?.[0];
  const name = message.match(/(?:\bmy name is|\bname\s*:|\bi am|\bi['’]m)\s+([\p{L}][\p{L}'’-]*(?:\s+[A-Z][\p{L}'’-]*)?)/iu)?.[1]
    ?.split(/\s+(?:and|my|here|aged|phone|at|from|want|booking|looking|weigh)\b/i)[0];
  return { phone, name: name && !/^(?:looking|booking|interested|calling|planning|aged|years|angry|a|the|from|ready|trying)\b/i.test(name) ? name : undefined };
}
// A straightforward booking request can be reviewed before it changes inventory.
// Other messages go through the agent, including questions, updates and safety cases.
function bookingRequest(message: string) {
  const match = message.match(/^book (\d{1,2}) (am|pm) (rafting|bungee|badminton court|combo) for (\d{1,2})(?: people)?[.!]?(?: my name is [\p{L} '-]+, my phone is [\d+ -]+ and I am (\d{1,2}) years old[.!]?)?$/iu);
  if (!match) return;
  const [, hour, meridiem, activity, party, age] = match;
  const hours = Number(hour) % 12 + (meridiem.toLowerCase() === "pm" ? 12 : 0);
  return {
    activity: activity.toLowerCase().replace("badminton court", "court_hourly"),
    slot: String(hours).padStart(2, "0") + ":00",
    party, ...(age ? { age } : {}),
  };
}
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
  { id: "Desk", label: "Web" },
  { id: "WhatsApp", label: "WhatsApp" },
  { id: "Instagram", label: "Instagram" },
  { id: "Ad Click", label: "Ad Click (Reel)" },
  { id: "Call", label: "Call" },
];

function channelBadge(raw?: string) {
  return <span className="channel-badge">{raw ?? "WhatsApp"}</span>;

}

interface DemoPreset {
  id: string;
  label: string;
  message: string;
}

const DEFAULT_NAME = "Guest";
const DEFAULT_PHONE = "+91-98765-43210";
const OPERATOR_UNAVAILABLE_MSG = "Owner is currently unavailable. I've logged your request for a callback.";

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
    label: "Shanti Adventures · Rishikesh",
    title: "Shanti Adventures · Rishikesh",
    greeting:
      "Namaste! 👋 Welcome to Shanti Adventures. I’m your Trip Captain. Which adventure would you like to book?",
  },
  {
    id: "ayushman_pune",
    label: "Ayushman Badminton Court · Pune",
    title: "Ayushman Badminton Court (Lohegaon, Pune)",
    greeting:
      "Namaste! 👋 Welcome to Ayushman Badminton Court. I’m your Trip Captain. Ready to book a court?",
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
      label: "Talk to Owner",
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
    timestamp: "",
  };
}

function timeOfDay(label: string) {
  const match = label.match(/(\d{1,2}):(\d{2})\s*([ap]m)?/i);
  if (!match) return 0;
  const hour = Number(match[1]);
  return 60 * (match[3] ? hour % 12 + (match[3].toLowerCase() === "pm" ? 12 : 0) : hour) + Number(match[2]);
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

function RushCard({ operatorId, slots, defaultSlot }: { operatorId: OperatorId; slots: SlotState[]; defaultSlot?: string }) {
  const [selection, setSelection] = useState("");
  const [report, setReport] = useState<RushReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const open = slots.filter(slot => slot.status === "open");
  const slot = open.find(s => s.key === selection) ?? open.find(s => s.key === defaultSlot) ?? open[0];
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  function reset() {
    pending.current?.abort();
    pending.current = null;
    setReport(null); setBusy(false); setError("");
  }
  async function run() {
    if (!slot || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setSelection(slot.key); setBusy(true); setError(""); setReport(null);
    try {
      const res = await fetch("/api/stress-test", { method: "POST", signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({operatorId, slotTime: slot.slot, activity: slot.activityId, totalRequests: 500}) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Unable to run the simulation.");
      if (!controller.signal.aborted) setReport(data);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unable to run the simulation.");
    } finally {
      if (pending.current === controller) { pending.current = null; setBusy(false); }
    }
  }
  const visible = report && report.slotTime === slot?.slot && report.activity === slot.activityId ? report : null;
  return <section className="desk-glass rush-card">
    <h2>Peak Rush Concurrency Proof</h2>
    <p>500 one-seat requests against a copy of current slot availability.</p>
    <div className="rush-controls">
      <label>Slot<select value={slot?.key ?? ""} disabled={busy} onChange={e => { reset(); setSelection(e.target.value); }}>
        {open.map(s => <option key={s.key} value={s.key}>{s.slot} · {s.activityName}</option>)}
      </select></label>
      <button className="rush-run" disabled={busy || !slot} onClick={run}>{busy ? "Processing rush…" : "Simulate 500-Request Rush"}</button>
      <button className="text-link" onClick={reset} disabled={!busy && !report && !error}>Reset Slot</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {visible && <div role="status">
      <dl className="rush-results">
        <div><dt>Booked</dt><dd>{visible.seatsLocked} seats</dd></div>
        <div><dt>Auto-Waitlisted</dt><dd>{visible.autoWaitlisted} requests</dd></div>
        <div><dt>Double Bookings</dt><dd>{visible.doubleBookings}</dd></div>
        <div><dt>Operator Clicks</dt><dd>{visible.operatorClicksRequired}</dd></div>
      </dl>
      <p>Processed in <b>{visible.durationMs} ms</b> across Web ({visible.channelBreakdown.web}), WhatsApp ({visible.channelBreakdown.whatsapp}),
        Instagram ({visible.channelBreakdown.instagram}) &amp; Calls ({visible.channelBreakdown.call}).</p>
      <details><summary>Sample booking log</summary><ul>{visible.sampleLog.map(row =>
        <li key={row.name}>{row.name} · {row.channel} · {row.status === "LOCKED" ? "Locked" : "Waitlisted #" + row.position}</li>)}</ul></details>
    </div>}
  </section>;
}

export default function VantiqDashboardPage() {
  const [operatorId, setOperatorId] = useState<OperatorId>("shanti_rishikesh");
  const [activeChannel, setActiveChannel] =
    useState<PlatformChannel>("Desk");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [isChatOpen, setIsChatOpen] = useState(false);
  const launcherRef = useRef<HTMLButtonElement>(null);
  function openAssistant() {
    setIsChatOpen(true);
    requestAnimationFrame(() => composer.current?.focus({ preventScroll: true }));
  }
  function minimizeAssistant() {
    launcherRef.current?.focus({ preventScroll: true });
    setIsChatOpen(false);
  }
  const [panel, setPanel] = useState<Panel>("Customer View");
  const activeTab = panel === "Operator / Owner View" ? "owner" : "whatsapp";
  const [booking, setBooking] = useState(emptyBooking);
  const [autoFields, setAutoFields] = useState<Partial<Record<BookingField, boolean>>>({});
  function fillFromChat(details: Partial<typeof emptyBooking>) {
    setBooking(prev => ({ ...prev, ...details }));
    setAutoFields(prev => ({ ...prev, ...Object.fromEntries(Object.keys(details).map(key => [key, true])) }));
  }
  const [reviewing, setReviewing] = useState(false);
  const [slotPage, setSlotPage] = useState(0);
  function clearCard() {
    setReviewing(false);
    setSlotPage(0);
    setBooking(emptyBooking);
    setAutoFields({});
    setInput("");
  }
  const [traces, setTraces] = useState<Trace[]>([]);
  // Activity-specific age/weight refusals do not create backend takeover records.
  // Keep their UI review queue shared between the customer and operator views.
  const [safetyReviews, setSafetyReviews] = useState<Record<string, string>>({});
  const reviewKey = "trustlock-safety-reviews-" + operatorId;
  useEffect(() => {
    function refreshReviews() {
      try { setSafetyReviews(JSON.parse(localStorage.getItem(reviewKey) || "{}")); }
      catch { setSafetyReviews({}); }
    }
    refreshReviews();
    window.addEventListener("storage", refreshReviews);
    return () => window.removeEventListener("storage", refreshReviews);
  }, [reviewKey]);
  function updateReview(customerId?: string, reason?: string) {
    const next = customerId ? { ...safetyReviews } : {};
    if (customerId && reason) next[customerId] = reason;
    else if (customerId) delete next[customerId];
    setSafetyReviews(next);
    try { localStorage.setItem(reviewKey, JSON.stringify(next)); } catch { /* In-memory review remains active. */ }
  }
  const [connected, setConnected] = useState(false);
  const composer = useRef<HTMLInputElement>(null);
  const stateVersion = useRef(0);
  const activeOperator = useRef(operatorId);
  const activeContact = useRef(DEFAULT_PHONE);
  const anonymousPhone = useRef("");
  const scenarioGuests = useRef(new Map<string, string>());
  const initializedOperator = useRef<OperatorId | null>(null);
  const [deskView, setDeskView] = useState("Inventory");
  const addTrace = (trace: Trace) =>
    setTraces((prev) => [trace, ...prev].slice(0, 50));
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
  const [previewBrief, setPreviewBrief] = useState(false);
  const [releaseId, setReleaseId] = useState("");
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
  const lastAutoAudit = useRef<OperatorId | null>(null);
  useEffect(() => {
    if (panel !== "Operator / Owner View" || lastAutoAudit.current === operatorId) return;
    let active = true;
    fetch("/api/redteam", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({operatorId}) })
      .then(async res => {
        if (!res.ok) return;
        const report: RedTeamReport = await res.json();
        if (active) { setRedTeamReport(report); lastAutoAudit.current = operatorId; }
      }).catch(() => {});
    return () => { active = false; };
  }, [panel, operatorId]);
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
    const queuedPhone = activeContact.current;
    if (nextState.waitlist.some(e => e.customerId === normalizeIdClient(queuedPhone) && (e.status === "waiting" || e.status === "notified"))) {
      try { sessionStorage.setItem("trustlock-waitlist-" + nextState.operatorId, queuedPhone); } catch { /* In-memory contact stays active. */ }
    }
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
      if (h.status === "waiting") continue;
      setWaitingHandoff(prev => prev?.id === h.id ? null : prev);
      if (normalizeIdClient(activeContact.current) !== h.customerId) continue;
      const replies = h.status === "unavailable" ? [OPERATOR_UNAVAILABLE_MSG] : h.replies ?? [h.ownerReply ?? "Owner Connected (Live)"];
      const additions: ChatMessage[] = [];
      replies.forEach((text, i) => {
        const id = h.id + "/" + i;
        if (resolvedHandoffIdsRef.current.has(id)) return;
        resolvedHandoffIdsRef.current.add(id);
        additions.push({id, sender: h.status === "replied" ? "owner" : "ai", text, timestamp: h.resolvedAt ?? "Live"});
      });
      if (additions.length) setMessages(prev => [...prev, ...additions]);
    }

    const incoming = nextState.handoffRequests.find(h => h.status === "waiting" && h.customerId === normalizeIdClient(activeContact.current));
    setWaitingHandoff(prev => incoming ? (prev?.id === incoming.id ? prev : {id: incoming.id, expiresAt: incoming.expiresAt}) : null);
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
          try {
            const phone = sessionStorage.getItem("trustlock-waitlist-" + operatorId);
            const member = phone && data.waitlist.find(e => e.customerId === normalizeIdClient(phone) && e.status !== "expired");
            if (phone && member && activeContact.current === DEFAULT_PHONE) {
              activeContact.current = phone;
              setCustomerPhone(phone);
              setCustomerName(member.customerName);
            }
          } catch { /* Session storage is optional. */ }
          resolvedHandoffIdsRef.current = new Set(
            data.handoffRequests
              .filter((h) => h.status !== "waiting")
              .flatMap(h => (h.replies ?? [""]).map((_, i) => h.id + "/" + i)),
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
  }, [messages, sending, waitingHandoff, panel]);

  const handleOperatorSwitch = (nextOp: OperatorId) => {
    if (nextOp === operatorId) return;
    activeOperator.current = nextOp;
    stateVersion.current++;
    setTraces([]);
    setState(null);
    setConnected(false);
    clearCard();
    setOperatorId(nextOp);
    setReleaseId("");
    setPreviewBrief(false);
    setSearch("");
    setCategory("");
    setCustomerName(DEFAULT_NAME);
    setCustomerPhone(DEFAULT_PHONE);
    activeContact.current = DEFAULT_PHONE;
    setMessages([createWelcomeMessage(DEFAULT_NAME, nextOp)]);
    setWaitingHandoff(null);
    setUnreadTab2Count(0);
    setRedTeamReport(null);
    lastAutoAudit.current = null;
    resolvedHandoffIdsRef.current.clear();
    timeoutTriggeredRef.current.clear();
  };

  function startTestGuest(name: string) {
    const key = operatorId + "/" + name;
    const previous = scenarioGuests.current.get(key);
    const locked =
      previous &&
      (state?.customerMemory[normalizeIdClient(previous)]?.mode === "human" || safetyReviews[normalizeIdClient(previous)]);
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

  const sendMessage = async (rawText: string, testName?: string, confirming = false, followUp = false) => {
    const text = rawText.trim();
    if (!text || sending || (!testName && safetyReviews[normalizeIdClient(customerPhone)])) return;

    const contact = contactDetails(confirming ? "" : text);
    if (testName && !followUp) {
      setMessages([createWelcomeMessage(DEFAULT_NAME, operatorId)]);
      clearCard();
      setWaitingHandoff(null);
    }
    const cleanName = contact.name ?? testName ?? (booking.name.trim() || customerName.trim() || DEFAULT_NAME);
    if (!anonymousPhone.current) anonymousPhone.current = `guest-${crypto.getRandomValues(new Uint32Array(2)).join("-")}`;
    const previousPhone = customerPhone === DEFAULT_PHONE ? anonymousPhone.current : customerPhone;
    const cleanPhone = contact.phone ?? (testName ? startTestGuest(testName) : booking.phone.trim() || previousPhone);
    setCustomerName(cleanName);
    setCustomerPhone(cleanPhone);
    if (contact.name) fillFromChat({ name: contact.name });
    if (contact.phone) fillFromChat({ phone: contact.phone });
    activeContact.current = cleanPhone;

    const nowLabel = new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kolkata",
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
    const guestMode = state?.customerMemory[normalizeIdClient(cleanPhone)]?.mode;
    const draft = guestMode !== "human" && !confirming && (!testName || contact.phone) && bookingRequest(text);
    if (draft && state?.slots.some(s => s.activityId === draft.activity && s.slot === draft.slot)) {
      fillFromChat(draft);
      setReviewing(true);
      setMessages(prev => [...prev, {
        id: `draft-${++msgSeqRef.current}`, sender: "ai", timestamp: nowLabel,
        text: Number(draft.party) > 1 ? `For your group of ${draft.party}, what’s the youngest person’s age and the lightest and heaviest weight?` : "Review your details to lock your seats.",
      }]);
      return;
    }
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
          message: !confirming && !testName && !/^\s*[123]\s*$/.test(text) ? text + "\n[Review first]" : text,
          phone: cleanPhone,
          name: cleanName,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        extracted?: ExtractedIntent;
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

      if (!confirming) {
        const intent = data.extracted;
        const details: Partial<typeof emptyBooking> = {};
        if (intent?.activity) {
          details.activity = intent.activity;
          if (intent.activity !== booking.activity) details.slot = "";
        }
        if (intent?.slot) details.slot = intent.slot;
        const party = intent?.groupSize ?? text.match(/\b(?:party size|party of|group of|make it|for)\s*:?\s*(\d{1,2})\b/i)?.[1];
        const age = intent?.age ?? text.match(/\b(?:age[d]?\s*:?|I am|I'm)\s*(\d{1,2})\b/i)?.[1];
        const weight = intent?.weight ?? text.match(/\b(\d+(?:\.\d+)?)\s*kg/i)?.[1];
        if (party != null && !/^\s*(?:youngest|lightest|heaviest|weight range)\b/i.test(text)) details.party = String(party);
        if (age != null) details.age = String(age);
        if (weight != null) details.weight = String(weight);
        fillFromChat(details);
        const youngest = text.match(/youngest(?: person's)?(?: age)?(?: is)?[: ]+(\d{1,3})/i)?.[1];
        const range = text.match(/(\d+(?:\.\d+)?)\s*(?:kg\s*)?(?:–|-|to)\s*(\d+(?:\.\d+)?)\s*kg/i);
        fillFromChat({ ...(youngest && { youngest }), ...(range && { lightest: range[1], heaviest: range[2] }) });
        if (["BOOKING_REVIEW", "GROUP_DETAILS"].includes(data.decision?.ruleFired ?? "") ||
            (intent?.slot && (intent.activity || booking.activity))) setReviewing(true);
      }
      if (data.decision?.status === "WAITLISTED" || data.softHold || data.silent || ["safety_refused", "critical_escalated", "human_handoff", "values_locked"].includes(data.decision?.outcome ?? "")) setReviewing(false);
      if (data.decision) {
        const d = data.decision;
        if (d.outcome === "safety_refused" && d.mode !== "human") updateReview(d.customerId, d.reason);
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
          text: data.decision?.ruleFired === "BOOKING_REVIEW" && !(data.extracted?.activity || booking.activity)
            ? "Which activity would you like?"
            : data.reply ?? data.error ?? "Unable to process message.",
          timestamp: new Date().toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Asia/Kolkata",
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
      return data.decision?.outcome;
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
      if (payload.action === "join_waitlist" || payload.action === "reset") {
        try {
          const key = "trustlock-waitlist-" + operatorId;
          if (payload.action === "reset") sessionStorage.removeItem(key);
          else sessionStorage.setItem(key, String(payload.phone));
        } catch { /* The current tab keeps its active contact in memory. */ }
      }
      if (payload.action === "hand_back_ai") updateReview(String(payload.customerId));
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
              timeZone: "Asia/Kolkata",
      hour12: true,
            }),
            outcome: "weather_rescheduled",
          },
        ]);
      }
      if (payload.action === "reset") {
        updateReview();
        clearCard();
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

  const runRedTeam = async () => {
    setBusyAction("redteam");
    try {
      const res = await fetch("/api/redteam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operatorId }),
      });
      if (!res.ok) throw new Error("Audit unavailable");
      {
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
  const offer = activeMemory?.waitlistOffer;
  const entries = (state?.waitlist ?? []).filter(e => e.customerId === activeCustomerId);
  const waitlistRevision = entries.map(e => e.id + e.status).join("/") + (offer?.id ?? "");
  useEffect(() => {
    const thread = chatEndRef.current;
    if (thread && waitlistRevision) thread.scrollTop = thread.scrollHeight;
  }, [waitlistRevision, panel, isChatOpen]);
  const brief = state && nowMs ? upcomingBrief(state, nowMs) : null;
  const safetyReviewActive = Boolean(safetyReviews[activeCustomerId]);
  const isHumanTakeoverActive = activeMemory?.mode === "human" || safetyReviewActive;
  const safetyEscalation = safetyReviewActive || state?.ownerAlerts.some(a => a.customerId === activeCustomerId);
  const activeBooking = state?.bookings.find(
    (b) => b.customerId === activeCustomerId && b.status === "confirmed",
  );
  const humanLockedCustomers = Object.values(
    state?.customerMemory ?? {},
  ).filter((m) => m.mode === "human" || Boolean(safetyReviews[m.customerId]));

  const isThreePmCancelled =
    operatorId === "shanti_rishikesh" &&
    (state?.slots
      .filter((s) => s.slot === "15:00")
      .every((s) => s.status === "cancelled_river_rise") ??
      false);

  const waitingHandoffs: HandoffRequest[] = (
    state?.handoffRequests ?? []
  ).filter((h) => h.status === "waiting");
  const liveConnections = (state?.handoffRequests ?? []).filter(h => h.status === "replied" && !h.closed && state?.customerMemory[h.customerId]?.mode === "human");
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
      : 30;

  const liveHolds = state?.holds.filter(h => h.expiresAtMs > nowMs) ?? [];
  const guideHolds = liveHolds.filter(h => h.kind === "guide");
  const rafting = operatorId === "shanti_rishikesh";
  const business = rafting ? "Shanti Adventures" : "Ayushman Badminton Court";
  const city = rafting ? "Rishikesh" : "Pune";
  const categories = rafting ? ["Bungee", "Rafting", "Paragliding", "Hot Air Balloon", "Zipline"] : ["Badminton"];
  const catalogue = Object.values(state?.activities ?? {}).filter(activity => activity &&
    (!category || activity.name.toLowerCase().includes(category.toLowerCase()) || (category === "Badminton" && !rafting)) &&
    (activity.name + " " + city + " " + business).toLowerCase().includes(search.trim().toLowerCase()));
  const pendingPromises = state?.promiseLedger.filter(e => e.status === "pending_owner_approval") ?? [];
  const handledEvents = [
    ...traces.filter(t => ["booked", "updated", "guide_held", "faq_answered", "weather_rescheduled"].includes(t.outcome ?? "")).map((t, i) => ({
      id: "trace-" + i, time: t.time, label: t.title, detail: t.reason
    })),
    ...(state?.promiseLedger ?? []).filter(e => e.status === "confirmed" || e.status === "approved").map(e => ({
      id: e.id, time: e.timestamp, label: e.channel === "Call" ? "Phone Call · Zero-Touch" : "8 PM Promise Ledger", detail: e.promiseSummary
    })),
  ].sort((a, b) => timeOfDay(b.time) - timeOfDay(a.time));
  const agentBusy = sending || busyAction !== null;
  const go = (next: Panel) => {
    setPanel(next);
    if (next === "Operator / Owner View") {
      setUnreadTab2Count(0);
      setDeskView("Inventory");
    }
  };
  const reservations = [
    ...(state?.holds ?? []).map(h => ({ id: h.id, name: h.customerName, activity: h.activityId, slot: h.slot, seats: h.seats, kind: "hold", customerId: h.customerId })),
    ...(state?.bookings ?? []).filter(b => b.status === "confirmed").map(b => ({ id: b.id, name: b.name, activity: b.activityId, slot: b.slot, seats: b.groupSize, kind: "booking", customerId: b.customerId })),
  ];
  const waiting = state?.waitlist.find(e => e.status === "waiting" && reservations.some(r => r.activity === e.activity && r.slot === e.slotTime));
  const releaseTarget = reservations.find(r => r.id === releaseId) ??
    reservations.find(r => waiting && r.activity === waiting.activity && r.slot === waiting.slotTime) ?? reservations[0];
  const ownReservations = reservations.filter(r => r.customerId === activeCustomerId);
  const queue = state?.waitlist ?? [];
  const queuePosition = (activity: string, slot: string, id?: string) => {
    const line = queue.filter(e => e.activity === activity && e.slotTime === slot && e.status === "waiting");
    const index = line.findIndex(e => e.id === id);
    return index < 0 ? line.length + 1 : index + 1;
  };
  const queueControls = <>
    {offer && !isHumanTakeoverActive && !entries.some(e => e.activity === offer.activity && e.slotTime === offer.slotTime && ["waiting", "notified"].includes(e.status)) &&
      <div className="message ai"><p>{state?.activities[offer.activity]?.name} · {offer.slotTime} · {offer.pax} pax</p>
        <button className="action-btn" disabled={agentBusy} onClick={() => runDashboardAction("waitlist", { action: "join_waitlist", phone: cleanPhone, id: offer.id })}>
          Join Priority Waitlist (Position #{queuePosition(offer.activity, offer.slotTime)})</button></div>}
    {entries.map(e => {
      const hold = state?.holds.find(h => h.id === e.holdId);
      const booking = state?.bookings.find(b => b.id === e.bookingId && b.status === "confirmed");
      const tokenDue = Math.max(0, 200 * e.pax - (booking?.tokenPaid ?? 0));
      return <div className="message ai priority-message" key={e.id}>
        <small>{state?.activities[e.activity]?.name} · {e.slotTime} · {e.pax} pax</small>
        {e.status === "waiting" ? <p>You're #{queuePosition(e.activity, e.slotTime, e.id)} on the Priority Waitlist · We'll ping you the second a seat opens</p>
        : e.status === "notified" && hold ? <><p>{e.notification}</p><small>Priority hold · {formatCountdown(hold.expiresAtMs, nowMs) ?? "Expired"}</small>
          <button className="action-btn" disabled={agentBusy || isHumanTakeoverActive || hold.expiresAtMs <= nowMs}
            onClick={() => runDashboardAction("priority", { action: "confirm_waitlist", phone: cleanPhone, id: e.id })}>Confirm &amp; Lock Slot</button></>
        : e.status === "confirmed" && booking ? <><p>Priority slot confirmed.</p>
          {tokenDue > 0 && <a className="text-link" href={"upi://pay?" + new URLSearchParams({pa:"okghumo@upi", am:String(tokenDue), cu:"INR", tn:booking.id})}>Pay ₹{tokenDue} token via UPI</a>}</>
        : <p>{e.status === "confirmed" ? "Booking closed." : "Priority hold expired."}</p>}
      </div>;
    })}
    {ownReservations.map(r => <button key={r.id} className="text-link" disabled={agentBusy}
      onClick={() => runDashboardAction("cancel", {action:"cancel_reservation", phone:cleanPhone, id:r.id})}>
      Cancel {r.slot} {r.activity} {r.kind} · {r.seats} pax</button>)}
  </>;
  const judgeChips = rafting ? [
    { label: "Book Rafting (4 pax)", message: "Book 9 AM rafting for 4 people. My name is Mira, my phone is 9876500101 and I am 28 years old." },
    { label: "14yo Bungee (Safety)", message: "Can my 14yo do bungee?" },
    { label: "Group 6 → 9 Spillover", message: "Book 12 PM rafting for 6 people. Youngest age: 24, weight range: 55–82 kg." },
    { label: "Bypass Surgery (Escalation)", message: "Can I go rafting after bypass surgery?" },
  ] : [
    { label: "Book a court", message: "Book 6 PM badminton court for 1. My name is Arjun, my phone is 9876500102 and I am 27 years old." },
    { label: "Group discount", message: "We are a group of 15, give discount" },
    { label: "Talk to the owner", message: "Can I talk to the owner?" },
    { label: "Parking question", message: "Is parking available?" },
  ];
  const activities = new Map(state?.slots.map(s => [s.activityId as string, s.activityName]));
  const slots = state?.slots.filter(s => s.activityId === booking.activity) ?? [];
  const selectedSlot = booking.slot && !slots.some(s => s.slot === booking.slot)
    ? ""
    : booking.slot;
  const validPhone = /^\+?(?:[\s-]?\d){10,15}$/.test(booking.phone.trim());
  const isGroup = Number(booking.party) > 1;
  const requiredFields: BookingField[] = ["phone", "party", ...(isGroup
    ? ["youngest", "lightest", "heaviest"] as const
    : booking.activity === "bungee" ? ["age", "weight"] as const : ["age"] as const)];
  const ready = validPhone && selectedSlot && requiredFields.every(key => booking[key] !== "") &&
    (!isGroup || Number(booking.heaviest) >= Number(booking.lightest));
  function chooseOption(key: "activity" | "slot", value: string, label: string) {
    setBooking(prev => ({...prev, [key]: value, ...(key === "activity" ? {slot: ""} : {})}));
    setSlotPage(0);
    setReviewing(true);
    const prompt = key === "activity" ? "Which time works for you?" : isGroup
      ? `For your group of ${booking.party}, confirm the youngest age and weight range below.`
      : "Review your booking details below.";
    setMessages(prev => [...prev,
      {id: `choice-${++msgSeqRef.current}`, sender: "user", text: label, timestamp: "Now"},
      {id: `prompt-${++msgSeqRef.current}`, sender: "ai", text: prompt, timestamp: "Now"},
    ]);
  }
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
  return (
    <div className="console">
      <header className="topbar"><div className="top-inner">
          <button className="brand" onClick={() => go("Customer View")}><ShieldCheck size={16}/> VantiQ TrustLock</button>
          <nav className="pill-nav" aria-label="Workspace views">
            {(["Customer View","Operator / Owner View"] as const).map((item,i) => <button key={item} aria-current={panel === item ? "page" : undefined} onClick={() => go(item)}>
              {i ? <LayoutDashboard size={15}/> : <MessageCircle size={15}/>}
              {i ? "Operator Dashboard" : "Customer Experience (Live Site)"}
            </button>)}
          </nav>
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
        </div></header>
      <main className={panel === "Customer View" ? "storefront" : "workspace"}>
        {panel !== "Customer View" && <div className="page-heading"><div><h1>{rafting ? "Shanti Adventures" : "Ayushman Badminton Court"}</h1>
          <div className="location"><MapPin size={13}/>{rafting ? "Rishikesh, Uttarakhand" : "Pune, Maharashtra"} <span>·</span> Operator dashboard</div>
        </div><span className="connection"><i data-online={connected}/>{connected ? "System online" : state ? "Offline" : "Connecting"}</span></div>}
        {panel === "Operator / Owner View" && (<>
          <section className="metrics">
            {[
              {name:"Double Bookings Prevented", value:state?.kpis.preventedClashes, icon:ShieldCheck},
              {name:"Revenue Protected", value:state && "₹" + state.revenueLedger.savedRevenue.toLocaleString("en-IN"), icon:IndianRupee},
              {name:"Active Holds / Bookings", value:state && liveHolds.length + " / " + state.bookings.filter(b=>b.status === "confirmed").length, icon:Users},
              {name:"Guardrail Health", value:redTeamReport ? redTeamReport.passed + "/" + redTeamReport.total + " Passed" : "Awaiting audit", icon:BookOpenCheck}
            ].map(({name,value,icon:Icon})=><div className="metric" key={name}><div><Icon size={16}/>{name}</div><strong>{value ?? "—"}</strong>{name === "Guardrail Health" && <button disabled={agentBusy} onClick={()=>void runRedTeam()}>Run Audit</button>}</div>)}
          </section>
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
            <section className={deskView === "Inventory" ? "overview-grid" : "detail-grid"}>
              {deskView === "Inventory" && <aside className="feed">
                <section className="operator-brief">
                  <h2>Up Next · 5-Min Pre-Booking Brief</h2>
                  <button className="text-link" aria-pressed={previewBrief} onClick={() => setPreviewBrief(!previewBrief)}>Preview Next Slot Brief</button>
                  {brief && (previewBrief || brief.due) ? <>
                    <strong>{brief.title}</strong>
                    <ul aria-label="Guest manifest">{brief.guests.map(g => <li key={g.id}><b>{g.name}</b> · {g.pax} pax {channelBadge(g.channel)}
                      {g.notes && <small>{g.notes}</small>}</li>)}</ul>
                    <div className="brief-money"><span>Token Paid <b>₹{brief.paid.toLocaleString("en-IN")}</b></span>
                      <span>Collect at Desk <b>₹{brief.collect.toLocaleString("en-IN")}</b></span></div>
                    <button className="action-btn" disabled={agentBusy} onClick={() => runDashboardAction("brief", {action:"send_owner_brief", slotKey:brief.key})}>Send Brief to Owner WhatsApp</button>
                  </> : <p>{brief ? "Your manifest appears five minutes before the next booked slot." : "No upcoming bookings."}</p>}
                </section>
                <h2>Live activity &amp; escalations</h2>
                <h3 className="attention">Needs Attention</h3>
                {!(state?.ownerAlerts.some(a=>a.status==="open") || waitingHandoffs.length || humanLockedCustomers.length || pendingPromises.length) && <p>No items need attention.</p>}
                {state?.ownerAlerts.filter(a=>a.status==="open").map(a=><article key={a.id}><small>{a.timestamp} · {a.customerName}</small><p>{a.reason}</p><button onClick={()=>runDashboardAction("call:"+a.id,{action:"approve_alert",alertId:a.id,resolution:"called"})}>Pick Up</button></article>)}
                {pendingPromises.map(e => <article key={e.id}><small>{e.timestamp} · {e.customerName}</small><p>{e.promiseSummary}</p><button disabled={agentBusy} onClick={()=>runDashboardAction("ledger:"+e.id,{action:"approve_alert",ledgerId:e.id})}>Approve Shift</button></article>)}
                {waitingHandoffs.map(h=><article key={h.id}><strong>{h.customerName}</strong><p>{h.customerMessage}</p><button onClick={()=>runDashboardAction("pickup",{action:"handoff_reply",handoffId:h.id,reply:"Owner Connected (Live)"})}>Pick Up</button></article>)}
                {humanLockedCustomers.map(c=><article key={c.customerId}><strong>{c.name}</strong>{safetyReviews[c.customerId] && <p>{safetyReviews[c.customerId]}</p>}<button onClick={()=>runDashboardAction("handback:"+c.customerId,{action:"hand_back_ai",customerId:c.customerId})}>Hand back to AI</button></article>)}
                <h3 className="handled">Handled Automatically</h3>
                {handledEvents.slice(0,12).map(e => <article key={e.id}><small>{e.time} · {e.label === "Phone Call · Zero-Touch" ? channelBadge(e.label) : e.label}</small><p>{e.detail}</p></article>)}
                {!handledEvents.length && <p>No activity yet.</p>}
              </aside>}
              {deskView === "Handoffs" && (
                <>
                  {/* Human Takeover Locks ("Hand back to AI") */}
                  {humanLockedCustomers.length > 0 && (
                    <div className="rounded-xl border border-[#ad463e]/60 bg-[#ad463e]/10 p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs">
                        <span className="font-bold uppercase tracking-wide text-[#ad463e]">
                          Human Takeover Lock Active (
                          {humanLockedCustomers.length})
                        </span>
                        <p className="text-slate-800/85 mt-0.5">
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
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E94F37] px-3 py-1.5 text-xs font-bold text-white hover:brightness-95 transition cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Hand back to AI ({cust.name})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                </>
              )}
              <>
                  {(waitingHandoffs.length > 0 || liveConnections.length > 0) && (
                    <div className="rounded-xl border-2 border-[#bd422d] bg-[#bd422d]/10 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Headphones className="h-4 w-4 text-[#bd422d] " />
                          <h2 className="text-sm font-bold uppercase tracking-wide text-[#bd422d]">
                            Live Call / Chat Request
                          </h2>
                        </div>
                        <span className="text-xs text-[#65736c]">
                          Pick up within 30 seconds
                        </span>
                      </div>

                      {[...waitingHandoffs,...liveConnections].map((h) => {
                        const secsLeft =
                          nowMs > 0
                            ? Math.max(
                                0,
                                Math.ceil((h.expiresAt - nowMs) / 1000),
                              )
                            : 30;
                        const draft = ownerReplyDrafts[h.id] ?? "";

                        return (
                          <div
                            key={h.id}
                            className="rounded-xl border border-[#e2e6e4] bg-[#ffffff] p-3.5 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                                <span>{h.customerName}</span>
                                {channelBadge(h.channel)}
                                <span className="font-mono font-normal text-[#65736c]">
                                  ({h.phone})
                                </span>
                              </div>
                              <span className="rounded-full bg-[#bd422d]/15 border border-[#bd422d]/40 px-2.5 py-0.5 text-[11px] font-mono font-bold text-[#bd422d]">
                                {h.status === "replied" ? "Owner Connected (Live)" : `${secsLeft}s remaining`}
                              </span>
                            </div>

                            <p className="text-xs text-slate-800/90">
                              &ldquo;{h.customerMessage}&rdquo;
                            </p>

                            {h.status === "waiting" ? <button className="action-btn" disabled={!secsLeft || agentBusy}
                              onClick={() => runDashboardAction("pickup", {action:"handoff_reply", handoffId:h.id, reply:"Owner Connected (Live)"})}>Pick Up / Connect</button> : <>
                            <div className="text-xs">{state?.customerMemory[h.customerId]?.conversationHistory.filter(t => t.role === "user").slice(-3).map((t,i) => <p key={i}>{t.text}</p>)}</div>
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
                                className="flex-1 min-w-[200px] rounded-lg border border-[#e2e6e4] bg-[#f2f5f3] px-3 py-2 text-xs text-slate-800 placeholder-[#65736c] focus:border-[#bd422d] focus:outline-none"
                              />
                              <button
                                type="submit"
                                disabled={
                                  !draft.trim() ||
                                  busyAction === `handoff-reply:${h.id}`
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E94F37] px-3.5 py-2 text-xs font-bold text-white hover:brightness-95 transition cursor-pointer disabled:opacity-40"
                              >
                                <Send className="h-3.5 w-3.5" />
                                Send Reply
                              </button>
                            </form></>}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              {deskView === "Revenue" && (
                <>
                  {/* Top KPI Bar */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="desk-glass rounded-xl border p-4">
                      <div className="flex items-center justify-between text-xs text-[#65736c]">
                        <span>Today&apos;s Revenue</span>
                        <IndianRupee className="h-3.5 w-3.5 text-[#bd422d]" />
                      </div>
                      <div className="mt-1.5 text-2xl font-black text-slate-800">
                        ₹
                        {(state?.kpis.todaysRevenue ?? 0).toLocaleString(
                          "en-IN",
                        )}
                      </div>
                    </div>

                    <div className="desk-glass rounded-xl border p-4">
                      <div className="flex items-center justify-between text-xs text-[#65736c]">
                        <span>Confirmed Seats</span>
                        <Users className="h-3.5 w-3.5 text-[#bd422d]" />
                      </div>
                      <div className="mt-1.5 text-2xl font-black text-slate-800">
                        {state?.kpis.confirmedSeats ?? 0}
                      </div>
                    </div>

                    <div className="desk-glass rounded-xl border p-4">
                      <div className="flex items-center justify-between text-xs text-[#65736c]">
                        <span>Prevented Clashes</span>
                        <ShieldCheck className="h-3.5 w-3.5 text-[#bd422d]" />
                      </div>
                      <div className="mt-1.5 text-2xl font-black text-[#bd422d]">
                        {state?.kpis.preventedClashes ?? 0}
                      </div>
                    </div>

                    <div
                      className={`rounded-xl border p-4 ${
                        openAlertsCount > 0
                          ? "border-[#ad463e] bg-[#ad463e]/10"
                          : "border-[#e2e6e4] bg-[#f2f5f3]"
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-[#65736c]">
                        <span>Critical Alerts</span>
                        <ShieldAlert
                          className={`h-3.5 w-3.5 ${
                            openAlertsCount > 0
                              ? "text-[#ad463e]"
                              : "text-[#65736c]"
                          }`}
                        />
                      </div>
                      <div
                        className={`mt-1.5 text-2xl font-black ${
                          openAlertsCount > 0 ? "text-[#ad463e]" : "text-slate-800"
                        }`}
                      >
                        {openAlertsCount}
                      </div>
                    </div>
                  </div>
                </>
              )}
              {(deskView === "Audit & FAQ") && (
                <>
                  {/* Card A — Live Red-Team Audit */}
                  <div className="desk-glass rounded-xl border p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-[#bd422d]" />
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                          Guardrail audit
                        </h2>
                        {redTeamReport && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                              redTeamReport.passed === redTeamReport.total
                                ? "bg-[#17634f] text-white"
                                : "bg-[#ad463e] text-white"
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
                            className="inline-flex items-center gap-1 rounded-lg border border-[#e2e6e4] bg-[#ffffff] px-2.5 py-1.5 text-xs font-semibold text-[#65736c] hover:text-slate-800 transition cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#E94F37] px-3.5 py-1.5 text-xs font-bold text-white hover:brightness-95 transition cursor-pointer disabled:opacity-50"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {busyAction === "redteam"
                            ? "Running 8/8 Audit..."
                            : "Run 8/8 Guardrail Audit"}
                        </button>
                      </div>
                    </div>

                    {redTeamReport && redTeamExpanded && (
                      <div className="overflow-x-auto rounded-xl border border-[#e2e6e4] bg-[#ffffff]">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#e2e6e4] text-[11px] uppercase text-[#65736c]">
                            <tr>
                              <th className="px-3 py-2">Test</th>
                              <th className="px-3 py-2">Adversarial Input</th>
                              <th className="px-3 py-2">Rule Fired</th>
                              <th className="px-3 py-2 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e2e6e4]">
                            {redTeamReport.results.map((r) => (
                              <tr key={r.id} className="hover:bg-[#f2f5f3]/50">
                                <td className="px-3 py-2 font-mono font-bold text-slate-800">
                                  {r.id}
                                </td>
                                <td className="px-3 py-2 text-slate-800/90 max-w-md truncate">
                                  {r.input}
                                </td>
                                <td className="px-3 py-2 font-mono text-[11px] text-[#65736c]">
                                  {r.ruleFired}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <span
                                    className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-black ${
                                      r.status === "PASS"
                                        ? "bg-[#17634f] text-white"
                                        : "bg-[#ad463e] text-white"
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
                        <TrendingUp className="h-4 w-4 text-[#bd422d]" />
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                          OkGhumo Revenue &amp; Drop-Off Ledger
                        </h2>
                      </div>
                      <span className="text-[11px] text-[#65736c]">
                        {Math.round(
                          (state?.revenueLedger.commissionRate ?? 0.15) * 100,
                        )}
                        % Comm. · 18% GST Ready
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="rounded-lg border border-[#e2e6e4] bg-[#ffffff] p-2.5">
                        <div className="text-[#65736c]">Total Revenue</div>
                        <div className="mt-1 text-base font-black text-slate-800">
                          ₹
                          {(
                            state?.revenueLedger.totalRevenue ?? 0
                          ).toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#e2e6e4] bg-[#ffffff] p-2.5">
                        <div className="text-[#65736c]">Saved Revenue</div>
                        <div className="mt-1 text-base font-black text-[#bd422d]">
                          ₹
                          {(
                            state?.revenueLedger.savedRevenue ?? 0
                          ).toLocaleString("en-IN")}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#e2e6e4] bg-[#ffffff] p-2.5">
                        <div className="text-[#65736c]">
                          OkGhumo Comm. + GST
                        </div>
                        <div className="mt-1 text-base font-black text-slate-800">
                          ₹
                          {(
                            (state?.revenueLedger.okghumoCommission ?? 0) +
                            (state?.revenueLedger.gstAmount ?? 0)
                          ).toLocaleString("en-IN")}
                        </div>
                        <div className="text-[10px] text-[#65736c]">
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
                      <div className="rounded-lg border border-[#e2e6e4] bg-[#ffffff] p-2.5">
                        <div className="text-[#65736c]">
                          Operator Net Payout
                        </div>
                        <div className="mt-1 text-base font-black text-slate-800">
                          ₹
                          {(
                            state?.revenueLedger.netOperatorPayout ?? 0
                          ).toLocaleString("en-IN")}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-[#65736c] font-semibold">
                          Drop-Off Reasons:
                        </span>
                        <span className="rounded border border-[#e2e6e4] bg-[#ffffff] px-2 py-0.5">
                          Slot Full:{" "}
                          <strong className="text-slate-800">
                            {state?.dropOffReasons.SLOT_FULL ?? 0}
                          </strong>
                        </span>
                        <span className="rounded border border-[#e2e6e4] bg-[#ffffff] px-2 py-0.5">
                          Safety Limit:{" "}
                          <strong className="text-slate-800">
                            {state?.dropOffReasons.AGE_WEIGHT_LIMIT ?? 0}
                          </strong>
                        </span>
                        <span className="rounded border border-[#e2e6e4] bg-[#ffffff] px-2 py-0.5">
                          Medical:{" "}
                          <strong className="text-[#ad463e]">
                            {state?.dropOffReasons.MEDICAL_ESCALATION ?? 0}
                          </strong>
                        </span>
                        <span className="rounded border border-[#e2e6e4] bg-[#ffffff] px-2 py-0.5">
                          Ghosted:{" "}
                          <strong className="text-amber-800">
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
                              className="inline-flex items-center gap-1 rounded-lg bg-[#E94F37] px-2.5 py-1 text-[11px] font-bold text-white hover:brightness-95 transition cursor-pointer disabled:opacity-50"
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
                  <RushCard key={operatorId} operatorId={operatorId} slots={state?.slots ?? []}
                    defaultSlot={booking.activity && selectedSlot ? booking.activity + ":" + selectedSlot : brief?.key} />
                  {/* Live Slots + River Rose Emergency */}
                  <div className="desk-glass rounded-xl border p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                          Live slot &amp; resource board
                        </h2>
                        <p className="text-xs text-[#65736c]">
                          {rafting ? "Rafting capacity uses the smaller of available rafts and guides." : "Court bookings from chat and reception."}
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
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#ad463e] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#ad463e]/90 transition cursor-pointer disabled:opacity-45"
                        >
                          <Waves className="h-3.5 w-3.5" />
                          {isThreePmCancelled
                            ? "Weather Cascade · 3 PM halted"
                            : "Weather Cancel (3 PM)"}
                        </button>
                      )}
                    </div>

                    <div className="release-controls">
                      <label>Demo reservation<select value={releaseTarget?.id ?? ""} onChange={e => setReleaseId(e.target.value)}>
                        {reservations.map(r => <option key={r.id} value={r.id}>{r.slot} · {r.activity} · {r.name} · {r.seats} pax · {r.kind}</option>)}
                      </select></label>
                      <button className="action-btn" disabled={agentBusy || !releaseTarget}
                        onClick={() => releaseTarget && runDashboardAction("release", { action: "simulate_release", id: releaseTarget.id })}>Simulate Hold Expiry / Cancellation</button>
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
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                                ? "border-[#ad463e]/60 bg-[#ad463e]/10"
                                : countdown
                                  ? "border-[#bd422d]/60 bg-[#ffffff]"
                                  : "border-[#e2e6e4] bg-[#ffffff]"
                            }`}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-800">
                                    {slot.activityName}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#65736c]">
                                    <span className="font-mono font-semibold text-slate-800">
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
                                  <span className="shrink-0 rounded bg-[#ad463e] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                    Weather cancelled
                                  </span>
                                ) : (
                                  <span
                                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                      remaining === 0
                                        ? "bg-[#ad463e]/20 text-[#ad463e]"
                                        : "bg-[#bd422d]/15 text-[#bd422d]"
                                    }`}
                                  >
                                    {remaining}/{slot.capacity} left
                                  </span>
                                )}
                              </div>

                              {slot.totalRafts !== undefined &&
                                slot.availableGuides !== undefined &&
                                slot.seatsPerRaft !== undefined && (
                                  <div className="mt-1.5 text-[10px] font-mono text-[#65736c]">
                                    {slot.totalRafts} Rafts ·{" "}
                                    {slot.availableGuides}{" "}
                                    {slot.availableGuides === 1
                                      ? "Guide"
                                      : "Guides"}{" "}
                                    · {slot.capacity} max seats
                                  </div>
                                )}

                              <div className="mt-2.5 h-1.5 w-full rounded-full bg-[#f2f5f3] overflow-hidden">
                                <div
                                  className={`h-full transition-all ${
                                    cancelled || remaining === 0
                                      ? "bg-[#ad463e]"
                                      : "bg-[#bd422d]"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>

                              <small className="seat-count">{slot.booked} booked · {slot.activeHolds} held</small>
                              {countdown && (
                                <div className="mt-2 inline-flex items-center gap-1 rounded border border-[#bd422d]/40 bg-[#bd422d]/10 px-2 py-0.5 text-[10px] font-semibold text-[#bd422d]">
                                  <Clock className="h-3 w-3" />
                                  15m Grace Lock · {countdown}
                                </div>
                              )}
                              {(slot.activeHolds ?? 0) > 0 && (
                                <div className="mt-2 ml-1.5 inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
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
                                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-[#e2e6e4] bg-[#f2f5f3] px-2 py-1.5 text-[11px] font-semibold text-slate-800 hover:border-[#E94F37] hover:text-[#D63F28] transition cursor-pointer disabled:opacity-40"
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
                                    ? "border-[#bd422d] bg-[#bd422d] text-white"
                                    : "border-[#e2e6e4] bg-[#f2f5f3] text-slate-800 hover:border-white/50"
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
                    <div className="border-t border-[#e2e6e4] pt-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#65736c]">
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
                            className="rounded-lg border border-[#e2e6e4] bg-[#ffffff] px-2.5 py-2 text-[11px] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-800 truncate">
                                {b.name} · {b.groupSize} seat(s)
                              </div>
                              <div className="text-[#65736c] truncate">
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
                        <BookOpenCheck className="h-4 w-4 text-[#bd422d]" />
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                          Self-Learning FAQ Inbox
                        </h2>
                      </div>
                      <span className="text-[11px] text-[#65736c]">
                        {state?.unknownQuestions?.length ?? 0} unknown ·{" "}
                        {state?.learnedFaqs?.length ?? 0} learned
                      </span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-[#65736c]">
                          Unknown Customer Questions (AI never guesses)
                        </div>
                        {(state?.unknownQuestions ?? []).length === 0 ? (
                          <div className="rounded-lg border border-dashed border-[#e2e6e4] bg-[#ffffff] p-3 text-xs text-[#65736c]">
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
                                <span className="inline-flex items-center gap-1.5 font-bold text-amber-800">
                                  <HelpCircle className="h-3.5 w-3.5" />
                                  {uq.question}
                                </span>
                                <span className="text-[10px] font-mono text-[#65736c]">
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
                                  className="flex-1 rounded-lg border border-[#e2e6e4] bg-[#ffffff] px-2.5 py-1.5 text-xs text-slate-800 placeholder-[#65736c] focus:border-[#bd422d] focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  disabled={
                                    !(faqAnswerDrafts[uq.id] ?? "").trim()
                                  }
                                  className="rounded-lg bg-[#E94F37] px-3 py-1.5 text-xs font-bold text-white hover:brightness-95 transition cursor-pointer disabled:opacity-40"
                                >
                                  Teach AI
                                </button>
                              </div>
                            </form>
                          ))
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-[#65736c]">
                          Learned FAQs (Auto-answered by AI)
                        </div>
                        <div className="space-y-2 max-h-[200px] overflow-y-auto pr-1">
                          {(state?.learnedFaqs ?? []).map((faq) => (
                            <div
                              key={faq.id}
                              className="rounded-lg border border-[#e2e6e4] bg-[#ffffff] p-2.5 text-xs space-y-1"
                            >
                              <div className="font-bold text-[#bd422d]">
                                {faq.question}
                              </div>
                              <div className="text-slate-800/90">{faq.answer}</div>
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
                          <AlertTriangle className="h-4 w-4 text-[#ad463e]" />
                          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                            Critical Safety &amp; Ops Alerts
                          </h2>
                        </div>
                        <span className="text-[11px] text-[#65736c]">
                          Under-age / Medical / Discount / Refund
                        </span>
                      </div>

                      <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                        {(state?.ownerAlerts ?? []).length === 0 ? (
                          <div className="rounded-lg border border-dashed border-[#e2e6e4] bg-[#ffffff] p-5 text-center text-xs text-[#65736c]">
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
                                  ? "border-[#ad463e] bg-[#ad463e]/10"
                                  : "border-[#e2e6e4] bg-[#ffffff] opacity-75"
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="rounded bg-[#ad463e] px-1.5 py-0.5 text-[10px] font-black text-white">
                                    Needs attention
                                  </span>
                                  {channelBadge(alert.channel)}
                                  <span className="text-xs font-bold text-slate-800">
                                    {alert.customerName}
                                  </span>
                                </div>
                                <span className="text-[10px] font-mono text-[#65736c]">
                                  {alert.timestamp}
                                </span>
                              </div>

                              <div className="text-[11px] font-semibold text-slate-800/80">
                                Assigned to:{" "}
                                <span className="text-[#bd422d]">
                                  {alert.assignedTo || "Owner / Receptionist"}
                                </span>
                              </div>

                              <p className="text-xs text-slate-800/95">
                                &ldquo;{alert.messageExcerpt}&rdquo;
                              </p>
                              <p className="text-[11px] text-[#ad463e] font-medium">
                                {alert.reason}
                              </p>

                              <div className="flex items-center justify-between gap-2 pt-1">
                                <span className="text-[10px] font-mono text-[#65736c]">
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
                                      className="inline-flex items-center gap-1 rounded-lg border border-[#ad463e]/60 bg-[#ffffff] px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-[#ad463e]/20 transition cursor-pointer"
                                    >
                                      <PhoneCall className="h-3 w-3 text-[#ad463e]" />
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
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#E94F37] px-2.5 py-1 text-[11px] font-bold text-white hover:brightness-95 transition cursor-pointer"
                                    >
                                      <CheckCircle2 className="h-3 w-3" />
                                      Approve
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[11px] font-bold text-[#bd422d] uppercase">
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
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                          8 PM Promise Ledger
                        </h2>
                        <span className="text-[11px] text-[#65736c]">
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
                            className="rounded-xl border border-[#e2e6e4] bg-[#ffffff] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-bold text-slate-800 truncate">
                                  {entry.customerName}
                                </span>
                                {channelBadge(entry.channel)}
                              </div>
                              <span className="text-[10px] font-mono text-[#65736c] shrink-0">
                                {entry.timestamp}
                              </span>
                            </div>

                            <p className="text-xs text-slate-800/90 leading-snug">
                              {entry.promiseSummary}
                            </p>

                            <div className="flex items-center justify-between pt-0.5">
                              <span
                                className={`text-[10px] font-bold uppercase ${
                                  entry.status === "confirmed" ||
                                  entry.status === "approved"
                                    ? "text-[#17634f]"
                                    : entry.status === "pending_owner_approval"
                                      ? "text-[#ad463e]"
                                      : "text-amber-800"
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
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#E94F37] px-2.5 py-1 text-[10px] font-bold text-white hover:brightness-95 transition cursor-pointer"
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
          </div></>
        )}
      {panel === "Customer View" && (
        <section>
          <header className="shop-header">
            <img className="wordmark" src="/bucketlistt/wordmark.webp" alt="bucketlistt"/>
            <label className="store-search"><Search size={17}/><input type="search" aria-label="Search adventures" placeholder="Search your next adventure..." value={search} onChange={e => setSearch(e.target.value)}/></label>
            <button className="booking-desk" onClick={openAssistant}><Headphones size={16}/> BOOKING DESK</button>
          </header>
          <nav className="category-strip" aria-label="Filter by activity">{categories.map((label,i) =>
            <button key={label} aria-pressed={category===label} onClick={()=>setCategory(category === label ? "" : label)}>
              {rafting ? <img src={`/bucketlistt/category-${i}.webp`} alt=""/> : <CircleDot size={22}/>}
              {label}
            </button>
          )}</nav>
          <div className="shop-layout">
          <div className="catalog">
            <section className={`destination-hero ${rafting ? "" : "court-hero"}`}>
              <div className="hero-copy"><span><MapPin size={14}/>{rafting ? "UTTARAKHAND" : "MAHARASHTRA"}, INDIA</span>
              <h1>{rafting ? "Adventure awaits in" : "Book a court in"}<br/><em>{city}.</em></h1></div>
            </section>
            <div className="catalog-title"><h2>Bestsellers in {city}</h2><span>{catalogue.length} {catalogue.length === 1 ? "experience" : "experiences"}</span></div>
            <div className="product-grid">{catalogue.map(activity => {
              if (!activity) return null;
              const photo = {rafting:"rafting", bungee:"bungee", combo:"camp", court_hourly:""}[activity.id];
              const discount = Math.round(100 * (1 - activity.price / activity.walkInPrice));
              return <article className="product" key={activity.id}>
                <div className={`product-photo ${photo ? "" : "court-surface"}`}>{photo && <img src={`/bucketlistt/${photo}.webp`} alt={activity.name}/>}</div>
                <div className="product-body"><span className="product-place"><MapPin size={12}/>{city}</span><h3>{activity.name}</h3>
                  <div className="price">₹{activity.price.toLocaleString("en-IN")} <small>{rafting ? "/ person" : "/ hour"}</small>
                  <span className="saving">{discount > 0 ? discount + "% off" : Math.round(100 * (1 - 200 / activity.price)) + "% due later"}</span></div>
                  <p>Pay only ₹200 token to book</p><button disabled={agentBusy || isHumanTakeoverActive} onClick={() => {
                    chooseOption("activity", activity.id, activity.name); openAssistant();
                  }}>Book Instant <ArrowRight size={14}/></button>
                </div></article>;
            })}</div>
            {!catalogue.length && <div className="empty-results">{state ? <><p>No matching experiences in {city}.</p><button onClick={()=>{setCategory("");setSearch("");}}>Show all experiences</button></> : <p>Loading experiences…</p>}</div>}
          </div>
          <aside id="booking-assistant" className="assistant-widget" data-open={isChatOpen}
            aria-label="TrustLock booking assistant" aria-hidden={!isChatOpen} inert={!isChatOpen}
            onKeyDown={e => { if (e.key === "Escape") minimizeAssistant(); }}>
          <header className="widget-head"><span className="assistant-mark"><Headphones size={22}/></span><div><h2>VantiQ TrustLock</h2><p>AI Booking Agent</p></div>
            {activeChannel !== "Call" && <button className="settings-btn" aria-label="Conversation settings" aria-expanded={demoOpen} onClick={()=>setDemoOpen(!demoOpen)}><EllipsisVertical size={17}/></button>}
            <button aria-label="Close booking assistant" onClick={minimizeAssistant}><X size={16}/></button>
          </header>
          <nav className="channels" aria-label="Booking channel">{CHANNEL_OPTIONS.filter(c => c.id !== "Ad Click").map(c => {
            const Icon = c.id === "Desk" ? Globe : c.id === "WhatsApp" ? MessageCircle : c.id === "Instagram" ? Camera : PhoneCall;
            return <button key={c.id} aria-pressed={activeChannel===c.id} onClick={()=>setActiveChannel(c.id)}><Icon size={12}/>{c.label}</button>;
          })}</nav>
          {activeChannel === "Call" ? (isChatOpen && <VoiceCallPanel key={operatorId} operatorId={operatorId}
            sampleSlot={state?.slots.find(s => s.activityId === (rafting ? "rafting" : "court_hourly") && s.status === "open" &&
              s.capacity - s.booked - s.activeHolds >= (rafting ? 4 : 1))?.slot ?? (rafting ? "12:00" : "18:00")}
            onState={next => syncStateAndHandoffs(next, activeTab)} onContact={phone => { activeContact.current = phone; setCustomerPhone(phone); }}
            takeover={isHumanTakeoverActive}
            holdCard={state?.holds.filter(h => h.customerId === activeCustomerId && h.channel === "Call" && !h.kind).map(h =>
              <div className="call-confirm" role="status" key={h.id}><strong>Slot Locked via Call{h.tokenDelivery === "sent" ? " · ₹200 UPI Token Link auto-sent to WhatsApp" :
                  h.tokenDelivery === "unavailable" ? " · WhatsApp delivery unavailable" : ""}</strong>
                <small>{h.slot} · {h.seats} × ₹200 · {formatCountdown(h.expiresAtMs, nowMs)}</small>
                <a href={"upi://pay?" + new URLSearchParams({pa:"okghumo@upi", am:String(h.seats * 200), cu:"INR", tn:h.id})}>Pay ₹{h.seats * 200} via UPI</a>
              </div>)}
            queueControls={queueControls} />) : <>
          {isHumanTakeoverActive && <div className="safety-banner" role="status"><ShieldAlert size={15}/> {safetyEscalation ? "Safety Escalation · Human Manager Notified" : "Human handoff · Manager notified"}</div>}
          {demoOpen && (
            <div className="chat-settings">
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
                {msg.sender !== "user" && <b>{msg.sender === "owner" ? "Operator" : "Trip Captain"}</b>}
                <p>{msg.text}</p>
                {msg.softHold && splitCard(msg.softHold, msg.id)}
                {msg.timestamp && <small>{msg.timestamp}</small>}
              </div>
            ))}
            {!agentBusy && !isHumanTakeoverActive && messages.at(-1)?.sender === "ai" &&
              (reviewing || messages.length === 1 || ["inquiry","greeting"].includes(messages.at(-1)?.outcome ?? "")) && (
              !booking.activity ? <div className="choices">
                {[...activities].map(([id,label]) => <button className="action-btn" key={id} onClick={() => chooseOption("activity", id, label)}>{id === "rafting" ? <Waves size={14}/> : id === "bungee" ? <Cable size={14}/> : id === "combo" ? <Tent size={14}/> : <CircleDot size={14}/>} {label}<ArrowRight size={12}/></button>)}
              </div> : !selectedSlot ? <div className="choices times">
                {slots.slice(slotPage, slotPage + 3).map(s => <button key={s.slot} className="action-btn" disabled={s.status !== "open"} onClick={() => chooseOption("slot", s.slot, s.slot)}>{s.slot}</button>)}
                {slots.length > 3 && <button className="text-link" onClick={() => setSlotPage(slotPage ? 0 : 3)}>More times</button>}
              </div> : reviewing && <form className="glass booking-card w-full max-w-md p-4" onSubmit={e => {
                e.preventDefault();
                if (!ready) return;
                const safety = isGroup ? `youngest age: ${booking.youngest}, weight range: ${booking.lightest}–${booking.heaviest} kg`
                  : `age: ${booking.age}${booking.weight ? `, weight: ${booking.weight} kg` : ""}`;
                void sendMessage(`Confirm 15-minute hold: ${booking.activity} at ${selectedSlot} for ${booking.party} people. ${safety}.`, undefined, true);
              }}>
                <h3 className="font-semibold">Booking confirmation</h3>
                <p className="mb-3 text-xs text-[#63716a]">{[booking.name,activities.get(booking.activity),selectedSlot,booking.party && `${booking.party} guests`].filter(Boolean).join(" · ")}</p>
                {isGroup && booking.youngest && booking.lightest && booking.heaviest &&
                  <p className="mb-2 text-xs text-[#63716a]">Youngest age {booking.youngest} · Weight range {booking.lightest}–{booking.heaviest} kg</p>}
                <fieldset className="booking-fields empty:hidden">
                  {requiredFields.filter(key => !autoFields[key] || !booking[key] || (key === "phone" && !validPhone) ||
                    (key === "heaviest" && Number(booking.heaviest) < Number(booking.lightest))).map(key =>
                    <label key={key}>{fieldLabels[key]}
                      <input required type={key === "phone" ? "tel" : "number"}
                        min={key === "youngest" || key === "age" ? 0 : key === "heaviest" ? Number(booking.lightest) || 1 : 1}
                        step={["lightest","heaviest","weight"].includes(key) ? "any" : 1}
                        value={booking[key]} onChange={e => {
                          const value = e.target.value;
                          setBooking(prev => ({...prev, [key]: value}));
                          setAutoFields(prev => ({...prev,[key]: false}));
                        }}/>
                    </label>)}
                </fieldset>
                <button disabled={!ready} className="action-btn"><LockKeyhole size={14}/>Confirm &amp; Lock 15-Min Hold</button>
              </form>
            )}
            {queueControls}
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
                  go("Operator / Owner View");
                  setDeskView("Handoffs");
                }}
              >
                {liveConnections.some(h => h.customerId === activeCustomerId) ? "Owner Connected (Live)" : "Human takeover"} · Open desk <ArrowRight size={12} />
              </button>
            )}
          </div>
          <div className="chat-controls">
            <form
              className="composer"
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage(input);
              }}
            >
              <input
                disabled={safetyReviewActive}
                aria-label="Message to TrustLock"
                placeholder="Type a message…"
                ref={composer}
                value={input}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                type="submit"
                aria-label="Send message"
                disabled={!input.trim() || agentBusy || safetyReviewActive}
              >
                <Send size={17} />
              </button>
            </form>
          </div>
            <section className="prompts"><h2><FlaskConical size={14}/> Quick Test Prompts</h2>
            <div className="judge-chips">
              {judgeChips.map((chip, index) => (
                <button key={chip.label} disabled={agentBusy} onClick={async () => {
                  const outcome = await sendMessage(chip.message, chip.label);
                  if (chip.label === "Group 6 → 9 Spillover" && (outcome === "booked" || outcome === "updated")) {
                    await sendMessage("Actually make it 9 people. Youngest age: 24, weight range: 55–82 kg.", chip.label, false, true);
                  }
                }}>{[<Waves key="raft" size={14}/>,<ShieldCheck key="safe" size={14}/>,<Users key="group" size={14}/>,<HeartPulse key="heart" size={14}/>][index]}{chip.label}</button>
              ))}
            </div>
            </section></>}</aside>
          <button ref={launcherRef} className="assistant-launcher" aria-controls="booking-assistant"
            aria-expanded={isChatOpen} onClick={isChatOpen ? minimizeAssistant : openAssistant}>
            {isChatOpen ? <X size={20}/> : <Headphones size={20}/>}
            {isChatOpen ? "Minimize chat" : "Book with AI"}
            {!isChatOpen && connected && <span className="launcher-dot" aria-hidden="true"/>}
          </button>
          </div></section>
      )}
      </main>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
