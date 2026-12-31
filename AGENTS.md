# AGENTS.md — Battery-geek AI

Project guidance for developers and coding agents working on **Battery-geek AI**, a 5-day hackathon project for the problem statement **"Station Back in Service"**.

## Tech Stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS
- **Charts:** Recharts
- **Backend:** Python, FastAPI
- **Database:** Supabase PostgreSQL
- **Realtime:** Supabase Realtime
- **AI:** Gemini API

## Team Ownership

| Area | Owner |
| --- | --- |
| `frontend/` | Developer 1 |
| `backend/` | Developer 2 |
| `supabase/schema.sql` | Shared (coordinate changes before editing) |
| `docs/` | Shared |

## Target Repository Structure

```text
battery-geek-ai/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── hooks/
│   │   ├── lib/
│   │   └── types/
│   ├── public/
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── api/
│   │   ├── simulator/
│   │   ├── detection/
│   │   ├── agent/
│   │   ├── services/
│   │   └── models/
│   ├── requirements.txt
│   └── .env.example
├── supabase/
│   └── schema.sql
├── docs/
│   ├── architecture.md
│   └── api-contract.md
├── AGENTS.md
├── .gitignore
└── README.md
```

> See [docs/architecture.md](docs/architecture.md) for current vs. planned files and module responsibilities.

## Rules

- **Do not rewrite existing files unnecessarily.** Make focused, minimal edits.
- **Do not modify another developer's folders.** Respect `frontend/` vs. `backend/` ownership and coordinate shared changes to `supabase/schema.sql`.
- **Never expose API keys.** Store secrets in local environment variables (`.env`), never commit secrets, and only commit placeholders in `.env.example`.
- **Never hardcode fake live readings into the dashboard.** UI data must come from the backend/Supabase once wired up, and any temporary placeholder data must be clearly labeled.
- **Clearly distinguish simulated telemetry from real hardware data.** Tag/label simulated records in the schema, API responses, and UI.
- **Keep the implementation beginner-friendly.** Prefer simple, readable code and clear naming over clever abstractions.
- **Avoid unnecessary dependencies.** Reuse the chosen stack before adding new libraries.
- **Do not build features outside the 5-day MVP.** Keep focus on station monitoring, anomaly detection, incident management, and safe Gemini-assisted recovery recommendations.
- **Document every API endpoint.** Keep `docs/api-contract.md` in sync with FastAPI routes.
- **Test changes before finishing.** Run relevant checks (build/typecheck for frontend, tests/endpoint checks for backend) before committing.

## Current Status

- Planning & documentation phase: `AGENTS.md` and `docs/architecture.md` are established, and the initial React demo UI exists in `frontend/`.
- Backend (`backend/`), database schema (`supabase/schema.sql`), and API contract (`docs/api-contract.md`) are planned next.
