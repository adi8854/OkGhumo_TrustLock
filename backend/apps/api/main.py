"""FastAPI Backend + Gemini 2.5 Flash AI Booking Agent for OkGhumo."""

import asyncio
import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Optional

from dotenv import find_dotenv, load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from apps.api.inventory import (
    check_eligibility,
    check_slots,
    get_conn,
    hold_slot,
    release_expired_holds,
)

load_dotenv(find_dotenv())

GEMINI_MODEL = "gemini-3.5-flash-lite"
WEB_INDEX_PATH = Path(__file__).resolve().parent.parent / "web" / "index.html"


async def _hold_expiration_loop():
    """Background worker that releases expired 15-minute slot holds every 30s."""
    while True:
        try:
            release_expired_holds()
        except Exception as exc:  # pragma: no cover
            print(f"[hold_expiration_loop] error: {exc}")
        await asyncio.sleep(30)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    task = asyncio.create_task(_hold_expiration_loop())
    yield
    task.cancel()


app = FastAPI(title="OkGhumo Omnichannel AI Booking Agent", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------
class EligibilityRequest(BaseModel):
    activity_id: int
    participants: list[dict[str, Any]]


class HoldRequest(BaseModel):
    slot_id: int
    party_size: int
    participants: list[dict[str, Any]]
    idempotency_key: str
    customer_id: int = 1


class EscalationRequest(BaseModel):
    conversation_id: int
    customer_id: int
    reason: str


class TakeoverRequest(BaseModel):
    mode: str = Field(..., pattern="^(ai|human)$")


class HumanReplyRequest(BaseModel):
    content: str


class IncomingMessageRequest(BaseModel):
    channel: str = Field(..., pattern="^(whatsapp|instagram)$")
    handle_or_phone: str
    content: str
    ctwa_clid: Optional[str] = None
    customer_name: Optional[str] = None


class CapacityPatchRequest(BaseModel):
    remaining: Optional[int] = None
    status: Optional[str] = Field(None, pattern="^(open|closed|weather_cancelled)$")


# ---------------------------------------------------------------------------
# Helper Functions (DB & Gemini Agent)
# ---------------------------------------------------------------------------
def _resolve_customer_and_conversation(
    channel: str,
    handle_or_phone: str,
    ctwa_clid: Optional[str] = None,
    customer_name: Optional[str] = None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Resolve channel_identities -> unified customer_id, and fetch/create conversation."""
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT c.id, c.full_name, c.notes
            FROM channel_identities ci
            JOIN customers c ON c.id = ci.customer_id
            WHERE ci.handle_or_phone = %s
            """,
            (handle_or_phone,),
        )
        customer = cur.fetchone()

        if not customer:
            cur.execute(
                "INSERT INTO customers (full_name, notes) VALUES (%s, %s) RETURNING id, full_name, notes",
                (customer_name or f"Guest ({handle_or_phone})", "New omnichannel traveler"),
            )
            customer = cur.fetchone()
            cur.execute(
                "INSERT INTO channel_identities (customer_id, channel, handle_or_phone) VALUES (%s, %s, %s)",
                (customer["id"], channel, handle_or_phone),
            )

        ad_context: dict[str, Any] = {}
        if ctwa_clid:
            cur.execute(
                """
                SELECT ac.ctwa_clid, ac.campaign_name, ac.offer_text, ac.target_activity_id,
                       a.name AS activity_name, o.name AS operator_name
                FROM ad_campaigns ac
                JOIN activities a ON a.id = ac.target_activity_id
                JOIN operators o ON o.id = ac.operator_id
                WHERE ac.ctwa_clid = %s
                """,
                (ctwa_clid,),
            )
            ad_row = cur.fetchone()
            if ad_row:
                ad_context = dict(ad_row)

        cur.execute(
            """
            SELECT * FROM conversations
            WHERE customer_id = %s
            ORDER BY updated_at DESC
            LIMIT 1
            """,
            (customer["id"],),
        )
        convo = cur.fetchone()

        if not convo:
            cur.execute(
                """
                INSERT INTO conversations (customer_id, channel, mode, state, ad_context)
                VALUES (%s, %s, 'ai', '{}'::jsonb, %s::jsonb)
                RETURNING *
                """,
                (customer["id"], channel, json.dumps(ad_context)),
            )
            convo = cur.fetchone()
        else:
            # Update channel to latest active channel & merge ad_context if provided
            if ad_context:
                cur.execute(
                    """
                    UPDATE conversations
                    SET channel = %s, ad_context = %s::jsonb, updated_at = NOW()
                    WHERE id = %s
                    RETURNING *
                    """,
                    (channel, json.dumps(ad_context), convo["id"]),
                )
            else:
                cur.execute(
                    """
                    UPDATE conversations
                    SET channel = %s, updated_at = NOW()
                    WHERE id = %s
                    RETURNING *
                    """,
                    (channel, convo["id"]),
                )
            convo = cur.fetchone()

        conn.commit()
        return dict(customer), dict(convo)


def _create_escalation_db(conversation_id: int, customer_id: int, reason: str) -> dict[str, Any]:
    """Insert an open escalation record."""
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO escalations (conversation_id, customer_id, reason, status)
            VALUES (%s, %s, %s, 'open')
            RETURNING id, conversation_id, customer_id, reason, status, created_at
            """,
            (conversation_id, customer_id, reason),
        )
        row = cur.fetchone()
        conn.commit()
        return {
            "escalation_id": row["id"],
            "status": row["status"],
            "reason": row["reason"],
        }


def _run_gemini_agent(
    customer: dict[str, Any],
    convo: dict[str, Any],
    user_message: str,
) -> str:
    """Run Gemini 2.5 Flash with strict function calling for OkGhumo booking."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        return (
            "Namaste! GEMINI_API_KEY is not configured in .env yet. "
            "Please add it so I can check live slots and book your adventure!"
        )

    client = genai.Client(api_key=api_key)

    # Fetch recent conversation history (cross-channel!)
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT sender, content
            FROM messages
            WHERE conversation_id = %s
            ORDER BY created_at DESC
            LIMIT 12
            """,
            (convo["id"],),
        )
        history_rows = list(reversed(cur.fetchall()))

        cur.execute(
            """
            SELECT a.id, a.name, a.base_price, o.name AS operator_name, o.city
            FROM activities a
            JOIN operators o ON o.id = a.operator_id
            ORDER BY a.id
            """
        )
        catalog = [dict(r) for r in cur.fetchall()]

    # Define the 4 allowed tools
    def tool_check_slots(
        activity_id: int,
        date: str,
        party_size: int,
        time_window: Optional[str] = None,
    ) -> dict[str, Any]:
        """Check open slots for an activity on a YYYY-MM-DD date."""
        slots = check_slots(activity_id, date, party_size, time_window)
        return {"slots": slots}

    def tool_check_eligibility(
        activity_id: int,
        participants: list[dict[str, Any]],
    ) -> dict[str, Any]:
        """Check age, weight_kg, and health_flags against safety rules."""
        return check_eligibility(activity_id, participants)

    def tool_hold_slot(
        slot_id: int,
        party_size: int,
        participants: list[dict[str, Any]],
        idempotency_key: str,
    ) -> dict[str, Any]:
        """Lock a slot for 15 minutes and generate a UPI payment link."""
        return hold_slot(
            slot_id=slot_id,
            party_size=party_size,
            participants=participants,
            idempotency_key=idempotency_key,
            customer_id=customer["id"],
        )

    def tool_create_escalation(reason: str) -> dict[str, Any]:
        """Escalate to a human operator for medical flags, custom group discounts, or edge cases."""
        return _create_escalation_db(convo["id"], customer["id"], reason)

    system_instruction = f"""You are OkGhumo AI, a friendly, concise adventure-booking assistant for Indian adventure operators.
Reply in natural Hinglish or English matching the traveler's tone.
Customer: {customer['full_name']} (ID: {customer['id']}, Notes: {customer.get('notes', '')})
Active Channel: {convo['channel']}
Ad Context: {json.dumps(convo.get('ad_context') or {})}
Activity Catalog: {json.dumps(catalog)}

Rules:
1. NEVER invent slot availability, prices, or safety rules—always call `tool_check_slots` and `tool_check_eligibility`.
2. Before calling `tool_hold_slot`, you MUST collect participant age(s), weight_kg, and any health_flags, and run `tool_check_eligibility`.
3. If `requires_human` is True or a traveler asks for custom group discounts (>6 people) or special medical clearance, call `tool_create_escalation` and inform the traveler an operator will assist shortly.
4. Keep replies short, helpful, and formatted cleanly for WhatsApp/Instagram DM."""

    history_text = "\n".join(f"{r['sender']}: {r['content']}" for r in history_rows)
    prompt = f"Recent conversation:\n{history_text}\n\nLatest customer message: {user_message}"

    response = client.models.generate_content(
        model=GEMINI_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            tools=[
                tool_check_slots,
                tool_check_eligibility,
                tool_hold_slot,
                tool_create_escalation,
            ],
            temperature=0.3,
        ),
    )
    return response.text or "Got it! Let me check that for you."


# ---------------------------------------------------------------------------
# API Endpoints
# ---------------------------------------------------------------------------
@app.get("/")
def serve_frontend():
    """Serve the split-screen Omnichannel Simulator + Operator Desk."""
    if WEB_INDEX_PATH.exists():
        return FileResponse(WEB_INDEX_PATH)
    return {"message": "OkGhumo API is running. Frontend not found at /apps/web/index.html."}


@app.get("/slots")
def api_get_slots(
    operator_id: Optional[int] = None,
    activity_id: Optional[int] = None,
    date: Optional[str] = None,
):
    """Filter slots by operator, activity, or date."""
    query = """
        SELECT s.id, s.activity_id, a.name AS activity_name, a.operator_id,
               o.name AS operator_name, a.base_price,
               s.slot_date::text AS slot_date, s.start_time::text AS start_time,
               s.capacity, s.remaining, s.status
        FROM slots s
        JOIN activities a ON a.id = s.activity_id
        JOIN operators o ON o.id = a.operator_id
        WHERE 1=1
    """
    params: list[Any] = []
    if operator_id is not None:
        query += " AND a.operator_id = %s"
        params.append(operator_id)
    if activity_id is not None:
        query += " AND s.activity_id = %s"
        params.append(activity_id)
    if date is not None:
        query += " AND s.slot_date = %s::date"
        params.append(date)

    query += " ORDER BY s.slot_date ASC, s.start_time ASC LIMIT 100"

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(query, params)
        return {"slots": [dict(r) for r in cur.fetchall()]}


@app.post("/eligibility")
def api_check_eligibility(req: EligibilityRequest):
    """Run deterministic safety checks."""
    return check_eligibility(req.activity_id, req.participants)


@app.post("/holds")
def api_create_hold(req: HoldRequest):
    """Create atomic 15-min slot lock + mock UPI/Razorpay payment link."""
    return hold_slot(
        slot_id=req.slot_id,
        party_size=req.party_size,
        participants=req.participants,
        idempotency_key=req.idempotency_key,
        customer_id=req.customer_id,
    )


@app.post("/escalations")
def api_create_escalation(req: EscalationRequest):
    """Create an open escalation."""
    return _create_escalation_db(req.conversation_id, req.customer_id, req.reason)


@app.post("/conversations/{conversation_id}/takeover")
def api_takeover(conversation_id: int, req: TakeoverRequest):
    """Switch conversation mode between 'ai' and 'human'."""
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            UPDATE conversations
            SET mode = %s, updated_at = NOW()
            WHERE id = %s
            RETURNING id, mode
            """,
            (req.mode, conversation_id),
        )
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Conversation not found")
        conn.commit()
        return dict(row)


@app.post("/conversations/{conversation_id}/reply")
def api_human_reply(conversation_id: int, req: HumanReplyRequest):
    """Allow human operator to send a direct reply in human takeover mode."""
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            "INSERT INTO messages (conversation_id, sender, content) VALUES (%s, 'human_agent', %s) RETURNING id, created_at",
            (conversation_id, req.content),
        )
        msg = cur.fetchone()
        cur.execute("UPDATE conversations SET updated_at = NOW() WHERE id = %s", (conversation_id,))
        conn.commit()
        return {"ok": True, "message_id": msg["id"], "sender": "human_agent", "content": req.content}


@app.post("/messages")
def api_incoming_message(req: IncomingMessageRequest):
    """Incoming omnichannel message handler."""
    customer, convo = _resolve_customer_and_conversation(
        channel=req.channel,
        handle_or_phone=req.handle_or_phone,
        ctwa_clid=req.ctwa_clid,
        customer_name=req.customer_name,
    )

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            "INSERT INTO messages (conversation_id, sender, content) VALUES (%s, 'customer', %s) RETURNING id",
            (convo["id"], req.content),
        )
        conn.commit()

    ai_reply: Optional[str] = None
    if convo["mode"] == "ai":
        ai_reply = _run_gemini_agent(customer, convo, req.content)
        with get_conn() as conn, conn.cursor() as cur:
            cur.execute(
                "INSERT INTO messages (conversation_id, sender, content) VALUES (%s, 'ai', %s)",
                (convo["id"], ai_reply),
            )
            cur.execute("UPDATE conversations SET updated_at = NOW() WHERE id = %s", (convo["id"],))
            conn.commit()

    return {
        "customer_id": customer["id"],
        "customer_name": customer["full_name"],
        "conversation_id": convo["id"],
        "mode": convo["mode"],
        "reply": ai_reply,
    }


@app.patch("/slots/{slot_id}/capacity")
def api_patch_slot_capacity(slot_id: int, req: CapacityPatchRequest):
    """Admin endpoint for live mid-chat curveball testing (e.g., drop seats to 0 or weather cancel)."""
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT * FROM slots WHERE id = %s", (slot_id,))
        slot = cur.fetchone()
        if not slot:
            raise HTTPException(status_code=404, detail="Slot not found")

        new_remaining = req.remaining if req.remaining is not None else slot["remaining"]
        new_status = req.status if req.status is not None else slot["status"]

        cur.execute(
            """
            UPDATE slots
            SET remaining = GREATEST(0, LEAST(capacity, %s)), status = %s
            WHERE id = %s
            RETURNING id, remaining, status
            """,
            (new_remaining, new_status, slot_id),
        )
        updated = dict(cur.fetchone())

        affected_bookings = 0
        if new_status == "weather_cancelled":
            cur.execute(
                """
                UPDATE bookings
                SET status = 'weather_affected'
                WHERE slot_id = %s AND status = 'confirmed'
                """,
                (slot_id,),
            )
            affected_bookings = cur.rowcount

        conn.commit()
        return {**updated, "affected_bookings": affected_bookings}


@app.get("/dashboard")
def api_dashboard():
    """Return live operators, slots, conversations, active holds, and open escalations."""
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT * FROM operators ORDER BY id")
        operators = [dict(r) for r in cur.fetchall()]

        cur.execute(
            """
            SELECT s.id, s.activity_id, a.name AS activity_name, a.operator_id,
                   a.base_price, s.slot_date::text AS slot_date, s.start_time::text AS start_time,
                   s.capacity, s.remaining, s.status
            FROM slots s
            JOIN activities a ON a.id = s.activity_id
            WHERE s.slot_date >= CURRENT_DATE
            ORDER BY s.slot_date ASC, s.start_time ASC
            LIMIT 40
            """
        )
        slots = [dict(r) for r in cur.fetchall()]

        cur.execute(
            """
            SELECT c.id, c.customer_id, cu.full_name AS customer_name, c.channel, c.mode,
                   c.ad_context, c.updated_at
            FROM conversations c
            JOIN customers cu ON cu.id = c.customer_id
            ORDER BY c.updated_at DESC
            LIMIT 20
            """
        )
        conversations = [dict(r) for r in cur.fetchall()]

        for conv in conversations:
            cur.execute(
                """
                SELECT id, sender, content, created_at
                FROM messages
                WHERE conversation_id = %s
                ORDER BY created_at ASC
                """,
                (conv["id"],),
            )
            conv["messages"] = [dict(m) for m in cur.fetchall()]

        cur.execute(
            """
            SELECT h.id, h.slot_id, h.customer_id, h.party_size, h.amount_due, h.expires_at, h.status
            FROM holds h
            WHERE h.status = 'active'
            ORDER BY h.expires_at ASC
            """
        )
        active_holds = [dict(r) for r in cur.fetchall()]

        cur.execute(
            """
            SELECT e.id, e.conversation_id, e.customer_id, cu.full_name AS customer_name,
                   e.reason, e.status, e.created_at
            FROM escalations e
            JOIN customers cu ON cu.id = e.customer_id
            WHERE e.status = 'open'
            ORDER BY e.created_at DESC
            """
        )
        open_escalations = [dict(r) for r in cur.fetchall()]

        return {
            "operators": operators,
            "slots": slots,
            "conversations": conversations,
            "active_holds": active_holds,
            "open_escalations": open_escalations,
        }
