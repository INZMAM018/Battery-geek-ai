# Battery-geek AI — Architecture

**Problem Statement:** Station Back in Service  
**Scope:** 5-day hackathon MVP

Battery-geek AI monitors battery stations, detects telemetry anomalies, opens and tracks incidents, and uses the Gemini API to analyze structured fault evidence and recommend safe recovery actions so operators can return stations to service quickly.

---

## High-Level Architecture

```mermaid
flowchart LR
    SIM["Python Simulator (backend/app/simulator)"] --> DET["Detection Engine (backend/app/detection)"]
    DET --> SVC["Backend Services (backend/app/services)"]
    SVC --> DB[("Supabase PostgreSQL")]
    SVC --> AI["Gemini API (backend/app/agent)"]
    AI --> SVC
    DB --> API["FastAPI Endpoints (backend/app/api)"]
    API --> UI["React Dashboard (frontend/)"]
    DB --> RT["Supabase Realtime"]
    RT --> UI
```

## End-to-End Data Flow

1. **Telemetry Generation:** The Python simulator generates station telemetry marked explicitly as simulated data (distinct from real hardware readings).
2. **Anomaly Detection:** The Python detection engine inspects incoming telemetry and flags abnormal conditions as structured fault evidence.
3. **Persistence:** Backend services write stations, telemetry, anomalies/incidents, technician assignments, and recovery recommendations to Supabase PostgreSQL (defined in `supabase/schema.sql`).
4. **AI Fault Analysis:** When an incident needs diagnosis, the agent module sends structured fault evidence to the Gemini API and returns a safe recovery recommendation.
5. **API Access:** FastAPI exposes documented REST endpoints (to be specified in `docs/api-contract.md`) for querying station state, incidents, analytics, and performing recovery/assignment actions.
6. **Live UI & Updates:** The React frontend fetches data from FastAPI and subscribes to Supabase Realtime for live updates, presenting monitoring charts (Recharts) and incident workflows.

---

## Repository Structure

```text
battery-geek-ai/
├── frontend/                  # Existing — Developer 1
│   ├── src/
│   │   ├── components/        # charts/, layout/, ui/
│   │   ├── pages/             # Overview, Stations, Incidents, Technicians, Analytics
│   │   ├── hooks/             # Reusable state/filter hooks
│   │   ├── lib/               # API/Supabase clients, formatters, temporary demo data
│   │   └── types/             # Shared TypeScript interfaces
│   ├── public/
│   └── package.json
│
├── backend/                   # Planned — Developer 2
│   ├── app/
│   │   ├── main.py            # FastAPI app entrypoint & router registration
│   │   ├── api/               # HTTP route handlers
│   │   ├── simulator/         # Simulated station telemetry generator
│   │   ├── detection/         # Anomaly detection rules & fault evidence builder
│   │   ├── agent/             # Gemini API fault analysis & safe recovery recommendations
│   │   ├── services/          # Business logic & Supabase data access
│   │   └── models/            # Request/response & domain schemas
│   ├── requirements.txt       # Python dependencies
│   └── .env.example           # Example environment variables (no real keys)
│
├── supabase/                  # Planned — Shared
│   └── schema.sql             # PostgreSQL schema & Realtime setup
│
├── docs/
│   ├── architecture.md        # This file
│   └── api-contract.md        # Planned — REST endpoint documentation
│
├── AGENTS.md                  # Project rules and team boundaries
├── .gitignore                 # Planned — Ignore secrets, venv, node_modules, build artifacts
└── README.md                  # Existing — Repo overview & run instructions
```

---

## Module Responsibilities

### Frontend (`frontend/` — Developer 1)

| Path | Responsibility |
| --- | --- |
| `src/components/layout/` | App shell, sidebar navigation, and top bar (`AppShell`, `Sidebar`, `TopBar`). |
| `src/components/ui/` | Reusable display primitives (`Card`, `Badge`, `StatCard`, `StatusBadges`, `PageHeader`, `DemoDataBanner`). |
| `src/components/charts/` | Recharts visualizations (`TelemetryLineChart`, `IncidentTrendChart`, `UtilizationBarChart`, `ChartTooltip`). |
| `src/pages/` | Core MVP views: `OverviewPage`, `StationsPage`, `IncidentsPage`, `TechniciansPage`, and `AnalyticsPage`. |
| `src/hooks/` | Reusable React hooks (e.g., `useDashboardFilters`). |
| `src/lib/` | Formatting helpers, future API/Supabase clients, and temporary demo data (clearly marked with `DemoDataBanner` until live data is connected). |
| `src/types/` | TypeScript types mirroring the backend API contract and database schema. |

### Backend (`backend/` — Developer 2)

| Path | Responsibility |
| --- | --- |
| `app/main.py` | Creates the FastAPI app, configures middleware (such as CORS), and registers API routers. |
| `app/api/` | Defines REST endpoints, validates inputs, calls services, and returns structured responses. Every endpoint must be documented in `docs/api-contract.md`. |
| `app/simulator/` | Generates realistic station telemetry with explicit source metadata (e.g., simulated vs. hardware) so demo streams are never confused with real hardware. |
| `app/detection/` | Evaluates telemetry against straightforward anomaly checks and produces structured fault evidence for incidents. |
| `app/agent/` | Calls the Gemini API using structured fault evidence (never raw secrets or unverified assumptions) and produces safe, human-reviewable recovery recommendations. |
| `app/services/` | Coordinates database reads/writes with Supabase, incident lifecycle updates, technician assignment, and orchestration between simulator, detection, and agent modules. |
| `app/models/` | Pydantic/domain models for telemetry, stations, incidents, technicians, and API payloads. |
| `requirements.txt` | Minimal list of Python packages required for the backend MVP. |
| `.env.example` | Documents required environment variables (e.g., Supabase URL/key, Gemini API key) without exposing real secrets. |

### Shared Database & Docs

| Path | Responsibility |
| --- | --- |
| `supabase/schema.sql` | Single source of truth for PostgreSQL tables, relationships, constraints, data-source indicators (simulated vs. hardware), and Supabase Realtime publications. |
| `docs/architecture.md` | High-level system architecture, data flow, module responsibilities, and team ownership. |
| `docs/api-contract.md` | Endpoint-by-endpoint contract (method, path, request/response shapes, errors) shared by frontend and backend. |

---

## Ownership & Collaboration Boundaries

| Developer | Owns | Shared / Coordinate First |
| --- | --- | --- |
| Developer 1 | `frontend/` | `supabase/schema.sql`, `docs/api-contract.md` |
| Developer 2 | `backend/` | `supabase/schema.sql`, `docs/api-contract.md` |

- Neither developer modifies the other's folder without agreement.
- Schema changes in `supabase/schema.sql` and endpoint changes in `docs/api-contract.md` are coordinated so both sides stay aligned.

---

## Data Provenance & Security

- **Simulated vs. real hardware data:** Simulated telemetry generated by `backend/app/simulator/` must be explicitly labeled at storage, API, and UI layers.
- **No fake live readings:** The dashboard must never present hardcoded numbers as live station readings. While temporary demo data is used in `frontend/src/lib/demoData.ts`, it stays labeled by `DemoDataBanner`.
- **Secrets management:** Gemini API keys and Supabase credentials live only in local `.env` files (ignored by Git). Only variable names/placeholders belong in `backend/.env.example`.

---

## 5-Day MVP Guardrails

**In scope:**
- Simulated telemetry stream clearly marked as simulated.
- Rule-based / beginner-friendly anomaly detection producing structured fault evidence.
- Incident tracking (status updates, technician assignment) backed by Supabase.
- Gemini API analysis returning safe recovery recommendations.
- FastAPI REST API documented in `docs/api-contract.md`.
- React + Recharts monitoring dashboard with Supabase Realtime updates.

**Out of scope (for this hackathon MVP):**
- Real hardware firmware/MQTT integration (beyond keeping the data source field ready).
- Complex ML model training pipelines.
- Multi-tenant auth, billing, or features unrelated to "Station Back in Service".
