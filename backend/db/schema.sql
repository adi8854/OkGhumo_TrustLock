-- OkGhumo Omnichannel AI Booking Agent - PostgreSQL / Supabase Schema
-- Run this directly in Supabase SQL Editor or psql.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Operators
CREATE TABLE IF NOT EXISTS operators (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    phone TEXT NOT NULL
);

-- 2. Activities
CREATE TABLE IF NOT EXISTS activities (
    id SERIAL PRIMARY KEY,
    operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    base_price INTEGER NOT NULL CHECK (base_price >= 0),
    duration_mins INTEGER NOT NULL CHECK (duration_mins > 0)
);
CREATE INDEX IF NOT EXISTS idx_activities_operator ON activities(operator_id);

-- 3. Safety Rules
CREATE TABLE IF NOT EXISTS safety_rules (
    id SERIAL PRIMARY KEY,
    activity_id INTEGER NOT NULL UNIQUE REFERENCES activities(id) ON DELETE CASCADE,
    min_age INTEGER NOT NULL DEFAULT 0,
    max_age INTEGER NOT NULL DEFAULT 99,
    min_weight_kg INTEGER NOT NULL DEFAULT 0,
    max_weight_kg INTEGER NOT NULL DEFAULT 200,
    blocked_health_flags TEXT[] NOT NULL DEFAULT '{}',
    rule_text TEXT NOT NULL
);

-- 4. Slots
CREATE TABLE IF NOT EXISTS slots (
    id SERIAL PRIMARY KEY,
    activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
    slot_date DATE NOT NULL,
    start_time TIME NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity >= 0),
    remaining INTEGER NOT NULL CHECK (remaining >= 0 AND remaining <= capacity),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'weather_cancelled'))
);
CREATE INDEX IF NOT EXISTS idx_slots_activity_date ON slots(activity_id, slot_date, status);

-- 5. Customers
CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    full_name TEXT NOT NULL,
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Channel Identities (Cross-channel memory: links WhatsApp + Instagram to one customer_id)
CREATE TABLE IF NOT EXISTS channel_identities (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'instagram')),
    handle_or_phone TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_channel_identities_customer ON channel_identities(customer_id);

-- 7. Holds (Atomic 15-minute slot locks)
CREATE TABLE IF NOT EXISTS holds (
    id SERIAL PRIMARY KEY,
    slot_id INTEGER NOT NULL REFERENCES slots(id) ON DELETE CASCADE,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    party_size INTEGER NOT NULL CHECK (party_size > 0),
    participants JSONB NOT NULL DEFAULT '[]'::jsonb,
    amount_due INTEGER NOT NULL CHECK (amount_due >= 0),
    expires_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'converted', 'expired')),
    idempotency_key TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_holds_status_expires ON holds(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_holds_slot ON holds(slot_id);

-- 8. Bookings
CREATE TABLE IF NOT EXISTS bookings (
    id SERIAL PRIMARY KEY,
    hold_id INTEGER REFERENCES holds(id) ON DELETE SET NULL,
    slot_id INTEGER NOT NULL REFERENCES slots(id) ON DELETE CASCADE,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    party_size INTEGER NOT NULL CHECK (party_size > 0),
    total_paid INTEGER NOT NULL CHECK (total_paid >= 0),
    ctwa_clid TEXT,
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled', 'weather_affected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bookings_slot ON bookings(slot_id);

-- 9. Conversations
CREATE TABLE IF NOT EXISTS conversations (
    id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'instagram')),
    mode TEXT NOT NULL DEFAULT 'ai' CHECK (mode IN ('ai', 'human')),
    state JSONB NOT NULL DEFAULT '{}'::jsonb,
    ad_context JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_conversations_customer ON conversations(customer_id, updated_at DESC);

-- 10. Messages
CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender TEXT NOT NULL CHECK (sender IN ('customer', 'ai', 'human_agent')),
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at ASC);

-- 11. Escalations
CREATE TABLE IF NOT EXISTS escalations (
    id SERIAL PRIMARY KEY,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_escalations_status ON escalations(status, created_at DESC);

-- 12. Ad Campaigns (Meta Click-to-WhatsApp / IG Ad attribution)
CREATE TABLE IF NOT EXISTS ad_campaigns (
    id SERIAL PRIMARY KEY,
    operator_id INTEGER NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
    ctwa_clid TEXT NOT NULL UNIQUE,
    campaign_name TEXT NOT NULL,
    offer_text TEXT NOT NULL,
    target_activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE
);
