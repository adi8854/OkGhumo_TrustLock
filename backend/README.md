# OkGhumo — Omnichannel AI Booking Agent

An omnichannel AI booking agent prototype integrating into **OkGhumo** (adventure activity operator ERP/CRM) for **The Next Bet × Bucketlistt** hackathon.

## Architecture
1. **Database (`/db/schema.sql`, `/db/seed.sql`)**: PostgreSQL / Supabase schema with atomic slot locks (`holds`), cross-channel identity resolution (`channel_identities`), safety rules, escalations, and Meta CTWA ad campaigns.
2. **Inventory & Guardrail Engine (`/apps/api/inventory.py`)**: Deterministic `check_slots`, `check_eligibility`, atomic `hold_slot` with idempotency, and `release_expired_holds`.
3. **FastAPI + Gemini 2.5 Flash (`/apps/api/main.py`)**: Function-calling AI agent (`gemini-2.5-flash`), human takeover (`ai` ↔ `human`), and live curveball endpoints.
4. **Split-Screen UI (`/apps/web/index.html`)**: Left panel simulates WhatsApp, Instagram DM, and Meta Ad Clicks; right panel is the OkGhumo Operator Desk.

## Setup Instructions

### 1. Database (Supabase or Local PostgreSQL)
1. Open the **Supabase SQL Editor** (or `psql "$DATABASE_URL"`).
2. Run [`db/schema.sql`](db/schema.sql) to create all tables and indexes.
3. Run [`db/seed.sql`](db/seed.sql) to seed operators, activities, 7 days of slots, safety rules, 3 cross-channel customers, and 3 Meta ad campaigns.

### 2. Environment Variables
Copy `.env.example` to `.env` and fill in your credentials:
```bash
cp .env.example .env
```
- `GEMINI_API_KEY`: Your Google Gemini API key.
- `DATABASE_URL`: Your Supabase or local PostgreSQL connection string.

### 3. Install Dependencies & Run Server
Using your existing `.venv`:
```bash
.venv/bin/pip install -r apps/api/requirements.txt
.venv/bin/uvicorn apps.api.main:app --reload --port 8000
```

Open **http://localhost:8000** in your browser to use the Split-Screen Omnichannel Simulator & Operator Desk.
