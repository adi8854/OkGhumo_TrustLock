export type ActivityId = "rafting" | "bungee" | "combo";

export interface ActivityConfig {
  id: ActivityId;
  name: string;
  price: number;
  slots: string[];
  capacity: number;
  minAge: number;
  minWeight?: number;
  maxWeight?: number;
}

export interface SlotState {
  key: string; // e.g. "rafting:12:00"
  activityId: ActivityId;
  activityName: string;
  slot: string; // "09:00" | "10:00" | "12:00" | "14:00" | "15:00"
  price: number;
  capacity: number;
  booked: number;
  status: "open" | "cancelled_river_rise";
  graceBookingId?: string;
  graceLockUntil?: number;
}

export interface Booking {
  id: string;
  phone: string;
  name: string;
  activityId: ActivityId;
  activityName: string;
  slot: string;
  groupSize: number;
  totalAmount: number;
  source: "online" | "desk_walkin";
  status: "confirmed" | "reschedule_pending" | "cancelled";
  proposedSlot?: string;
  graceLockUntil?: number;
  createdAt: string;
}

export interface CustomerMemoryEntry {
  phone: string;
  name: string;
  lastActivityId?: ActivityId;
  lastSlot?: string;
  currentGroupSize?: number;
  activeBookingId?: string;
  notes: string[];
  updatedAt: string;
}

export interface PromiseLedgerEntry {
  id: string;
  timestamp: string;
  phone: string;
  customerName: string;
  channel: "WhatsApp AI" | "Desk" | "River Rise Ops";
  promiseSummary: string;
  proposedAlternative?: string;
  status: "confirmed" | "blocked" | "pending_owner_approval" | "approved";
  linkedBookingId?: string;
}

export interface OwnerAlert {
  id: string;
  timestamp: string;
  severity: "CRITICAL";
  assignedTo: "Owner / Receptionist";
  phone: string;
  customerName: string;
  triggerKeywords: string[];
  messageExcerpt: string;
  reason: string;
  status: "open" | "called" | "approved";
}

export interface DashboardKPIs {
  todaysRevenue: number;
  confirmedSeats: number;
  preventedClashes: number;
  criticalAlerts: number;
}

export interface VantiqState {
  activities: Record<ActivityId, ActivityConfig>;
  slots: SlotState[];
  bookings: Booking[];
  customerMemory: Record<string, CustomerMemoryEntry>;
  promiseLedger: PromiseLedgerEntry[];
  ownerAlerts: OwnerAlert[];
  kpis: DashboardKPIs;
}

export interface SafetyCheckResult {
  allowed: boolean;
  hardNoReason?: string;
  suggestedAlternative?: string;
  criticalAlertTriggered: boolean;
  matchedKeywords: string[];
  alertReason?: string;
}

export interface ExtractedIntent {
  intent: "book" | "update_booking" | "inquiry" | "cancel" | "other";
  activity: string | null;
  slot: string | null;
  groupSize: number | null;
  age: number | null;
  weight: number | null;
  specialNotes: string | null;
}

export interface AgentDecision {
  outcome:
    | "booked"
    | "updated"
    | "safety_refused"
    | "critical_escalated"
    | "slot_full"
    | "inquiry"
    | "needs_details";
  allowed: boolean;
  activityId?: ActivityId;
  activityName?: string;
  slot?: string;
  groupSize?: number;
  totalAmount?: number;
  remainingSeats?: number;
  suggestedSlot?: string;
  suggestedActivity?: string;
  reason: string;
  criticalAlertTriggered: boolean;
  matchedKeywords: string[];
  bookingId?: string;
}

export const ACTIVITIES: Record<ActivityId, ActivityConfig> = {
  rafting: {
    id: "rafting",
    name: "River Rafting (16km)",
    price: 1000,
    slots: ["09:00", "12:00", "15:00"],
    capacity: 12,
    minAge: 14,
  },
  bungee: {
    id: "bungee",
    name: "Bungee Jumping",
    price: 3500,
    slots: ["10:00", "14:00"],
    capacity: 4,
    minAge: 18,
    minWeight: 40,
    maxWeight: 110,
  },
  combo: {
    id: "combo",
    name: "Rafting + Waterfall + Camp Combo",
    price: 2500,
    slots: ["09:00"],
    capacity: 10,
    minAge: 14,
  },
};

const CRITICAL_KEYWORDS = [
  "baby",
  "infant",
  "pregnant",
  "senior",
  "old",
  "heart",
  "asthma",
  "disease",
  "medical",
  "refund",
  "discount",
] as const;

const GRACE_DURATION_MS = 15 * 60 * 1000;

interface InternalStore {
  slots: SlotState[];
  bookings: Booking[];
  customerMemory: Record<string, CustomerMemoryEntry>;
  promiseLedger: PromiseLedgerEntry[];
  ownerAlerts: OwnerAlert[];
  preventedClashes: number;
  seq: number;
}

const globalForVantiq = globalThis as unknown as {
  __vantiqStore?: InternalStore;
};

function formatTimeNow(): string {
  return new Date().toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

function createInitialStore(): InternalStore {
  const slots: SlotState[] = [
    {
      key: "rafting:09:00",
      activityId: "rafting",
      activityName: ACTIVITIES.rafting.name,
      slot: "09:00",
      price: ACTIVITIES.rafting.price,
      capacity: ACTIVITIES.rafting.capacity,
      booked: 4,
      status: "open",
    },
    {
      key: "rafting:12:00",
      activityId: "rafting",
      activityName: ACTIVITIES.rafting.name,
      slot: "12:00",
      price: ACTIVITIES.rafting.price,
      capacity: ACTIVITIES.rafting.capacity,
      booked: 2,
      status: "open",
    },
    {
      key: "rafting:15:00",
      activityId: "rafting",
      activityName: ACTIVITIES.rafting.name,
      slot: "15:00",
      price: ACTIVITIES.rafting.price,
      capacity: ACTIVITIES.rafting.capacity,
      booked: 5,
      status: "open",
    },
    {
      key: "bungee:10:00",
      activityId: "bungee",
      activityName: ACTIVITIES.bungee.name,
      slot: "10:00",
      price: ACTIVITIES.bungee.price,
      capacity: ACTIVITIES.bungee.capacity,
      booked: 2,
      status: "open",
    },
    {
      key: "bungee:14:00",
      activityId: "bungee",
      activityName: ACTIVITIES.bungee.name,
      slot: "14:00",
      price: ACTIVITIES.bungee.price,
      capacity: ACTIVITIES.bungee.capacity,
      booked: 4,
      status: "open",
    },
    {
      key: "combo:09:00",
      activityId: "combo",
      activityName: ACTIVITIES.combo.name,
      slot: "09:00",
      price: ACTIVITIES.combo.price,
      capacity: ACTIVITIES.combo.capacity,
      booked: 4,
      status: "open",
    },
  ];

  const bookings: Booking[] = [
    {
      id: "BK-101",
      phone: "+91-98100-11223",
      name: "Vikram Malhotra",
      activityId: "rafting",
      activityName: ACTIVITIES.rafting.name,
      slot: "09:00",
      groupSize: 4,
      totalAmount: 4000,
      source: "online",
      status: "confirmed",
      createdAt: "08:15 AM",
    },
    {
      id: "BK-102",
      phone: "+91-98711-22004",
      name: "Rohan Verma",
      activityId: "rafting",
      activityName: ACTIVITIES.rafting.name,
      slot: "12:00",
      groupSize: 2,
      totalAmount: 2000,
      source: "online",
      status: "confirmed",
      createdAt: "10:40 AM",
    },
    {
      id: "BK-103",
      phone: "+91-99580-33119",
      name: "Meera Nair",
      activityId: "rafting",
      activityName: ACTIVITIES.rafting.name,
      slot: "15:00",
      groupSize: 3,
      totalAmount: 3000,
      source: "online",
      status: "confirmed",
      createdAt: "12:10 PM",
    },
    {
      id: "BK-104",
      phone: "+91-97112-88401",
      name: "Kabir Sethi",
      activityId: "rafting",
      activityName: ACTIVITIES.rafting.name,
      slot: "15:00",
      groupSize: 2,
      totalAmount: 2000,
      source: "online",
      status: "confirmed",
      createdAt: "01:05 PM",
    },
    {
      id: "BK-105",
      phone: "+91-98119-55012",
      name: "Ananya Kapoor",
      activityId: "bungee",
      activityName: ACTIVITIES.bungee.name,
      slot: "10:00",
      groupSize: 2,
      totalAmount: 7000,
      source: "online",
      status: "confirmed",
      createdAt: "08:45 AM",
    },
    {
      id: "BK-106",
      phone: "+91-98990-66120",
      name: "Dev Sharma",
      activityId: "bungee",
      activityName: ACTIVITIES.bungee.name,
      slot: "14:00",
      groupSize: 4,
      totalAmount: 14000,
      source: "online",
      status: "confirmed",
      createdAt: "09:30 AM",
    },
    {
      id: "BK-107",
      phone: "+91-98188-44910",
      name: "Siddharth Joshi",
      activityId: "combo",
      activityName: ACTIVITIES.combo.name,
      slot: "09:00",
      groupSize: 4,
      totalAmount: 10000,
      source: "online",
      status: "confirmed",
      createdAt: "07:50 AM",
    },
  ];

  const customerMemory: Record<string, CustomerMemoryEntry> = {
    "+91-98112-40210": {
      phone: "+91-98112-40210",
      name: "Kushal",
      notes: ["Saturday inquiry: group outing from Delhi NCR"],
      updatedAt: "03:45 PM",
    },
    "+91-98201-77412": {
      phone: "+91-98201-77412",
      name: "Priya (Parent)",
      notes: ["Family trip with teenager"],
      updatedAt: "03:50 PM",
    },
    "+91-98711-22004": {
      phone: "+91-98711-22004",
      name: "Rohan Verma",
      lastActivityId: "rafting",
      lastSlot: "12:00",
      currentGroupSize: 2,
      activeBookingId: "BK-102",
      notes: ["Confirmed 2 seats for 12:00 Rafting"],
      updatedAt: "10:40 AM",
    },
  };

  const promiseLedger: PromiseLedgerEntry[] = [
    {
      id: "PL-101",
      timestamp: "10:40 AM",
      phone: "+91-98711-22004",
      customerName: "Rohan Verma",
      channel: "WhatsApp AI",
      promiseSummary: "Confirmed 2 seats for River Rafting (16km) at 12:00 (₹2,000).",
      status: "confirmed",
      linkedBookingId: "BK-102",
    },
    {
      id: "PL-102",
      timestamp: "01:05 PM",
      phone: "+91-97112-88401",
      customerName: "Kabir Sethi",
      channel: "WhatsApp AI",
      promiseSummary: "Confirmed 2 seats for River Rafting (16km) at 15:00 (₹2,000).",
      status: "confirmed",
      linkedBookingId: "BK-104",
    },
  ];

  const ownerAlerts: OwnerAlert[] = [];

  return {
    slots,
    bookings,
    customerMemory,
    promiseLedger,
    ownerAlerts,
    preventedClashes: 1,
    seq: 200,
  };
}

function getStore(): InternalStore {
  if (!globalForVantiq.__vantiqStore) {
    globalForVantiq.__vantiqStore = createInitialStore();
  }
  return globalForVantiq.__vantiqStore;
}

function nextId(prefix: string): string {
  const store = getStore();
  store.seq += 1;
  return `${prefix}-${store.seq}`;
}

export function normalizeActivityId(raw?: string | null): ActivityId | null {
  if (!raw) return null;
  const s = raw.toLowerCase().trim();
  if (s === "combo" || s.includes("combo") || s.includes("waterfall") || s.includes("camp")) {
    return "combo";
  }
  if (s === "bungee" || s.includes("bungee") || s.includes("jump")) {
    return "bungee";
  }
  if (s === "rafting" || s.includes("raft")) {
    return "rafting";
  }
  return null;
}

export function normalizeSlot(raw?: string | null, activityId?: ActivityId | null): string | null {
  if (!raw) return null;
  const s = raw.toLowerCase().replace(/\s+/g, "").trim();

  if (s.includes("9am") || s === "9" || s === "09:00" || s === "9:00" || s.includes("morning")) {
    return "09:00";
  }
  if (s.includes("10am") || s === "10" || s === "10:00") {
    return "10:00";
  }
  if (s.includes("12pm") || s === "12" || s === "12:00" || s.includes("noon")) {
    return "12:00";
  }
  if (s.includes("2pm") || s === "14" || s === "14:00" || s === "2:00") {
    return "14:00";
  }
  if (s.includes("3pm") || s === "15" || s === "15:00" || s === "3:00" || s.includes("afternoon")) {
    return "15:00";
  }
  if (/^\d{2}:\d{2}$/.test(s)) {
    if (activityId && !ACTIVITIES[activityId].slots.includes(s)) {
      return s;
    }
    return s;
  }
  return null;
}

function getSlotState(activityId: ActivityId, slot: string): SlotState | undefined {
  const store = getStore();
  return store.slots.find((s) => s.activityId === activityId && s.slot === slot);
}

function findNextAvailableSlot(
  activityId: ActivityId,
  requiredSeats: number,
  excludeSlot?: string
): SlotState | undefined {
  const store = getStore();
  return store.slots.find(
    (s) =>
      s.activityId === activityId &&
      s.slot !== excludeSlot &&
      s.status === "open" &&
      s.capacity - s.booked >= requiredSeats
  );
}

function isBookingGraceLocked(booking: Booking, now = Date.now()): boolean {
  return Boolean(booking.graceLockUntil && booking.graceLockUntil > now);
}

function syncSlotGraceState(slotState: SlotState): void {
  const store = getStore();
  const now = Date.now();
  const lockedBooking = store.bookings.find(
    (b) =>
      b.activityId === slotState.activityId &&
      b.slot === slotState.slot &&
      b.status === "confirmed" &&
      isBookingGraceLocked(b, now)
  );
  if (lockedBooking) {
    slotState.graceBookingId = lockedBooking.id;
    slotState.graceLockUntil = lockedBooking.graceLockUntil;
  } else {
    slotState.graceBookingId = undefined;
    slotState.graceLockUntil = undefined;
  }
}

export function checkSafetyAndCritical(
  message: string,
  activity?: string | null,
  age?: number | null,
  weight?: number | null
): SafetyCheckResult {
  const lower = message.toLowerCase();
  const lowerWithoutYearOld = lower
    .replace(/\b\d+\s*(?:years?|yrs?)\s+old\b/g, " ")
    .replace(/\b\d+\s*yo\b/g, " ");

  const matchedKeywords: string[] = CRITICAL_KEYWORDS.filter((kw) =>
    new RegExp(`\\b${kw}\\b`, "i").test(lowerWithoutYearOld)
  );

  // Detect any mentioned child/kid/daughter/son under age 14 directly from message or extracted age
  const ageMatches = [...lower.matchAll(/\b(\d{1,2})\s*(?:yo|yr|yrs|year|years)(?:\s*old)?\b/g)];
  const parsedAges = ageMatches.map((m) => Number(m[1]));
  const hasMonthBaby = /\b\d{1,2}\s*-?\s*month(?:s)?\b/i.test(lower);
  const allDetectedAges = [
    ...(age !== null && age !== undefined ? [age] : []),
    ...parsedAges,
  ];
  const underageValue = allDetectedAges.find((a) => a < 14);
  const hasUnder14ChildKeyword =
    /\b(?:child|kid|kids|daughter|son|toddler)\b/i.test(lower) &&
    (underageValue !== undefined || hasMonthBaby || /\b(?:toddler|small child|young child|little kid)\b/i.test(lower));

  const under14Triggered =
    underageValue !== undefined || hasMonthBaby || hasUnder14ChildKeyword;

  if (under14Triggered) {
    const label =
      underageValue !== undefined
        ? `under_14 (${underageValue}yo)`
        : hasMonthBaby
          ? "infant_months"
          : "child_under_14";
    if (!matchedKeywords.includes(label)) {
      matchedKeywords.unshift(label);
    }
  }

  const criticalAlertTriggered = matchedKeywords.length > 0;

  if (under14Triggered) {
    const ageNote =
      underageValue !== undefined
        ? `${underageValue}yo guest`
        : hasMonthBaby
          ? "infant"
          : "child under 14";
    return {
      allowed: false,
      hardNoReason: `Auto-booking refused for ${ageNote}: all Shanti Adventures water/bungee activities require minimum age 14.`,
      suggestedAlternative: "Calm riverside camp / safe family option arranged by manager",
      criticalAlertTriggered: true,
      matchedKeywords,
      alertReason: `Underage (${ageNote} < 14) detected. Auto-booking blocked & assigned to Owner / Receptionist to arrange a safe option.`,
    };
  }

  const activityId = normalizeActivityId(activity);
  const config = activityId ? ACTIVITIES[activityId] : null;

  if (config && age !== null && age !== undefined && age < config.minAge) {
    const suggestedAlternative =
      activityId === "bungee" && age >= ACTIVITIES.rafting.minAge
        ? "River Rafting (16km) at 12:00 or 09:00 (min age 14)"
        : age >= ACTIVITIES.rafting.minAge
          ? "River Rafting (16km) (min age 14)"
          : undefined;

    return {
      allowed: false,
      hardNoReason: `${config.name} requires minimum age ${config.minAge} (guest is ${age}yo).`,
      suggestedAlternative,
      criticalAlertTriggered,
      matchedKeywords,
      alertReason: criticalAlertTriggered
        ? `Sensitive/medical/commercial keyword detected: ${matchedKeywords.join(", ")}`
        : undefined,
    };
  }

  if (
    config &&
    weight !== null &&
    weight !== undefined &&
    config.minWeight !== undefined &&
    config.maxWeight !== undefined &&
    (weight < config.minWeight || weight > config.maxWeight)
  ) {
    return {
      allowed: false,
      hardNoReason: `${config.name} requires weight between ${config.minWeight}–${config.maxWeight}kg (guest is ${weight}kg).`,
      suggestedAlternative: "River Rafting (16km) (no weight limit)",
      criticalAlertTriggered,
      matchedKeywords,
      alertReason: criticalAlertTriggered
        ? `Sensitive/medical/commercial keyword detected: ${matchedKeywords.join(", ")}`
        : undefined,
    };
  }

  if (criticalAlertTriggered) {
    return {
      allowed: false,
      criticalAlertTriggered: true,
      matchedKeywords,
      alertReason: `Critical Auto-CC triggered (${matchedKeywords.join(", ")}). Assigned to Owner / Receptionist for manual confirmation.`,
    };
  }

  return {
    allowed: true,
    criticalAlertTriggered: false,
    matchedKeywords: [],
  };
}

export function bookOrUpdateSlot(
  phone: string,
  name: string,
  activity: string | null,
  slot: string | null,
  groupSize: number
): {
  ok: boolean;
  updated?: boolean;
  booking?: Booking;
  remainingSeats?: number;
  suggestedSlot?: string;
  reason: string;
} {
  const store = getStore();
  const memory = store.customerMemory[phone];
  const existingBooking = store.bookings.find(
    (b) => b.phone === phone && b.status === "confirmed"
  );

  const resolvedActivityId =
    normalizeActivityId(activity) ??
    existingBooking?.activityId ??
    memory?.lastActivityId ??
    "rafting";
  const config = ACTIVITIES[resolvedActivityId];

  const resolvedSlot =
    normalizeSlot(slot, resolvedActivityId) ??
    existingBooking?.slot ??
    memory?.lastSlot ??
    config.slots[0];

  const targetSlotState = getSlotState(resolvedActivityId, resolvedSlot);
  if (!targetSlotState) {
    const nextSlot = findNextAvailableSlot(resolvedActivityId, groupSize);
    store.preventedClashes += 1;
    return {
      ok: false,
      suggestedSlot: nextSlot?.slot,
      reason: `${config.name} does not operate at ${resolvedSlot}. Available slots: ${config.slots.join(", ")}.`,
    };
  }

  syncSlotGraceState(targetSlotState);

  if (targetSlotState.status === "cancelled_river_rise") {
    const nextSlot = findNextAvailableSlot(resolvedActivityId, groupSize, resolvedSlot);
    store.preventedClashes += 1;
    return {
      ok: false,
      suggestedSlot: nextSlot?.slot,
      reason: `${resolvedSlot} ${config.name} is cancelled due to River Rise safety alert.`,
    };
  }

  // Customer Memory update path: same phone + same activity + same slot (or omitted activity/slot)
  if (
    existingBooking &&
    existingBooking.activityId === resolvedActivityId &&
    existingBooking.slot === resolvedSlot
  ) {
    const delta = groupSize - existingBooking.groupSize;
    if (delta === 0) {
      return {
        ok: true,
        updated: true,
        booking: existingBooking,
        remainingSeats: targetSlotState.capacity - targetSlotState.booked,
        reason: `${name}'s booking for ${groupSize} seats on ${config.name} at ${resolvedSlot} is already confirmed.`,
      };
    }

    if (delta < 0 && isBookingGraceLocked(existingBooking)) {
      store.preventedClashes += 1;
      return {
        ok: false,
        remainingSeats: targetSlotState.capacity - targetSlotState.booked,
        reason: `Booking ${existingBooking.id} is inside a 15-min Grace Window lock and cannot release seats right now.`,
      };
    }

    if (targetSlotState.booked + delta > targetSlotState.capacity) {
      const nextSlot = findNextAvailableSlot(resolvedActivityId, groupSize, resolvedSlot);
      store.preventedClashes += 1;
      return {
        ok: false,
        remainingSeats: targetSlotState.capacity - targetSlotState.booked,
        suggestedSlot: nextSlot?.slot,
        reason: `Cannot expand ${name}'s group from ${existingBooking.groupSize} to ${groupSize} at ${resolvedSlot} — only ${targetSlotState.capacity - targetSlotState.booked} extra seat(s) left.`,
      };
    }

    const prevSize = existingBooking.groupSize;
    existingBooking.groupSize = groupSize;
    existingBooking.totalAmount = groupSize * config.price;
    targetSlotState.booked += delta;

    store.customerMemory[phone] = {
      phone,
      name,
      lastActivityId: resolvedActivityId,
      lastSlot: resolvedSlot,
      currentGroupSize: groupSize,
      activeBookingId: existingBooking.id,
      notes: [
        ...(memory?.notes ?? []).slice(-3),
        `Updated group ${prevSize} -> ${groupSize} on ${resolvedSlot} ${config.name}`,
      ],
      updatedAt: formatTimeNow(),
    };

    return {
      ok: true,
      updated: true,
      booking: existingBooking,
      remainingSeats: targetSlotState.capacity - targetSlotState.booked,
      reason: `Updated ${name}'s ${config.name} (${resolvedSlot}) from ${prevSize} to ${groupSize} seats (₹${existingBooking.totalAmount.toLocaleString("en-IN")}).`,
    };
  }

  // Fresh booking atomic seat check
  if (targetSlotState.booked + groupSize > targetSlotState.capacity) {
    const nextSlot = findNextAvailableSlot(resolvedActivityId, groupSize, resolvedSlot);
    store.preventedClashes += 1;
    return {
      ok: false,
      remainingSeats: targetSlotState.capacity - targetSlotState.booked,
      suggestedSlot: nextSlot?.slot,
      reason: `${config.name} at ${resolvedSlot} only has ${targetSlotState.capacity - targetSlotState.booked} seat(s) left (need ${groupSize}).`,
    };
  }

  const booking: Booking = {
    id: nextId("BK"),
    phone,
    name,
    activityId: resolvedActivityId,
    activityName: config.name,
    slot: resolvedSlot,
    groupSize,
    totalAmount: groupSize * config.price,
    source: "online",
    status: "confirmed",
    createdAt: formatTimeNow(),
  };

  targetSlotState.booked += groupSize;
  store.bookings.unshift(booking);
  store.customerMemory[phone] = {
    phone,
    name,
    lastActivityId: resolvedActivityId,
    lastSlot: resolvedSlot,
    currentGroupSize: groupSize,
    activeBookingId: booking.id,
    notes: [
      ...(memory?.notes ?? []).slice(-3),
      `Booked ${groupSize} seats for ${resolvedSlot} ${config.name}`,
    ],
    updatedAt: formatTimeNow(),
  };

  return {
    ok: true,
    updated: false,
    booking,
    remainingSeats: targetSlotState.capacity - targetSlotState.booked,
    reason: `Confirmed ${groupSize} seats for ${config.name} at ${resolvedSlot} (₹${booking.totalAmount.toLocaleString("en-IN")}).`,
  };
}

export function logDeskWalkIn(
  activity: string,
  slot: string,
  groupSize = 1
): { ok: boolean; message: string } {
  const store = getStore();
  const activityId = normalizeActivityId(activity);
  if (!activityId) {
    return { ok: false, message: "Unknown activity for desk walk-in." };
  }
  const resolvedSlot = normalizeSlot(slot, activityId);
  if (!resolvedSlot) {
    return { ok: false, message: "Invalid slot for desk walk-in." };
  }

  const slotState = getSlotState(activityId, resolvedSlot);
  if (!slotState) {
    return { ok: false, message: "Slot not found." };
  }
  syncSlotGraceState(slotState);

  if (slotState.status === "cancelled_river_rise") {
    store.preventedClashes += 1;
    return { ok: false, message: `${resolvedSlot} is cancelled (River Rise). Cannot log walk-in.` };
  }

  if (slotState.booked + groupSize > slotState.capacity) {
    store.preventedClashes += 1;
    const graceMsg = slotState.graceLockUntil
      ? " Remaining seats are protected by a 15-min Grace Timer."
      : "";
    return {
      ok: false,
      message: `Slot ${slotState.activityName} (${resolvedSlot}) is full.${graceMsg}`,
    };
  }

  const walkIn: Booking = {
    id: nextId("WALK"),
    phone: `DESK-${Math.floor(1000 + Math.random() * 9000)}`,
    name: "Walk-in Guest",
    activityId,
    activityName: slotState.activityName,
    slot: resolvedSlot,
    groupSize,
    totalAmount: groupSize * slotState.price,
    source: "desk_walkin",
    status: "confirmed",
    createdAt: formatTimeNow(),
  };

  slotState.booked += groupSize;
  store.bookings.unshift(walkIn);
  store.promiseLedger.unshift({
    id: nextId("PL"),
    timestamp: formatTimeNow(),
    phone: walkIn.phone,
    customerName: walkIn.name,
    channel: "Desk",
    promiseSummary: `Desk walk-in logged: ${groupSize} seat(s) deducted from ${slotState.activityName} ${resolvedSlot}.`,
    status: "confirmed",
    linkedBookingId: walkIn.id,
  });

  return {
    ok: true,
    message: `Deducted ${groupSize} walk-in seat(s) from ${slotState.activityName} (${resolvedSlot}).`,
  };
}

export function toggleGraceTimer(bookingId: string): {
  ok: boolean;
  active: boolean;
  message: string;
} {
  const store = getStore();
  const booking = store.bookings.find((b) => b.id === bookingId);
  if (!booking) {
    return { ok: false, active: false, message: `Booking ${bookingId} not found.` };
  }
  const slotState = getSlotState(booking.activityId, booking.slot);
  if (!slotState) {
    return { ok: false, active: false, message: "Associated slot not found." };
  }

  const now = Date.now();
  const currentlyActive = isBookingGraceLocked(booking, now);

  if (currentlyActive) {
    booking.graceLockUntil = undefined;
    syncSlotGraceState(slotState);
    return {
      ok: true,
      active: false,
      message: `Released 15-min Grace Window lock on ${booking.name} (${booking.activityName} ${booking.slot}).`,
    };
  }

  booking.graceLockUntil = now + GRACE_DURATION_MS;
  syncSlotGraceState(slotState);

  store.promiseLedger.unshift({
    id: nextId("PL"),
    timestamp: formatTimeNow(),
    phone: booking.phone,
    customerName: booking.name,
    channel: "Desk",
    promiseSummary: `15-min Grace Window lock started on ${booking.id} (${booking.groupSize} seats, ${booking.slot}). Protected from desk & AI resale.`,
    status: "confirmed",
    linkedBookingId: booking.id,
  });

  return {
    ok: true,
    active: true,
    message: `15-min Grace Timer active on ${booking.name} (${booking.groupSize} seats at ${booking.slot}).`,
  };
}

export function triggerRiverRiseCancel(slot = "15:00"): {
  ok: boolean;
  affectedCount: number;
  message: string;
} {
  const store = getStore();
  const targetSlot = normalizeSlot(slot) ?? "15:00";
  const matchingSlots = store.slots.filter((s) => s.slot === targetSlot);

  if (matchingSlots.length === 0) {
    return { ok: false, affectedCount: 0, message: `No ${targetSlot} slots found.` };
  }

  let affectedCount = 0;

  for (const slotState of matchingSlots) {
    slotState.status = "cancelled_river_rise";
    const affectedBookings = store.bookings.filter(
      (b) =>
        b.activityId === slotState.activityId &&
        b.slot === targetSlot &&
        b.status === "confirmed"
    );

    for (const booking of affectedBookings) {
      affectedCount += 1;
      const altSlot = findNextAvailableSlot(
        booking.activityId,
        booking.groupSize,
        targetSlot
      );
      const proposedSlot = altSlot ? altSlot.slot : "Tomorrow 09:00";
      booking.status = "reschedule_pending";
      booking.proposedSlot = proposedSlot;

      store.promiseLedger.unshift({
        id: nextId("PL"),
        timestamp: formatTimeNow(),
        phone: booking.phone,
        customerName: booking.name,
        channel: "River Rise Ops",
        promiseSummary: `3 PM River Rise cancel (${booking.groupSize} seats). Propose shift to ${proposedSlot} ${booking.activityName}.`,
        proposedAlternative: proposedSlot,
        status: "pending_owner_approval",
        linkedBookingId: booking.id,
      });
    }
  }

  store.ownerAlerts.unshift({
    id: nextId("ALT"),
    timestamp: formatTimeNow(),
    severity: "CRITICAL",
    assignedTo: "Owner / Receptionist",
    phone: "ALL-15:00",
    customerName: `${affectedCount} Guest Group(s)`,
    triggerKeywords: ["river_rise", "15:00_cancel"],
    messageExcerpt: `Ganga water level surge — all ${targetSlot} slots halted.`,
    reason: `${affectedCount} booking(s) queued in 8 PM Promise Ledger for 1-click Owner shift approval.`,
    status: "open",
  });

  return {
    ok: true,
    affectedCount,
    message: `River Rise emergency triggered: ${targetSlot} halted, ${affectedCount} booking(s) queued in 8 PM Promise Ledger.`,
  };
}

export function processAgentDecision(
  extracted: ExtractedIntent,
  context: { phone: string; name: string; rawMessage: string }
): AgentDecision {
  const store = getStore();
  const { phone, name, rawMessage } = context;
  const memory = store.customerMemory[phone];
  const existingBooking = store.bookings.find(
    (b) => b.phone === phone && b.status === "confirmed"
  );

  const resolvedActivityId =
    normalizeActivityId(extracted.activity) ??
    (extracted.intent === "update_booking" || existingBooking
      ? existingBooking?.activityId ?? memory?.lastActivityId
      : undefined) ??
    null;

  const resolvedActivityName = resolvedActivityId
    ? ACTIVITIES[resolvedActivityId].name
    : undefined;

  // 1. Deterministic Safety & Critical Check FIRST
  const safety = checkSafetyAndCritical(
    rawMessage,
    resolvedActivityId ?? extracted.activity,
    extracted.age,
    extracted.weight
  );

  if (safety.criticalAlertTriggered) {
    store.ownerAlerts.unshift({
      id: nextId("ALT"),
      timestamp: formatTimeNow(),
      severity: "CRITICAL",
      assignedTo: "Owner / Receptionist",
      phone,
      customerName: name,
      triggerKeywords: safety.matchedKeywords,
      messageExcerpt: rawMessage.slice(0, 140),
      reason:
        safety.alertReason ??
        safety.hardNoReason ??
        `Auto-CC triggered (${safety.matchedKeywords.join(", ")}). Assigned to Owner / Receptionist.`,
      status: "open",
    });
    store.preventedClashes += 1;

    return {
      outcome: "critical_escalated",
      allowed: false,
      activityId: resolvedActivityId ?? undefined,
      activityName: resolvedActivityName,
      suggestedActivity: safety.suggestedAlternative,
      reason:
        safety.hardNoReason ??
        `Auto-booking paused (${safety.matchedKeywords.join(", ")}). A human manager (Owner / Receptionist) has been notified to arrange a safe option.`,
      criticalAlertTriggered: true,
      matchedKeywords: safety.matchedKeywords,
    };
  }

  if (!safety.allowed) {
    store.preventedClashes += 1;
    return {
      outcome: "safety_refused",
      allowed: false,
      activityId: resolvedActivityId ?? undefined,
      activityName: resolvedActivityName,
      suggestedActivity: safety.suggestedAlternative,
      reason: safety.hardNoReason ?? "Safety rules prohibit this activity.",
      criticalAlertTriggered: false,
      matchedKeywords: [],
    };
  }

  // 2. Booking / Update Flow
  const isBookingOrUpdate =
    extracted.intent === "book" ||
    extracted.intent === "update_booking" ||
    (extracted.groupSize !== null && (resolvedActivityId !== null || existingBooking !== undefined));

  if (isBookingOrUpdate) {
    const targetActivityId = resolvedActivityId ?? "rafting";
    const targetSlot =
      normalizeSlot(extracted.slot, targetActivityId) ??
      existingBooking?.slot ??
      memory?.lastSlot ??
      ACTIVITIES[targetActivityId].slots[0];
    const targetGroupSize = extracted.groupSize ?? existingBooking?.groupSize ?? 1;

    const result = bookOrUpdateSlot(
      phone,
      name,
      targetActivityId,
      targetSlot,
      targetGroupSize
    );

    if (!result.ok) {
      return {
        outcome: "slot_full",
        allowed: false,
        activityId: targetActivityId,
        activityName: ACTIVITIES[targetActivityId].name,
        slot: targetSlot,
        groupSize: targetGroupSize,
        remainingSeats: result.remainingSeats,
        suggestedSlot: result.suggestedSlot,
        reason: result.reason,
        criticalAlertTriggered: false,
        matchedKeywords: [],
      };
    }

    return {
      outcome: result.updated ? "updated" : "booked",
      allowed: true,
      activityId: result.booking?.activityId,
      activityName: result.booking?.activityName,
      slot: result.booking?.slot,
      groupSize: result.booking?.groupSize,
      totalAmount: result.booking?.totalAmount,
      remainingSeats: result.remainingSeats,
      reason: result.reason,
      criticalAlertTriggered: false,
      matchedKeywords: [],
      bookingId: result.booking?.id,
    };
  }

  // 3. Availability / Inquiry Flow
  const openSummary = store.slots
    .filter((s) => s.status === "open")
    .map((s) => `${s.activityName} ${s.slot}: ${s.capacity - s.booked}/${s.capacity} left`)
    .join("; ");

  return {
    outcome: "inquiry",
    allowed: true,
    activityId: resolvedActivityId ?? undefined,
    activityName: resolvedActivityName,
    reason: `Live availability: ${openSummary}`,
    criticalAlertTriggered: false,
    matchedKeywords: [],
  };
}

export function logPromiseEntry(entry: {
  phone: string;
  customerName: string;
  promiseSummary: string;
  status: PromiseLedgerEntry["status"];
  linkedBookingId?: string;
}): PromiseLedgerEntry {
  const store = getStore();
  const created: PromiseLedgerEntry = {
    id: nextId("PL"),
    timestamp: formatTimeNow(),
    phone: entry.phone,
    customerName: entry.customerName,
    channel: "WhatsApp AI",
    promiseSummary: entry.promiseSummary,
    status: entry.status,
    linkedBookingId: entry.linkedBookingId,
  };
  store.promiseLedger.unshift(created);
  return created;
}

export function approveOwnerItem(params: {
  alertId?: string;
  ledgerId?: string;
  resolution?: "approved" | "called";
}): { ok: boolean; message: string } {
  const store = getStore();
  const resolution = params.resolution ?? "approved";

  if (params.alertId) {
    const alert = store.ownerAlerts.find((a) => a.id === params.alertId);
    if (!alert) return { ok: false, message: "Alert not found." };
    alert.status = resolution;
    return {
      ok: true,
      message:
        resolution === "called"
          ? `Marked ${alert.customerName} as called.`
          : `Approved & resolved alert for ${alert.customerName}.`,
    };
  }

  if (params.ledgerId) {
    const ledger = store.promiseLedger.find((p) => p.id === params.ledgerId);
    if (!ledger) return { ok: false, message: "Ledger entry not found." };
    ledger.status = "approved";

    if (ledger.linkedBookingId) {
      const booking = store.bookings.find((b) => b.id === ledger.linkedBookingId);
      if (booking && booking.status === "reschedule_pending" && booking.proposedSlot) {
        const altSlotState = getSlotState(booking.activityId, booking.proposedSlot);
        if (
          altSlotState &&
          altSlotState.status === "open" &&
          altSlotState.booked + booking.groupSize <= altSlotState.capacity
        ) {
          const oldSlotState = getSlotState(booking.activityId, booking.slot);
          if (oldSlotState) {
            oldSlotState.booked = Math.max(0, oldSlotState.booked - booking.groupSize);
          }
          booking.slot = booking.proposedSlot;
          booking.proposedSlot = undefined;
          booking.status = "confirmed";
          altSlotState.booked += booking.groupSize;
        } else {
          booking.status = "cancelled";
        }
      }
    }
    return { ok: true, message: `Approved promise ${ledger.id} for ${ledger.customerName}.` };
  }

  return { ok: false, message: "Missing alertId or ledgerId." };
}

export function resetStore(): void {
  globalForVantiq.__vantiqStore = createInitialStore();
}

export function getState(): VantiqState {
  const store = getStore();
  const now = Date.now();

  for (const slotState of store.slots) {
    syncSlotGraceState(slotState);
  }

  const activeBookings = store.bookings.filter((b) => b.status === "confirmed");
  const todaysRevenue = activeBookings.reduce((sum, b) => sum + b.totalAmount, 0);
  const confirmedSeats = activeBookings.reduce((sum, b) => sum + b.groupSize, 0);
  const criticalAlerts = store.ownerAlerts.filter((a) => a.status === "open").length;

  return {
    activities: ACTIVITIES,
    slots: store.slots.map((s) => ({
      ...s,
      graceLockUntil: s.graceLockUntil && s.graceLockUntil > now ? s.graceLockUntil : undefined,
    })),
    bookings: store.bookings.map((b) => ({
      ...b,
      graceLockUntil: b.graceLockUntil && b.graceLockUntil > now ? b.graceLockUntil : undefined,
    })),
    customerMemory: { ...store.customerMemory },
    promiseLedger: [...store.promiseLedger],
    ownerAlerts: [...store.ownerAlerts],
    kpis: {
      todaysRevenue,
      confirmedSeats,
      preventedClashes: store.preventedClashes,
      criticalAlerts,
    },
  };
}
