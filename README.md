# Battery-geek AI

**Problem Statement:** Station Back in Service (5-day hackathon MVP)

Battery-geek AI monitors battery swapping stations, streams simulated telemetry to Supabase, analyzes structured fault evidence with the Gemini API (with a deterministic safe fallback), and guides operators through a verification-gated recovery workflow to bring stations back in service safely.

---

## Architecture

- **Frontend (`frontend/`):** React, Vite, TypeScript, Tailwind CSS, Recharts, `@supabase/supabase-js`
- **Backend (`backend/`):** Python, FastAPI, standalone simulated IoT telemetry engine, Gemini diagnostic & recovery agent
- **Database & Realtime (`supabase/schema.sql`):** Supabase PostgreSQL with Realtime enabled on `stations`, `telemetry`, and `incidents`
- **Docs:** [docs/architecture.md](docs/architecture.md) · [docs/api-contract.md](docs/api-contract.md) · [AGENTS.md](AGENTS.md)

```text
Python Simulator (5 stations, 5s)
        │  data_source = "simulated"
        ▼
Supabase PostgreSQL ──► Supabase Realtime ──► React Dashboard
        │
        ▼
FastAPI Backend (/api/incidents/{id}/analyze, /transition)
        │
        ▼
Gemini API (gemini-3.5-flash-lite) + Safety Validator + Deterministic Fallback
```

> Simulated telemetry is always tagged `data_source = "simulated"` to stay distinct from real hardware data.

---

## Installation

### Prerequisites
- **Git**
- **Node.js (LTS)** with `npm`
- **Python 3.12+** (tested on Python 3.15.2)
- A **Supabase** project with [supabase/schema.sql](supabase/schema.sql) executed in **SQL Editor**
- *(Optional)* A **Gemini API key** (if omitted, the backend automatically uses its deterministic safe fallback)

### 1. Clone the repository
```powershell
git clone https://github.com/INZMAM018/Battery-geek-ai.git
cd Battery-geek-ai
```

### 2. Install frontend dependencies
```powershell
cd frontend
npm install
cd ..
```

### 3. Install backend dependencies
```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
cd ..
```

---

## Environment Variables

Copy the example templates and fill in your real values locally. **Never commit `.env` or `.env.local` files.**

### Frontend (`frontend/.env.local`)
Template: [frontend/.env.example](frontend/.env.example)

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | FastAPI base URL (default: `http://localhost:8000`) |
| `VITE_SUPABASE_URL` | Supabase Project URL (`https://<project-id>.supabase.co`, no trailing `/`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Public Supabase publishable/`anon` key *(legacy `VITE_SUPABASE_ANON_KEY` is also accepted as a fallback)* |

> **Never** place `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` in `frontend/`.

### Backend (`backend/.env`)
Template: [backend/.env.example](backend/.env.example)

| Variable | Description |
| --- | --- |
| `SUPABASE_URL` | Supabase Project URL (no trailing `/`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret / `service_role` key (backend only) |
| `GEMINI_API_KEY` | Gemini API key (optional; triggers deterministic fallback when unset) |
| `GEMINI_MODEL` | Gemini model ID (default: `gemini-3.5-flash-lite`) |
| `CORS_ORIGINS` | Allowed frontend origins, comma-separated (default: `http://localhost:5173`) |
| `SIMULATOR_INTERVAL_SECONDS` | Seconds between simulated batches (default: `5`) |
| `SIMULATOR_FAULT_PROBABILITY` | Random fault probability `0.0–1.0` (default: `0.0`) |
| `SUPABASE_TIMEOUT_SECONDS` | HTTP timeout in seconds (default: `10`) |

---

## Running Frontend

```powershell
cd frontend
npm run dev
```

Open `http://localhost:5173`.

Checks:
```powershell
npm run typecheck
npm run build
```

---

## Running Backend

### Start the FastAPI server
```powershell
cd backend
.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

Interactive API docs: `http://localhost:8000/docs`

Implemented endpoints:
- `GET /health`
- `POST /api/incidents/{incident_id}/analyze` — runs Gemini (or deterministic fallback), enforces safety validation, saves JSON to `incidents.ai_recommendation`, and advances workflow safely (`DETECTED -> INVESTIGATING -> ESCALATED`).
- `POST /api/incidents/{incident_id}/transition` — enforces the controlled workflow (`DETECTED -> INVESTIGATING -> ESCALATED -> REPAIR_IN_PROGRESS -> VERIFYING -> RESOLVED`). Closing requires non-empty `verification_evidence` from a non-LLM actor.

### Run the standalone simulator
```powershell
cd backend
.venv\Scripts\activate
python -m app.simulator.run
```

Press `Ctrl + C` to stop cleanly.

### Run backend unit tests
```powershell
cd backend
.venv\Scripts\python.exe -m unittest discover -s tests -v
```

---

## Demo Instructions

1. **Apply the schema once:** Run [supabase/schema.sql](supabase/schema.sql) in **Supabase → SQL Editor → New snippet**.
2. **Start the simulator (Terminal 1):**
   ```powershell
   cd backend
   .venv\Scripts\activate
   python -m app.simulator.run
   ```
   Inject specific faults (`power_interruption`, `charger_malfunction`, `abnormal_temperature`, `charging_failure`) anytime:
   ```powershell
   python -m app.simulator.run --inject STN-002:abnormal_temperature --inject-cycles 3
   ```
   Or test locally without writing to Supabase:
   ```powershell
   python -m app.simulator.run --dry-run --cycles 2
   ```
3. **Start the FastAPI backend (Terminal 2):**
   ```powershell
   cd backend
   .venv\Scripts\activate
   uvicorn app.main:app --reload --port 8000
   ```
4. **Start the React dashboard (Terminal 3):**
   ```powershell
   cd frontend
   npm run dev
   ```
   Open `http://localhost:5173`. The top bar badge shows **`Supabase Live`**, and station readings update automatically every 5 seconds via Supabase Realtime.
5. **Walk through an incident:**
   - Open the **Incidents** page, select an open incident, and click **Run AI Diagnosis** (calls `POST /api/incidents/{id}/analyze`).
   - Review structured sensor evidence, confidence, non-invasive checks, and escalation status.
   - Step through the controlled recovery workflow: **Begin Repair** (`REPAIR_IN_PROGRESS`) → **Submit for Verification** (`VERIFYING`).
   - Enter real verification evidence, check the confirmation box, and click **Verify & Close Incident** (`RESOLVED`). Direct jumps to `RESOLVED` and LLM-authored closures are blocked (`HTTP 409`).
