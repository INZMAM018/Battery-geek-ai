# Battery-geek AI — Backend (Simulated IoT Telemetry Engine)

Standalone Python simulator that generates timestamped telemetry every 5 seconds for 5 battery swapping stations (`STN-001` through `STN-005`) and stores readings in Supabase using the existing schema (`public.stations` and `public.telemetry`).

All generated records are explicitly tagged with `data_source = "simulated"`.

> **Note:** `power_status` and `charging_status` are included on the Python `TelemetryReading` model and console logs. Because this module only modifies `backend/` and keeps `supabase/schema.sql` unchanged, Supabase stores the existing schema columns (`status`, `power_kw`, `voltage_v`, `current_a`, `temperature_c`, `soc_pct`, `data_source`, `recorded_at`).

---

## Setup

From the `backend/` folder:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` and add your Supabase credentials:
- `SUPABASE_URL` — `https://<your-project-id>.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY` — your **Secret / `service_role`** key from **Supabase Dashboard → Project Settings → API Keys** *(never commit `backend/.env` and never put this key in `frontend/`)*

---

## Run the Simulator

### 1. Dry run (no database writes)
```powershell
python -m app.simulator.run --dry-run --cycles 2
```

### 2. Stream to Supabase every 5 seconds (Ctrl+C to stop cleanly)
```powershell
python -m app.simulator.run
```

### 3. Inject faults (configurable)
Supported fault scenarios:
- `power_interruption`
- `charger_malfunction`
- `abnormal_temperature`
- `charging_failure`

Example — inject overheating on `STN-002` for 3 cycles:
```powershell
python -m app.simulator.run --inject STN-002:abnormal_temperature --inject-cycles 3
```

You can also inject multiple faults at once:
```powershell
python -m app.simulator.run --inject STN-002:power_interruption --inject STN-004:charging_failure
```

Or enable random faults (e.g., 15% chance per reading):
```powershell
python -m app.simulator.run --fault-probability 0.15
```

---

## Run the Tests

No Supabase or Gemini credentials are required for unit tests:

```powershell
python -m unittest discover -s tests -v
```

---

## Diagnostic & Safe Recovery Agent (FastAPI)

Configure Gemini in `backend/.env` (optional — a safe deterministic fallback is used automatically if `GEMINI_API_KEY` is missing or unavailable):

```env
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.5-flash-lite
CORS_ORIGINS=http://localhost:5173
```

Start the API server:

```powershell
uvicorn app.main:app --reload --port 8000
```

Interactive docs: `http://localhost:8000/docs`

### Endpoints
- `GET /health` — backend health check.
- `POST /api/incidents/{incident_id}/analyze` — loads the incident, station snapshot, historical telemetry, and previous incidents from Supabase; runs Gemini (or deterministic fallback); validates safety & schema; saves structured JSON into `incidents.ai_recommendation`.
- `POST /api/incidents/{incident_id}/transition` — moves an incident through the controlled workflow:
  `DETECTED -> INVESTIGATING -> ESCALATED -> REPAIR_IN_PROGRESS -> VERIFYING -> RESOLVED`
  *(Closing requires non-empty `verification_evidence` from a human/verified actor; an LLM response can never close an incident.)*
