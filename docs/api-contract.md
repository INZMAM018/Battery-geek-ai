# Battery-geek AI — API Contract

Shared REST contract between `frontend/` (Developer 1) and `backend/` (Developer 2).  
Keep this document in sync with FastAPI routes in `backend/app/api/`.

**Local Backend Base URL:** `http://localhost:8000`  
**Interactive Docs (once backend runs):** `http://localhost:8000/docs`

> Every station, telemetry, and incident record includes `data_source`: `"simulated"` or `"real_hardware"`.

---

## Health

### `GET /health`
Check whether the FastAPI backend is running.

**Response `200 OK`:**
```json
{
  "status": "ok"
}
```

---

## Stations

### `GET /api/stations`
Return all stations from Supabase with their latest metrics.

### `GET /api/stations/{station_id}/telemetry?limit=50`
Return recent telemetry readings for one station ordered by `recorded_at` descending.

---

## Incidents

### `GET /api/incidents`
Return incidents (optional query filters: `status`, `severity`, `station_id`).

### `PATCH /api/incidents/{incident_id}`
Update incident status and/or assigned technician.

**Request body:**
```json
{
  "status": "investigating",
  "assigned_technician_id": "TECH-01"
}
```

### `POST /api/incidents/{incident_id}/analyze`
Send the incident's structured fault evidence to the Gemini API and store the returned safe recovery recommendation in `incidents.ai_recommendation`.

**Response `200 OK`:**
```json
{
  "incident_id": "INC-2041",
  "summary": "High pack temperature combined with rising current draw.",
  "likely_root_cause": "Cooling loop degradation or fan fault.",
  "recovery_steps": [
    "Reduce charging current limit",
    "Inspect coolant flow and fan intake",
    "Verify pack temperature drops below 45 C before resuming full load"
  ],
  "safety_note": "Operator confirmation required before restarting hardware."
}
```

---

## Technicians

### `GET /api/technicians`
Return all field technicians and their availability.

---

## Analytics

### `GET /api/analytics?range=7D`
Return aggregated reliability metrics for `range` in `7D`, `14D`, or `30D`.

---

## Simulator (Demo / Testing Only)

### `POST /api/simulator/tick`
Generate one round of simulated telemetry (`data_source: "simulated"`), run anomaly detection, save to Supabase, and create incidents when thresholds are breached.
