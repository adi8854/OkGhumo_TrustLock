import { POST as agentTurn } from "../agent/route";
import { normalizeOperatorId } from "@/lib/operators";

type Fields = Record<string, unknown>;
function fields(value: unknown): Fields {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Fields : {};
}
function string(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

// A retried tool call must not count as another owner request, hold or payment.
const completed = new Map<string, { until: number; result: Promise<string> }>();
const tails = new Map<string, Promise<unknown>>();
function once(session: string, id: string, run: () => Promise<string>) {
  const now = Date.now();
  for (const [key, value] of completed) if (value.until <= now) completed.delete(key);
  const key = JSON.stringify([session, id]);
  const prior = completed.get(key);
  if (prior) return prior.result;
  const result = (tails.get(session) ?? Promise.resolve()).then(run).catch(() =>
    "The booking desk could not verify the request. Please try again.");
  completed.set(key, { until: now + 60 * 60_000, result });
  tails.set(session, result);
  void result.then(() => { if (tails.get(session) === result) tails.delete(session); });
  return result;
}

export async function POST(req: Request) {
  const payload = await req.json().catch(() => null);
  if (!payload || typeof payload !== "object") return Response.json({ error: "Expected a JSON webhook." }, { status: 400 });
  const message = fields(payload.message);
  if (message.type !== "tool-calls") return Response.json({ ok: true });

  const call = fields(message.call);
  const variables = { ...fields(fields(message.artifact).variableValues),
    ...fields(fields(call.assistantOverrides).variableValues) };
  const rawCalls = Array.isArray(message.toolCallList) && message.toolCallList.length ? message.toolCallList :
    Array.isArray(message.toolWithToolCallList) ? message.toolWithToolCallList.map(item => fields(item).toolCall) : [];
  const results: { toolCallId: string; result: string }[] = [];
  for (const raw of rawCalls) {
    const tool = fields(raw);
    const id = string(tool.id);
    if (!id) return Response.json({ error: "Missing tool call ID." }, { status: 400 });
    const fn = fields(tool.function);
    let args = fn.arguments;
    if (typeof args === "string") {
      try { args = JSON.parse(args); } catch { args = null; }
    }
    const params = fields(args);
    const text = string(params.customerMessage);
    if (fn.name !== "trustlock_booking_engine" || !text) {
      results.push({ toolCallId: id, result: fn.name !== "trustlock_booking_engine" ? "Unknown booking tool." : "Please repeat your booking request." });
      continue;
    }
    const operatorId = normalizeOperatorId(string(params.operatorId) || string(variables.operatorId));
    const callId = string(call.id) || string(variables.sessionId) || id;
    const phone = string(variables.contact) || string(fields(call.customer).number) || "vapi-" + callId;
    const result = await once(JSON.stringify([operatorId, callId]), id, async () => {
      const response = await agentTurn(new Request(req.url, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "chat", channel: "call", operatorId, callId,
          phone, name: "Phone caller", message: text }),
      }));
      const turn = await response.json();
      if (!response.ok || !turn.ok) throw new Error("Agent unavailable");
      if (turn.silent) return "Human manager takeover is active. Remain silent.";
      if (turn.mode === "human") return (turn.reply || "Escalated to Human Manager.") + " Pause automated replies for manager takeover.";
      const payment = turn.payment?.status === "sent" ? " Your UPI token link was sent to WhatsApp." : "";
      return String(turn.reply || turn.decision.reason) + payment;
    });
    results.push({ toolCallId: id, result });
  }
  return Response.json({ results });
}
