"""Inventory & Guardrail Engine for OkGhumo Omnichannel AI Booking Agent."""

import json
import os
from datetime import datetime, timedelta, timezone
from typing import Any

import psycopg2
from dotenv import find_dotenv, load_dotenv
from psycopg2.extras import RealDictCursor

load_dotenv(find_dotenv())


def get_conn():
    """Return a new PostgreSQL connection using DATABASE_URL."""
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise RuntimeError("DATABASE_URL is not set in environment or .env")
    return psycopg2.connect(database_url, cursor_factory=RealDictCursor)


def check_slots(
    activity_id: int,
    date: str,
    party_size: int,
    time_window: str | None = None,
) -> list[dict[str, Any]]:
    """Return open slots for an activity on a date with remaining >= party_size."""
    query = """
        SELECT s.id, s.activity_id, a.name AS activity_name, a.base_price,
               s.slot_date::text AS slot_date, s.start_time::text AS start_time,
               s.capacity, s.remaining, s.status
        FROM slots s
        JOIN activities a ON a.id = s.activity_id
        WHERE s.activity_id = %s
          AND s.slot_date = %s::date
          AND s.status = 'open'
          AND s.remaining >= %s
    """
    params: list[Any] = [activity_id, date, party_size]

    if time_window == "morning":
        query += " AND s.start_time < '12:00:00'::time"
    elif time_window == "afternoon":
        query += " AND s.start_time >= '12:00:00'::time AND s.start_time < '16:00:00'::time"
    elif time_window == "evening":
        query += " AND s.start_time >= '16:00:00'::time"

    query += " ORDER BY s.start_time ASC"

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(query, params)
        return [dict(row) for row in cur.fetchall()]


def check_eligibility(
    activity_id: int,
    participants: list[dict[str, Any]],
) -> dict[str, Any]:
    """Validate every participant's age, weight, and health flags against safety_rules."""
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """
            SELECT sr.*, a.operator_id, a.name AS activity_name
            FROM safety_rules sr
            JOIN activities a ON a.id = sr.activity_id
            WHERE sr.activity_id = %s
            """,
            (activity_id,),
        )
        rule = cur.fetchone()
        if not rule:
            return {
                "eligible": False,
                "failed_rules": [f"No safety rules found for activity_id={activity_id}"],
                "alternative_activity_ids": [],
                "requires_human": True,
            }

        failed_rules: list[str] = []
        requires_human = False
        blocked_flags = set(rule["blocked_health_flags"] or [])

        for idx, p in enumerate(participants, start=1):
            name = p.get("name") or f"Participant {idx}"
            age = p.get("age")
            weight = p.get("weight_kg")
            health_flags = p.get("health_flags") or []

            if health_flags:
                requires_human = True

            if age is not None:
                if age < rule["min_age"] or age > rule["max_age"]:
                    failed_rules.append(
                        f"{name}: age {age} outside allowed range {rule['min_age']}-{rule['max_age']} yrs"
                    )

            if weight is not None:
                if weight < rule["min_weight_kg"] or weight > rule["max_weight_kg"]:
                    failed_rules.append(
                        f"{name}: weight {weight} kg outside allowed range {rule['min_weight_kg']}-{rule['max_weight_kg']} kg"
                    )

            matched_flags = [f for f in health_flags if f in blocked_flags]
            if matched_flags:
                failed_rules.append(
                    f"{name}: blocked health condition(s): {', '.join(matched_flags)}"
                )

        alternative_activity_ids: list[int] = []
        if failed_rules:
            cur.execute(
                """
                SELECT a.id
                FROM activities a
                JOIN safety_rules sr ON sr.activity_id = a.id
                WHERE a.operator_id = %s AND a.id <> %s
                ORDER BY sr.min_age ASC, a.id ASC
                """,
                (rule["operator_id"], activity_id),
            )
            alternative_activity_ids = [row["id"] for row in cur.fetchall()]

        return {
            "eligible": len(failed_rules) == 0,
            "failed_rules": failed_rules,
            "alternative_activity_ids": alternative_activity_ids,
            "requires_human": requires_human,
        }


def _get_next_open_slots(cur, activity_id: int, party_size: int) -> list[dict[str, Any]]:
    """Fetch up to 3 upcoming open slots for fallback suggestions."""
    cur.execute(
        """
        SELECT id, slot_date::text AS slot_date, start_time::text AS start_time, remaining
        FROM slots
        WHERE activity_id = %s AND status = 'open' AND remaining >= %s AND slot_date >= CURRENT_DATE
        ORDER BY slot_date ASC, start_time ASC
        LIMIT 3
        """,
        (activity_id, party_size),
    )
    return [dict(r) for r in cur.fetchall()]


def hold_slot(
    slot_id: int,
    party_size: int,
    participants: list[dict[str, Any]],
    idempotency_key: str,
    customer_id: int = 1,
) -> dict[str, Any]:
    """Atomically lock a slot for 15 minutes after server-side eligibility validation."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            # 1. Idempotency check
            cur.execute(
                """
                SELECT id AS hold_id, expires_at, amount_due, status
                FROM holds
                WHERE idempotency_key = %s
                """,
                (idempotency_key,),
            )
            existing = cur.fetchone()
            if existing:
                return {
                    "ok": True,
                    "hold_id": existing["hold_id"],
                    "expires_at": existing["expires_at"].isoformat(),
                    "amount_due": existing["amount_due"],
                    "payment_link": f"https://pay.okghumo.in/upi/hold_{existing['hold_id']}",
                    "idempotent_replay": True,
                }

            # 2. Fetch slot & activity info
            cur.execute(
                """
                SELECT s.id, s.activity_id, s.remaining, s.status, a.base_price
                FROM slots s
                JOIN activities a ON a.id = s.activity_id
                WHERE s.id = %s
                """,
                (slot_id,),
            )
            slot = cur.fetchone()
            if not slot:
                return {"ok": False, "error": "SLOT_NOT_FOUND", "next_slots": []}

            # 3. Re-validate eligibility server-side
            eligibility = check_eligibility(slot["activity_id"], participants)
            if not eligibility["eligible"]:
                return {
                    "ok": False,
                    "error": "INELIGIBLE",
                    "failed_rules": eligibility["failed_rules"],
                    "alternative_activity_ids": eligibility["alternative_activity_ids"],
                    "requires_human": eligibility["requires_human"],
                    "next_slots": [],
                }

            if slot["status"] != "open":
                return {
                    "ok": False,
                    "error": "SLOT_CLOSED",
                    "next_slots": _get_next_open_slots(cur, slot["activity_id"], party_size),
                }

            # 4. Atomic decrement
            cur.execute(
                """
                UPDATE slots
                SET remaining = remaining - %s
                WHERE id = %s AND remaining >= %s AND status = 'open'
                RETURNING remaining
                """,
                (party_size, slot_id, party_size),
            )
            updated = cur.fetchone()
            if not updated:
                conn.rollback()
                return {
                    "ok": False,
                    "error": "SLOT_FULL",
                    "next_slots": _get_next_open_slots(cur, slot["activity_id"], party_size),
                }

            # 5. Insert 15-minute hold
            expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
            amount_due = int(slot["base_price"]) * party_size
            cur.execute(
                """
                INSERT INTO holds (slot_id, customer_id, party_size, participants, amount_due, expires_at, status, idempotency_key)
                VALUES (%s, %s, %s, %s::jsonb, %s, %s, 'active', %s)
                RETURNING id
                """,
                (
                    slot_id,
                    customer_id,
                    party_size,
                    json.dumps(participants),
                    amount_due,
                    expires_at,
                    idempotency_key,
                ),
            )
            hold_id = cur.fetchone()["id"]
            conn.commit()

            return {
                "ok": True,
                "hold_id": hold_id,
                "expires_at": expires_at.isoformat(),
                "amount_due": amount_due,
                "payment_link": f"https://pay.okghumo.in/upi/hold_{hold_id}",
                "remaining_after_hold": updated["remaining"],
            }


def release_expired_holds() -> int:
    """Expire overdue active holds and atomically restore slots.remaining."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                WITH expired AS (
                    UPDATE holds
                    SET status = 'expired'
                    WHERE status = 'active' AND expires_at < NOW()
                    RETURNING id, slot_id, party_size
                ),
                restored AS (
                    UPDATE slots s
                    SET remaining = LEAST(s.capacity, s.remaining + e.total_party)
                    FROM (
                        SELECT slot_id, SUM(party_size) AS total_party
                        FROM expired
                        GROUP BY slot_id
                    ) e
                    WHERE s.id = e.slot_id
                )
                SELECT COUNT(*) AS cnt FROM expired
                """
            )
            row = cur.fetchone()
            conn.commit()
            return int(row["cnt"]) if row else 0
