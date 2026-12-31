-- Battery-geek AI — Supabase PostgreSQL Schema
-- Shared database contract for frontend/ (Dev 1) and backend/ (Dev 2).
--
-- How to run:
-- 1. Open your Supabase project dashboard.
-- 2. Click "SQL Editor" in the left sidebar -> "New query".
-- 3. Paste this entire file and click "Run".
--
-- Safe to run more than once (uses IF NOT EXISTS).

-- ============================================================
-- 1. Stations
-- ============================================================
CREATE TABLE IF NOT EXISTS public.stations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'online'
    CHECK (status IN ('online', 'warning', 'fault', 'maintenance')),
  data_source TEXT NOT NULL DEFAULT 'simulated'
    CHECK (data_source IN ('simulated', 'real_hardware')),
  voltage_v DOUBLE PRECISION NOT NULL DEFAULT 0,
  current_a DOUBLE PRECISION NOT NULL DEFAULT 0,
  power_kw DOUBLE PRECISION NOT NULL DEFAULT 0,
  temperature_c DOUBLE PRECISION NOT NULL DEFAULT 0,
  soc_pct INTEGER NOT NULL DEFAULT 0
    CHECK (soc_pct >= 0 AND soc_pct <= 100),
  uptime_pct DOUBLE PRECISION NOT NULL DEFAULT 100,
  active_faults INTEGER NOT NULL DEFAULT 0,
  charger_count INTEGER NOT NULL DEFAULT 4,
  firmware_version TEXT NOT NULL DEFAULT 'v1.0.0',
  last_heartbeat TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 2. Telemetry (time-series readings from stations)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.telemetry (
  id BIGSERIAL PRIMARY KEY,
  station_id TEXT NOT NULL REFERENCES public.stations(id) ON DELETE CASCADE,
  data_source TEXT NOT NULL DEFAULT 'simulated'
    CHECK (data_source IN ('simulated', 'real_hardware')),
  power_kw DOUBLE PRECISION NOT NULL,
  voltage_v DOUBLE PRECISION NOT NULL,
  current_a DOUBLE PRECISION NOT NULL,
  temperature_c DOUBLE PRECISION NOT NULL,
  soc_pct INTEGER NOT NULL
    CHECK (soc_pct >= 0 AND soc_pct <= 100),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_telemetry_station_time
  ON public.telemetry (station_id, recorded_at DESC);

-- ============================================================
-- 3. Technicians
-- ============================================================
CREATE TABLE IF NOT EXISTS public.technicians (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  initials TEXT NOT NULL,
  role TEXT NOT NULL,
  region TEXT NOT NULL,
  availability TEXT NOT NULL DEFAULT 'available'
    CHECK (availability IN ('available', 'busy', 'off_shift')),
  specialization TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  assigned_stations TEXT[] NOT NULL DEFAULT '{}',
  completed_this_month INTEGER NOT NULL DEFAULT 0,
  avg_resolution_mins INTEGER NOT NULL DEFAULT 0,
  certifications TEXT[] NOT NULL DEFAULT '{}',
  shift_window TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 4. Incidents (anomalies + fault evidence + AI recovery notes)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.incidents (
  id TEXT PRIMARY KEY,
  station_id TEXT NOT NULL REFERENCES public.stations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL
    CHECK (category IN ('Thermal', 'Voltage', 'Current', 'Connectivity', 'BMS')),
  severity TEXT NOT NULL
    CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'investigating', 'recovering', 'resolved')),
  data_source TEXT NOT NULL DEFAULT 'simulated'
    CHECK (data_source IN ('simulated', 'real_hardware')),
  assigned_technician_id TEXT REFERENCES public.technicians(id) ON DELETE SET NULL,
  summary TEXT NOT NULL DEFAULT '',
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_recommendation JSONB,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_incidents_station_status
  ON public.incidents (station_id, status);

-- ============================================================
-- 5. Security (Grants + Row Level Security)
-- ============================================================
-- Frontend (anon key) can READ data for the monitoring dashboard.
-- Writes should go through the FastAPI backend (service_role key).
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT ON
  public.stations,
  public.telemetry,
  public.technicians,
  public.incidents
TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.stations,
  public.telemetry,
  public.technicians,
  public.incidents
TO service_role;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

ALTER TABLE public.stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telemetry ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technicians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on stations" ON public.stations;
CREATE POLICY "Allow public read on stations"
  ON public.stations FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on telemetry" ON public.telemetry;
CREATE POLICY "Allow public read on telemetry"
  ON public.telemetry FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on technicians" ON public.technicians;
CREATE POLICY "Allow public read on technicians"
  ON public.technicians FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public read on incidents" ON public.incidents;
CREATE POLICY "Allow public read on incidents"
  ON public.incidents FOR SELECT USING (true);

-- ============================================================
-- 6. Enable Supabase Realtime for live dashboard updates
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'stations'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.stations;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'telemetry'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.telemetry;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'incidents'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.incidents;
  END IF;
END $$;
