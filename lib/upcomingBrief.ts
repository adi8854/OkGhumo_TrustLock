import type { VantiqState } from "./rulesEngine";
export function upcomingBrief(state: VantiqState, now: number) {
  // Slots in this store are a daily schedule in India, without calendar dates.
  const local = new Date(now + 330 * 60_000);
  const second = local.getUTCHours() * 3600 + local.getUTCMinutes() * 60 + local.getUTCSeconds();
  const next = state.slots.filter(s => s.status === "open").map(slot => {
    const [hour, minute] = slot.slot.split(":").map(Number);
    const until = (hour * 3600 + minute * 60 - second + 86400) % 86400;
    const bookings = state.bookings.filter(b => b.status === "confirmed" && b.slot === slot.slot && b.activityId === slot.activityId);
    return { slot, until, bookings };
  }).filter(s => s.bookings.length).sort((a, b) => a.until - b.until)[0];
  if (!next) return null;
  const { slot, bookings } = next;
  const guests = bookings.map(b => {
    const memory = state.customerMemory[b.customerId];
    const flags = [b.specialNotes, memory?.mode === "human" && "Manager handling",
      memory?.lockedSafetyFacts && "Safety review", b.graceLockUntil && "Grace window"].filter(Boolean);
    return { id: b.id, name: b.name, pax: b.groupSize,
      channel: b.source === "desk_walkin" ? "Walk-in" : b.channel === "Desk" ? "Web" : b.channel === "Instagram" ? "IG" : b.channel,
      notes: flags.join(" · ") };
  });
  const pax = guests.reduce((sum, g) => sum + g.pax, 0);
  const rafts = slot.seatsPerRaft ? Math.ceil(pax / slot.seatsPerRaft) : 0;
  const [hour, minute] = slot.slot.split(":");
  const time = (Number(hour) % 12 || 12) + ":" + minute + (Number(hour) < 12 ? " AM" : " PM");
  const title = time + " · " + slot.activityName + (rafts ? ` · ${rafts} Raft${rafts > 1 ? "s" : ""} / ${rafts} Guide${rafts > 1 ? "s" : ""}` : "");
  const paid = bookings.reduce((sum, b) => sum + Math.min(b.totalAmount, b.tokenPaid ?? 0), 0);
  const collect = bookings.reduce((sum, b) => sum + b.totalAmount, 0) - paid;
  return { key: slot.key, title, guests, paid, collect, due: next.until <= 300 };
}

