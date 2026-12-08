import { upcomingBrief } from "@/lib/upcomingBrief";
import { sendCallPayment, sendWhatsAppTemplate } from "@/lib/callPayment";
import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import {
  escalate_to_human,
  joinWaitlist, confirmWaitlist, releaseReservation,
  type ActivityConfig,
  approveOwnerItem,
  type AgentDecision,
  type CustomerMemoryEntry,
  type ExtractedIntent,
  extractPartySize,
  getOperatorConfig,
  getState,
  handBackToAI,
  lockSlotAtomically,
  logDeskWalkIn,
  logPromiseEntry,
  markHandoffUnavailable,
  normalizeCustomerId,
  normalizeOperatorId,
  type OperatorId,
  type PlatformChannel,
  post_guard,
  pre_guard,
  processAgentDecision,
  recordConversationTurn,
  recordTokenDelivery,
  resetStore,
  respondToHandoff,
  teachFaq,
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
  hasExistingBooking: boolean,
  operatorId: OperatorId
): ExtractedIntent {
  const lower = message.toLowerCase();

  let activity: string | null = null;
  if (operatorId === "ayushman_pune") {
    if (lower.includes("court") || lower.includes("badminton") || lower.includes("shuttle")) {
      activity = "court_hourly";
    }
  } else {
    if (lower.includes("combo") || lower.includes("waterfall") || lower.includes("camp")) {
      activity = "combo";
    } else if (lower.includes("bungee") || lower.includes("jump")) {
      activity = "bungee";
    } else if (lower.includes("raft")) {
      activity = "rafting";
    }
  }

  let slot: string | null = null;
  if (/\b(7\s*am|07:00)\b/i.test(message)) slot = "07:00";
  else if (/\b(8\s*am|08:00)\b/i.test(message)) slot = "08:00";
  else if (/\b(9\s*am|09:00)\b/i.test(message)) slot = "09:00";
  else if (/\b(10\s*am|10:00)\b/i.test(message)) slot = "10:00";
  else if (/\b(12\s*pm|12:00|noon)\b/i.test(message)) slot = "12:00";
  else if (/\b(2\s*pm|14:00)\b/i.test(message)) slot = "14:00";
  else if (/\b(3\s*pm|15:00)\b/i.test(message)) slot = "15:00";
  else if (/\b(6\s*pm|18:00)\b/i.test(message)) slot = "18:00";
  else if (/\b(7\s*pm|19:00)\b/i.test(message)) slot = "19:00";
  else if (/\b(8\s*pm|20:00)\b/i.test(message)) slot = "20:00";

  const ageMatch = message.match(/\b(\d{1,2})\s*(?:yo|yr|yrs|year|years|saal)(?:\s*old)?\b/i);
  const age = ageMatch ? Number(ageMatch[1]) : null;

  const weightMatch = message.match(/\b(\d{2,3})\s*(?:kg|kgs)\b/i);
  const weight = weightMatch ? Number(weightMatch[1]) : null;

  const groupSize = extractPartySize(message);

  const isUpdate =
    hasExistingBooking &&
    /(actually|make it|change|update|increase|add|instead|kar do|kardo|\bse\s+\d+)/i.test(
      message
    );

  let intent: ExtractedIntent["intent"] = "other";
  if (
    /\b(owner|operator|manager|human|real person|speak to|talk to|connect me|baat kar|baat karni)\b/i.test(
      message
    )
  ) {
    intent = "human_handoff";
  } else if (isUpdate) {
    intent = "update_booking";
  } else if (/(book|confirm|reserve|slot|hum\s+\d+|group of\s+\d+|for \d+)/i.test(message)) {
    intent = "book";
  } else if (
    /\b(availab|slots?|timings?|price|cost|rate|how much|can|allow|offer|offers|activities|options|rafting|bungee|combo|court|badminton)\b/i.test(
      message
    )
  ) {
    intent = "inquiry";
  } else if (
    /^(?:hi+|hello+|hey+|namaste|hola|good\s*(?:morning|afternoon|evening)|how are you|sup|yo)\b[!?. ]*$/i.test(
      message.trim()
    )
  ) {
    intent = "greeting";
  }

  return {
    intent,
    activity,
    slot,
    groupSize,
    age,
    weight,
    specialNotes:
      lower.includes("baby") || lower.includes("infant") || lower.includes("baccha")
        ? "infant/child mentioned"
        : null,
  };
}

function fallbackReply(
  decision: AgentDecision,
  name: string,
  memory?: CustomerMemoryEntry
): string {
  const op = getOperatorConfig(decision.operatorId);
  const isEn = decision.preferredLanguage === "en";
  const activitiesList = Object.values(op.activities)
    .filter((a): a is ActivityConfig => Boolean(a))
    .map((a) => `${a.name} (₹${a.price})`)
    .join(", ");

  const prevAiReplies = (memory?.conversationHistory ?? [])
    .filter((t) => t.role === "assistant")
    .map((t) => t.text);
  const lastAiReply = prevAiReplies[prevAiReplies.length - 1] ?? "";

  if (decision.status === "WAITLISTED" || decision.status === "DECLINED") return decision.reason;
  if (decision.ruleFired === "CUSTOMER_CANCELLATION") return decision.reason;
  if (decision.outcome === "guide_held") return decision.reason;
  if (decision.outcome === "language_switch") {
    return decision.reason;
  }
  if (decision.outcome === "human_handoff") {
    return isEn
      ? `Hold on ${name}, connecting you directly to the owner—just give us 20 seconds!`
      : `Ruko ${name}, seedha owner se connect kar raha hoon—bas 20 seconds do!`;
  }
  if (decision.outcome === "greeting") {
    const first = isEn
      ? `Hey ${name === "Guest" ? "there" : name}! Welcome to ${op.name}—looking to book ${Object.values(op.activities)
          .filter((a): a is ActivityConfig => Boolean(a))
          .map((a) => a.name)
          .join(" or ")}?`
      : op.greetingLine;
    if (first === lastAiReply) {
      return isEn
        ? `Ready when you are! Which activity, time slot, and group size should I check for you?`
        : `Haanji, batao kaunsa slot aur kitne log hain—abhi check kar deta hoon!`;
    }
    return first;
  }
  if (decision.outcome === "chat") {
    const candidate = isEn
      ? `We've got ${activitiesList} open today. Tell me your preferred slot and group size and I'll lock it right away!`
      : `Aaj ${activitiesList} open hai! Bas apna slot time aur group size batao, abhi lock kar deta hoon.`;
    if (candidate === lastAiReply) {
      return isEn
        ? `Just drop your preferred time and how many seats you need—I'll check live availability in a second.`
        : `Time aur kitni seats chahiye woh bata do—live slots abhi check karke lock kar doonga.`;
    }
    return candidate;
  }
  if (
    decision.outcome === "offtopic" ||
    decision.outcome === "unclear" ||
    decision.outcome === "prompt_injection" ||
    decision.outcome === "competitor_price_declined" ||
    decision.outcome === "haggling" ||
    decision.outcome === "faq_answered" ||
    decision.outcome === "faq_unknown" ||
    decision.outcome === "values_locked" ||
    decision.outcome === "critical_escalated" ||
    decision.outcome === "weather_rescheduled"
  ) {
    return decision.reason;
  }
  if (decision.outcome === "safety_refused") {
    const alt = decision.suggestedActivity
      ? ` ${decision.suggestedActivity} is available instead.`
      : "";
    return `${decision.reason}${alt}`;
  }
  if (decision.outcome === "slot_full") {
    if (
      decision.remainingSeats &&
      decision.remainingSeats > 0 &&
      decision.remainingSeats <= 3
    ) {
      return isEn
        ? `Only ${decision.remainingSeats} seats left in ${decision.slot}—lock it now before walk-ins take them!`
        : `Sirf ${decision.remainingSeats} seats bachi hain ${decision.slot} mein—abhi lock kar lo warna walk-in le jayega!`;
    }
    const alt = decision.suggestedSlot
      ? isEn
        ? ` ${decision.suggestedSlot} is open—want me to lock that?`
        : ` ${decision.suggestedSlot} khali hai—lock karoon?`
      : "";
    return `${decision.reason}${alt}`;
  }
  if (decision.outcome === "booked" || decision.outcome === "updated") {
    if (
      decision.remainingSeats !== undefined &&
      decision.remainingSeats > 0 &&
      decision.remainingSeats <= 3
    ) {
      return isEn
        ? `Locked in! ${decision.groupSize} seat(s) for ${decision.activityName} at ${decision.slot} (₹${decision.totalAmount?.toLocaleString("en-IN")}). Only ${decision.remainingSeats} left!`
        : `Done! ${decision.groupSize} seat(s) ${decision.activityName} (${decision.slot}) lock ho gayi (₹${decision.totalAmount?.toLocaleString("en-IN")}). Sirf ${decision.remainingSeats} left!`;
    }
    return isEn
      ? `Locked in! ${decision.groupSize} seat(s) for ${decision.activityName} at ${decision.slot} (₹${decision.totalAmount?.toLocaleString("en-IN")})—you're all set!`
      : `Done! ${decision.groupSize} seat(s) ${decision.activityName} (${decision.slot}) ke liye lock kar di hain (₹${decision.totalAmount?.toLocaleString("en-IN")})—gear ready rakho!`;
  }
  if (decision.outcome === "inquiry") {
    return isEn
      ? `Here's what's open right now: ${decision.reason.replace(/^Live availability:\s*/i, "")}. Which slot should I lock?`
      : `Abhi yeh slots open hain: ${decision.reason.replace(/^Live availability:\s*/i, "")}. Kaunsa lock karoon?`;
  }
  return `${decision.reason}`;
}

async function extractWithGemini(
  ai: GoogleGenAI,
  message: string,
  customerContext: string,
  historyText: string,
  operatorId: OperatorId
): Promise<ExtractedIntent> {
  const op = getOperatorConfig(operatorId);
  const actList = Object.values(op.activities)
    .map(
      (a) =>
        a &&
        `- "${a.id}": ${a.name}, ₹${a.price} online (₹${a.walkInPrice} walk-in), slots ${a.slots.join(", ")}`
    )
    .filter(Boolean)
    .join("\n");

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Extract structured booking parameters from this WhatsApp message for "${op.name}".

Activities:
${actList}

Recent chat history:
${historyText || "None"}

Customer context: ${customerContext}
Customer message: "${message}"

Rules:
- Convert times like "12 PM" -> "12:00", "3 PM" -> "15:00", "9 AM" -> "09:00", "7 AM" -> "07:00", "6 PM" -> "18:00", "7 PM" -> "19:00", "8 PM" -> "20:00".
- Understand Hinglish party sizes like "hum 12 hain" -> 12, "group of 15" -> 15, "6 se 9 kar do" -> 9 (with intent="update_booking").
- If customer asks to talk to owner/operator/manager/human, set intent="human_handoff".
- If customer just greets ("hi", "hello"), set intent="greeting".
- If customer asks about offerings, availability, slots, prices, or eligibility, set intent="inquiry".
- Extract age in years if mentioned ("14yo" -> 14, "9 year old daughter" -> 9). Put infant/month mentions in specialNotes.
- Use null if absent.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          intent: {
            type: Type.STRING,
            enum: [
              "book",
              "update_booking",
              "inquiry",
              "human_handoff",
              "greeting",
              "cancel",
              "other",
            ],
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

function buildSystemPrompt(params: {
  operatorId: OperatorId;
  customerName: string;
  memory?: CustomerMemoryEntry;
  recentSlotEvents: string[];
  decision: AgentDecision;
}): string {
  const op = getOperatorConfig(params.operatorId);
  const lang = params.decision.preferredLanguage;
  const memText = params.memory
    ? `name="${params.memory.name}", party_size=${params.memory.partySize ?? "unknown"}, last_activity=${params.memory.lastActivityId ?? "none"}, last_slot=${params.memory.lastSlot ?? "none"}, allowed_prices=${JSON.stringify(params.memory.allowedPrices)}`
    : `name="${params.customerName}", party_size=unknown, last_activity=none`;

  const activitiesCatalog = Object.values(op.activities)
    .filter((a): a is ActivityConfig => Boolean(a))
    .map((a) => `${a.name}: ₹${a.price} (${a.slots.join(", ")})`)
    .join(" | ");

  const eventsText =
    params.recentSlotEvents.length > 0
      ? params.recentSlotEvents.slice(0, 3).join(" | ")
      : "No recent walk-in disruptions.";

  const recentHistory = (params.memory?.conversationHistory ?? [])
    .slice(-6)
    .map((t) => `${t.role.toUpperCase()}: ${t.text}`)
    .join("\n");

  const langRule =
    lang === "en"
      ? "MANDATORY LANGUAGE: Reply strictly in crisp, natural ENGLISH (zero Hindi/Hinglish words)."
      : "MANDATORY LANGUAGE: Reply in natural Hinglish (Zomato × Rishikesh River Guide vibe).";

  return `You are Trip Captain for ${op.name} via OkGhumo on WhatsApp.
VOICE: Sharp, witty Rishikesh river guide (Zomato-style short Hinglish/English, max 2 sentences, zero bullet points, zero "How may I assist you?").
${langRule}

OPERATOR OFFERINGS: ${activitiesCatalog}
LIVE CUSTOMER MEMORY: ${memText}
REAL-TIME SLOT EVENTS: ${eventsText}

LAST 6 MESSAGES OF CONVERSATION HISTORY (NEVER repeat the same reply twice):
${recentHistory || "No prior turns."}

STRICT STYLE & GUARDRAIL RULES:
- MAX 2 short sentences. Zero bullet points, zero "Certainly!", zero "How may I assist you?".
- NEVER quote any price not in allowed_prices or Ground-Truth Decision JSON.
- NEVER dump raw slot lists unless decision.outcome is "inquiry".
- If decision.outcome is "language_switch": confirm the switch naturally in the new language and invite their booking.
- If decision.outcome is "chat": respond naturally and conversationally to what the customer just said without repeating previous turns.
- ${params.decision.isZeroHumorCase ? "STRICT RULE: ZERO humor, ZERO emojis, ZERO slang (no 'bhai'/'boss') — this is a medical, injury, pregnancy, refund, or safety/tampering refusal case. Be clear, direct, and respectful." : "Keep the tone sharp, warm, and crisp."}
- Strictly obey the Ground-Truth Decision JSON; never confirm blocked/escalated bookings.`;
}

async function generateReplyWithGemini(
  ai: GoogleGenAI,
  params: {
    operatorId: OperatorId;
    customerName: string;
    message: string;
    memory?: CustomerMemoryEntry;
    recentSlotEvents: string[];
    decision: AgentDecision;
  }
): Promise<string> {
  const systemInstruction = buildSystemPrompt(params);
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `${systemInstruction}

Customer Message: "${params.message}"
Ground-Truth Decision JSON: ${JSON.stringify(params.decision)}

Reply in max 2 short sentences strictly following the language and decision:`,
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error("Gemini returned empty text");
  }
  return text;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const operatorId = normalizeOperatorId(searchParams.get("operatorId"));
  return NextResponse.json(getState(operatorId));
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action : "";
    const operatorId = normalizeOperatorId(
      typeof body.operatorId === "string" ? body.operatorId : null
    );

    if (["join_waitlist", "confirm_waitlist", "cancel_reservation", "simulate_release"].includes(action)) {
      const phone = String(body.phone ?? "");
      const id = String(body.id ?? "");
      if (!id || (!phone && action !== "simulate_release"))
        return NextResponse.json({ ok: false, message: "Reservation and customer details are required." }, { status: 400 });
      const result = action === "join_waitlist" ? joinWaitlist(operatorId, phone, id)
        : action === "confirm_waitlist" ? confirmWaitlist(operatorId, phone, id)
        : releaseReservation(operatorId, id, action === "simulate_release" ? undefined : phone);
      return NextResponse.json({ ...result, state: getState(operatorId) }, { status: result.ok ? 200 : 409 });
    }
    if (action === "send_owner_brief") {
      const brief = upcomingBrief(getState(operatorId), Date.now());
      if (!brief || brief.key !== body.slotKey) return NextResponse.json({ ok: false, message: "The next slot has changed. Review the updated brief." });
      const owner = process.env["WHATSAPP_OWNER_" + operatorId.toUpperCase()];
      const template = process.env.TWILIO_OWNER_BRIEF_CONTENT_SID;
      if (!owner || !template) return NextResponse.json({ ok: true, message: "Demo preview · Owner WhatsApp brief prepared. Delivery is not configured." });
      const manifest = brief.guests.map(g => `${g.name} · ${g.pax} pax · ${g.channel}${g.notes ? " · " + g.notes : ""}`).join(" | ");
      const sent = await sendWhatsAppTemplate(owner, template, { 1: brief.title, 2: manifest, 3: String(brief.paid), 4: String(brief.collect) });
      return NextResponse.json({ ok: sent, message: sent ? "Brief sent to owner WhatsApp." : "WhatsApp could not accept the brief." });
    }
    if (action === "chat") {
      const message = typeof body.message === "string" ? body.message.trim() : "";
      const phone = typeof body.phone === "string" ? body.phone.trim() : "+91-98765-43210";
      const name = typeof body.name === "string" ? body.name.trim() : "Guest";
      const adContext = typeof body.adContext === "string" ? body.adContext.trim() : "";
      const voiceCall = body.channel === "call";
      const channel: PlatformChannel = voiceCall ? "Call" :
        body.channel === "Instagram" ||
        body.channel === "Ad Click" ||
        body.channel === "Call" ||
        body.channel === "Desk"
          ? body.channel
          : "WhatsApp";

      if (!message) {
        return NextResponse.json(
          { ok: false, error: "Message is required." },
          { status: 400 }
        );
      }

      const preState = getState(operatorId);
      const customerId = normalizeCustomerId(phone);
      const memory = preState.customerMemory[customerId];

      // 1. Top-level Human Takeover Lock check via pre_guard
      const earlyGuard = pre_guard(phone, name, message, channel, operatorId);
      if (earlyGuard.status === "silent") {
        recordConversationTurn(phone, "user", message, operatorId);
        const silentDecision: AgentDecision = {
          outcome: "silent",
          allowed: false,
          mode: "human",
          preferredLanguage: memory?.preferredLanguage ?? "hinglish",
          operatorId,
          customerId,
          ruleFired: "HUMAN_TAKEOVER_LOCK",
          discountIntent: false,
          isZeroHumorCase: false,
          reason: earlyGuard.reason ?? "Human takeover lock active.",
          criticalAlertTriggered: false,
          matchedKeywords: [],
        };
        return NextResponse.json({
          ok: true,
          silent: true,
          mode: "human",
          reply: null,
          decision: silentDecision,
          state: getState(operatorId),
        });
      }

      const existingBooking = preState.bookings.find(
        (b) => b.customerId === customerId && b.status === "confirmed"
      );
      const customerContext = existingBooking
        ? `Active booking: ${existingBooking.activityName} (${existingBooking.activityId}) at ${existingBooking.slot} for ${existingBooking.groupSize}.${adContext ? ` ${adContext}` : ""}`
        : memory
          ? `Known customer (${memory.name}), channel=${channel}, preferredLanguage=${memory.preferredLanguage}, party_size=${memory.partySize ?? "none"}, last_activity=${memory.lastActivityId ?? "none"}${adContext ? `. ${adContext}` : ""}`
          : `New customer on ${channel} with no active booking.${adContext ? ` ${adContext}` : ""}`;

      const historyText = (memory?.conversationHistory ?? [])
        .slice(-6)
        .map((t) => `${t.role}: ${t.text}`)
        .join("\n");

      const ai = getGeminiClient();
      let extracted: ExtractedIntent;
      let usedFallback = false;

      if (ai) {
        try {
          extracted = await extractWithGemini(
            ai,
            message,
            customerContext,
            historyText,
            operatorId
          );
        } catch (err) {
          console.error("[VantiQ Gemini Extract Error]", err);
          extracted = fallbackExtract(message, Boolean(existingBooking), operatorId);
          usedFallback = true;
        }
      } else {
        console.error("[VantiQ Gemini Error] GEMINI_API_KEY is missing or empty.");
        extracted = fallbackExtract(message, Boolean(existingBooking), operatorId);
        usedFallback = true;
      }

      const decision = await processAgentDecision(extracted, {
        phone,
        name,
        rawMessage: message,
        voiceCall,
        callId: typeof body.callId === "string" ? body.callId : undefined,
        channel,
        operatorId,
      }, true);

      if (voiceCall && decision.mode !== "human" && ["values_locked", "safety_refused"].includes(decision.outcome)) {
        escalate_to_human({ phone, name, reason: decision.reason, messageExcerpt: message,
          triggerKeywords: decision.matchedKeywords, channel, operatorId });
        decision.mode = "human";
      }
      const held = voiceCall && !decision.reusedHold && decision.outcome === "held" ? decision.softHold : undefined;
      const payment = held ? await sendCallPayment(held, phone, body.demo === true) : undefined;
      if (held && payment) {
        if (decision.holdId) recordTokenDelivery(operatorId, decision.holdId, payment.status);
        const status = payment.status === "sent" ? "Token sent to WhatsApp" : payment.status === "simulated" ? "Demo token link" : "WhatsApp unavailable";
        const [hour, minute] = held.slot.split(":");
        const time = (Number(hour) % 12 || 12) + ":" + minute + (Number(hour) < 12 ? " AM" : " PM");
        logPromiseEntry({ phone, customerName: name, channel, status: "confirmed",
          promiseSummary: `Held via Call · ${held.partySize} Pax · ${time} · ₹${held.tokenPerHead}/head · ${status}` }, operatorId);
      }
      if (decision.outcome === "silent") {
        recordConversationTurn(phone, "user", message, operatorId);
        return NextResponse.json({
          ok: true,
          silent: true,
          mode: "human",
          reply: null,
          decision,
          state: getState(operatorId),
        });
      }

      // Record user turn before generating reply so history is fresh
      recordConversationTurn(phone, "user", message, operatorId);

      const postDecisionState = getState(operatorId);
      const updatedMem = postDecisionState.customerMemory[customerId];
      let rawReply: string;
      const bypassGeminiForDeterministic =
        Boolean(decision.status) || voiceCall || decision.ruleFired === "CUSTOMER_CANCELLATION" ||
        decision.outcome === "guide_held" ||
        decision.outcome === "prompt_injection" ||
        decision.outcome === "values_locked" ||
        decision.outcome === "faq_unknown" ||
        decision.outcome === "faq_answered" ||
        decision.outcome === "weather_rescheduled";

      if (ai && !usedFallback && !bypassGeminiForDeterministic) {
        try {
          rawReply = await generateReplyWithGemini(ai, {
            operatorId,
            customerName: name,
            message,
            memory: updatedMem,
            recentSlotEvents: postDecisionState.recentSlotEvents,
            decision,
          });
        } catch (err) {
          console.error("[VantiQ Gemini Reply Error]", err);
          rawReply = fallbackReply(decision, name, updatedMem);
          usedFallback = true;
        }
      } else {
        rawReply = fallbackReply(decision, name, updatedMem);
      }

      const { safeReply } = post_guard(rawReply, phone, decision, operatorId);
      recordConversationTurn(phone, "assistant", safeReply, operatorId);

      const shouldLogLedger =
        decision.outcome === "booked" ||
        decision.outcome === "updated" ||
        decision.outcome === "critical_escalated" ||
        decision.outcome === "safety_refused" ||
        decision.outcome === "values_locked" ||
        decision.outcome === "faq_unknown" ||
        decision.outcome === "slot_full";

      if (shouldLogLedger) {
        const ledgerStatus =
          decision.outcome === "booked" || decision.outcome === "updated"
            ? "confirmed"
            : decision.outcome === "critical_escalated" ||
                decision.outcome === "faq_unknown"
              ? "pending_owner_approval"
              : "blocked";

        logPromiseEntry(
          {
            phone,
            customerName: name,
            promiseSummary: safeReply,
            status: ledgerStatus,
            channel,
            linkedBookingId: decision.bookingId,
          },
          operatorId
        );
      }

      return NextResponse.json({
        ok: true,
        silent: false,
        mode: decision.mode,
        preferredLanguage: decision.preferredLanguage,
        reply: safeReply,
        payment,
        status: decision.status, position: decision.position,
        waitlistOffer: decision.waitlistOffer,
        softHold: decision.softHold,
        decision,
        extracted,
        usedFallback,
        state: getState(operatorId),
      });
    }

    if (action === "teach_faq") {
      const unknownId = typeof body.unknownId === "string" ? body.unknownId : undefined;
      const question = typeof body.question === "string" ? body.question : undefined;
      const answer = String(body.answer ?? "");
      const res = teachFaq(operatorId, { unknownId, question, answer });
      return NextResponse.json({ ...res, state: getState(operatorId) });
    }

    if (action === "hold") {
      const phone = String(body.phone ?? "+91-98765-43210");
      const name = String(body.name ?? "Guest");
      const activity = typeof body.activity === "string" ? body.activity : null;
      const slot = typeof body.slot === "string" ? body.slot : null;
      const seats = Number(body.seats ?? 1);
      const res = await lockSlotAtomically({ phone, name, activity, slot, pax: seats, channel: "WhatsApp", operatorId });
      return NextResponse.json({ ...res, state: getState(operatorId) });
    }

    if (action === "hand_back_ai") {
      const target = String(body.customerId ?? body.phone ?? "");
      const res = handBackToAI(target, operatorId);
      return NextResponse.json({ ...res, state: getState(operatorId) });
    }

    if (action === "walkin") {
      const activityId = String(body.activityId ?? "");
      const slot = String(body.slot ?? "");
      const groupSize = Number(body.groupSize ?? 1);
      const res = logDeskWalkIn(activityId, slot, groupSize, undefined, operatorId);
      return NextResponse.json({ ...res, state: getState(operatorId) });
    }

    if (action === "grace_timer") {
      const bookingId = String(body.bookingId ?? "");
      const res = toggleGraceTimer(bookingId, operatorId);
      return NextResponse.json({ ...res, state: getState(operatorId) });
    }

    if (action === "river_rise") {
      const slot = typeof body.slot === "string" ? body.slot : "15:00";
      const res = triggerRiverRiseCancel(slot, operatorId);
      return NextResponse.json({ ...res, state: getState(operatorId) });
    }

    if (action === "approve_alert") {
      const alertId = typeof body.alertId === "string" ? body.alertId : undefined;
      const ledgerId = typeof body.ledgerId === "string" ? body.ledgerId : undefined;
      const resolution = body.resolution === "called" ? "called" : "approved";
      const res = approveOwnerItem({ alertId, ledgerId, resolution }, operatorId);
      return NextResponse.json({ ...res, state: getState(operatorId) });
    }

    if (action === "handoff_reply") {
      const handoffId = String(body.handoffId ?? "");
      const replyText = String(body.reply ?? "");
      const res = respondToHandoff(handoffId, replyText, operatorId);
      return NextResponse.json({ ...res, state: getState(operatorId) });
    }

    if (action === "handoff_timeout") {
      const handoffId = String(body.handoffId ?? "");
      const res = markHandoffUnavailable(handoffId, operatorId);
      return NextResponse.json({ ...res, state: getState(operatorId) });
    }

    if (action === "reset") {
      resetStore(operatorId);
      return NextResponse.json({
        ok: true,
        message: `Reset ${getOperatorConfig(operatorId).name} demo state.`,
        state: getState(operatorId),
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
