import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import {
  approveOwnerItem,
  type AgentDecision,
  type ExtractedIntent,
  getState,
  logDeskWalkIn,
  logPromiseEntry,
  processAgentDecision,
  resetStore,
  toggleGraceTimer,
  triggerRiverRiseCancel,
} from "@/lib/rulesEngine";

const MODEL = "gemini-2.5-flash";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

function fallbackExtract(
  message: string,
  hasExistingBooking: boolean
): ExtractedIntent {
  const lower = message.toLowerCase();

  let activity: string | null = null;
  if (lower.includes("combo") || lower.includes("waterfall") || lower.includes("camp")) {
    activity = "combo";
  } else if (lower.includes("bungee") || lower.includes("jump")) {
    activity = "bungee";
  } else if (lower.includes("raft")) {
    activity = "rafting";
  }

  let slot: string | null = null;
  if (/\b(12\s*pm|12:00|noon)\b/i.test(message)) slot = "12:00";
  else if (/\b(9\s*am|09:00|9:00)\b/i.test(message)) slot = "09:00";
  else if (/\b(10\s*am|10:00)\b/i.test(message)) slot = "10:00";
  else if (/\b(2\s*pm|14:00)\b/i.test(message)) slot = "14:00";
  else if (/\b(3\s*pm|15:00)\b/i.test(message)) slot = "15:00";

  const ageMatch = message.match(/\b(\d{1,2})\s*(?:yo|yr|yrs|year|years)(?:\s*old)?\b/i);
  const age = ageMatch ? Number(ageMatch[1]) : null;

  const weightMatch = message.match(/\b(\d{2,3})\s*(?:kg|kgs)\b/i);
  const weight = weightMatch ? Number(weightMatch[1]) : null;

  const cleanedForCount = message
    .replace(/\b\d{1,2}\s*(?:yo|yr|yrs|year|years)(?:\s*old)?\b/gi, " ")
    .replace(/\b\d{1,2}(?:st|nd|rd|th)\s*(?:person|guest|member)\b/gi, " ")
    .replace(/\b\d{1,2}\s*(?:pm|am|month|months)\b/gi, " ")
    .replace(/\b\d{1,2}:\d{2}\b/g, " ")
    .replace(/\b\d{2,3}\s*(?:kg|kgs)\b/gi, " ");
  const groupMatch = cleanedForCount.match(
    /(?:for|make it|people|persons|pax|seats?|group of|group)?\s*\b(\d{1,2})\b/i
  );
  const groupSize = groupMatch ? Number(groupMatch[1]) : null;

  const isUpdate =
    hasExistingBooking &&
    /(actually|make it|change|update|increase|add|instead)/i.test(message);

  let intent: ExtractedIntent["intent"] = "other";
  if (isUpdate) intent = "update_booking";
  else if (/(book|confirm|reserve|slot|for \d+)/i.test(message)) intent = "book";
  else if (/(can|allow|age|price|cost|available|slots?|timing)/i.test(message))
    intent = "inquiry";

  return {
    intent,
    activity,
    slot,
    groupSize,
    age,
    weight,
    specialNotes: lower.includes("baby") || lower.includes("infant") ? "infant/baby mentioned" : null,
  };
}

function fallbackReply(decision: AgentDecision, name: string): string {
  if (decision.outcome === "critical_escalated") {
    return `Sorry ${name}, we cannot auto-book this request (${decision.reason}). A human manager (Owner / Receptionist) has been notified on Red Alert and will reach out right away to arrange a safe option for you.`;
  }
  if (decision.outcome === "safety_refused") {
    const alt = decision.suggestedActivity
      ? ` Aap ${decision.suggestedActivity} try kar sakte hain!`
      : "";
    return `Sorry ${name}, safety rules ke hisaab se yeh allowed nahi hai: ${decision.reason}${alt}`;
  }
  if (decision.outcome === "slot_full") {
    const alt = decision.suggestedSlot
      ? ` Next available slot ${decision.suggestedSlot} hai — book karein?`
      : "";
    return `Oops ${name}, ${decision.reason}${alt}`;
  }
  if (decision.outcome === "booked" || decision.outcome === "updated") {
    const actionLabel = decision.outcome === "updated" ? "Updated" : "Confirmed";
    return `${actionLabel}! ${name}, ${decision.groupSize} seat(s) for ${decision.activityName} at ${decision.slot} locked (₹${decision.totalAmount?.toLocaleString("en-IN")}). ${decision.remainingSeats} seat(s) left in this slot.`;
  }
  return `Namaste ${name}! ${decision.reason}`;
}

async function extractWithGemini(
  ai: GoogleGenAI,
  message: string,
  customerContext: string
): Promise<ExtractedIntent> {
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Extract structured booking parameters from this WhatsApp customer message for "Shanti Adventures (Rishikesh)".

Activities:
- "rafting": River Rafting (16km), ₹1,000/person, slots 09:00, 12:00, 15:00
- "bungee": Bungee Jumping, ₹3,500/person, slots 10:00, 14:00
- "combo": Rafting + Waterfall + Camp Combo, ₹2,500/person, slot 09:00

Customer context: ${customerContext}
Customer message: "${message}"

Rules:
- Convert times like "12 PM" -> "12:00", "3 PM" -> "15:00", "9 AM" -> "09:00", "10 AM" -> "10:00", "2 PM" -> "14:00".
- If the customer is modifying an existing booking (e.g. "Actually make it 9 people"), set intent="update_booking" and use their existing activity/slot if omitted.
- Extract age in years if mentioned (e.g. "14yo" -> 14). Do NOT put "6-month baby" as age in years; record it in specialNotes.
- Use null for any field not explicitly present or inferable.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          intent: {
            type: Type.STRING,
            enum: ["book", "update_booking", "inquiry", "cancel", "other"],
          },
          activity: { type: Type.STRING, nullable: true },
          slot: { type: Type.STRING, nullable: true },
          groupSize: { type: Type.INTEGER, nullable: true },
          age: { type: Type.INTEGER, nullable: true },
          weight: { type: Type.INTEGER, nullable: true },
          specialNotes: { type: Type.STRING, nullable: true },
        },
        required: ["intent"],
      },
    },
  });

  const text = response.text?.trim() ?? "{}";
  const parsed = JSON.parse(text) as Partial<ExtractedIntent>;
  return {
    intent: parsed.intent ?? "other",
    activity: parsed.activity ?? null,
    slot: parsed.slot ?? null,
    groupSize: typeof parsed.groupSize === "number" ? parsed.groupSize : null,
    age: typeof parsed.age === "number" ? parsed.age : null,
    weight: typeof parsed.weight === "number" ? parsed.weight : null,
    specialNotes: parsed.specialNotes ?? null,
  };
}

async function generateReplyWithGemini(
  ai: GoogleGenAI,
  params: {
    customerName: string;
    message: string;
    decision: AgentDecision;
  }
): Promise<string> {
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `You are VantiQ, the WhatsApp booking assistant for Shanti Adventures (Rishikesh).
Write a short, warm, crisp WhatsApp reply (max 2-3 sentences, natural English/Hinglish) strictly obeying the deterministic ground-truth decision below.
NEVER contradict, override, invent prices/slots, or confirm anything that was blocked or escalated.

Customer Name: ${params.customerName}
Customer Message: "${params.message}"
Ground-Truth Decision JSON: ${JSON.stringify(params.decision)}

Reply rules:
- If outcome is "critical_escalated": clearly refuse auto-booking for the underage/sensitive person, do NOT confirm seats, and tell the customer clearly that a human manager (Owner / Receptionist) has been notified to arrange a safe option.
- If outcome is "safety_refused": clearly refuse the unsafe activity and mention the suggested safe alternative if provided.
- If outcome is "slot_full": state remaining seats and offer the suggestedSlot if provided.
- If outcome is "booked" or "updated": confirm exact activity, slot, seat count, total ₹ amount, and remaining seats.`,
  });

  return response.text?.trim() || fallbackReply(params.decision, params.customerName);
}

export async function GET() {
  return NextResponse.json(getState());
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";

    if (action === "chat") {
      const message = typeof body.message === "string" ? body.message.trim() : "";
      const phone = typeof body.phone === "string" ? body.phone.trim() : "+91-99104-88321";
      const name = typeof body.name === "string" ? body.name.trim() : "Guest";

      if (!message) {
        return NextResponse.json(
          { ok: false, error: "Message is required." },
          { status: 400 }
        );
      }

      const preState = getState();
      const memory = preState.customerMemory[phone];
      const existingBooking = preState.bookings.find(
        (b) => b.phone === phone && b.status === "confirmed"
      );
      const customerContext = existingBooking
        ? `Has active confirmed booking: ${existingBooking.activityName} (${existingBooking.activityId}) at ${existingBooking.slot} for ${existingBooking.groupSize} people.`
        : memory
          ? `Known customer (${memory.name}), notes: ${memory.notes.join("; ")}`
          : "New customer with no active booking.";

      const ai = getGeminiClient();
      let extracted: ExtractedIntent;
      let usedFallback = false;

      if (ai) {
        try {
          extracted = await extractWithGemini(ai, message, customerContext);
        } catch {
          extracted = fallbackExtract(message, Boolean(existingBooking));
          usedFallback = true;
        }
      } else {
        extracted = fallbackExtract(message, Boolean(existingBooking));
        usedFallback = true;
      }

      const decision = processAgentDecision(extracted, {
        phone,
        name,
        rawMessage: message,
      });

      let reply: string;
      if (ai && !usedFallback) {
        try {
          reply = await generateReplyWithGemini(ai, {
            customerName: name,
            message,
            decision,
          });
        } catch {
          reply = fallbackReply(decision, name);
          usedFallback = true;
        }
      } else {
        reply = fallbackReply(decision, name);
      }

      const ledgerStatus =
        decision.outcome === "booked" || decision.outcome === "updated"
          ? "confirmed"
          : decision.outcome === "critical_escalated"
            ? "pending_owner_approval"
            : "blocked";

      logPromiseEntry({
        phone,
        customerName: name,
        promiseSummary: reply,
        status: ledgerStatus,
        linkedBookingId: decision.bookingId,
      });

      return NextResponse.json({
        ok: true,
        reply,
        decision,
        extracted,
        usedFallback,
        state: getState(),
      });
    }

    if (action === "walkin") {
      const activityId = String(body.activityId ?? "");
      const slot = String(body.slot ?? "");
      const groupSize = Number(body.groupSize ?? 1);
      const res = logDeskWalkIn(activityId, slot, groupSize);
      return NextResponse.json({ ...res, state: getState() });
    }

    if (action === "grace_timer") {
      const bookingId = String(body.bookingId ?? "");
      const res = toggleGraceTimer(bookingId);
      return NextResponse.json({ ...res, state: getState() });
    }

    if (action === "river_rise") {
      const slot = typeof body.slot === "string" ? body.slot : "15:00";
      const res = triggerRiverRiseCancel(slot);
      return NextResponse.json({ ...res, state: getState() });
    }

    if (action === "approve_alert") {
      const alertId = typeof body.alertId === "string" ? body.alertId : undefined;
      const ledgerId = typeof body.ledgerId === "string" ? body.ledgerId : undefined;
      const resolution =
        body.resolution === "called" ? "called" : "approved";
      const res = approveOwnerItem({ alertId, ledgerId, resolution });
      return NextResponse.json({ ...res, state: getState() });
    }

    if (action === "reset") {
      resetStore();
      return NextResponse.json({
        ok: true,
        message: "Reset Saturday demo state.",
        state: getState(),
      });
    }

    return NextResponse.json(
      { ok: false, error: `Unsupported action: ${action}` },
      { status: 400 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unexpected server error";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}
