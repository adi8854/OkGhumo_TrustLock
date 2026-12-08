import { getState, OPERATORS, simulateSlotRush, type OperatorId } from "@/lib/rulesEngine";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Expected a JSON object." }, { status: 400 });
  }
  const { operatorId, slotTime, activity, totalRequests = 500 } = body;
  if (typeof operatorId !== "string" || !Object.hasOwn(OPERATORS, operatorId) || typeof slotTime !== "string" ||
      !Number.isInteger(totalRequests) || totalRequests < 1 || totalRequests > 1000) {
    return Response.json({ error: "Choose a valid operator, slot and 1–1000 requests." }, { status: 400 });
  }
  const state = getState(operatorId as OperatorId);
  const slot = state.slots.find(s => s.slot === slotTime && (activity === undefined || activity === s.activityId));
  if (!slot || slot.status !== "open") {
    return Response.json({ error: "This slot is unavailable." }, { status: 400 });
  }
  try {
    return Response.json(await simulateSlotRush(state.operatorId, slot, totalRequests));
  } catch {
    return Response.json({ error: "The simulator could not verify the slot totals." }, { status: 500 });
  }
}
