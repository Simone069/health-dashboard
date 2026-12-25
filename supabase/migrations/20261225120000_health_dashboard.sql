-- Health Dashboard: Schema
--
-- Zugriff: nur der Server der Web-App (Secret Key, Rolle service_role).
-- Row Level Security ist auf allen Tabellen aktiv und es gibt bewusst keine Policies:
-- Mit dem öffentlichen Publishable/Anon Key ist kein einziger Datensatz lesbar.

create table public.app_users (
  id uuid primary key default gen_random_uuid(),
  google_sub text not null unique,
  email text not null,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now()
);

-- Tokens liegen nur AES-256-GCM-verschlüsselt vor; der Schlüssel ist nicht in der Datenbank.
create table public.google_connections (
  user_id uuid primary key references public.app_users (id) on delete cascade,
  health_user_id text,
  refresh_token_enc text not null,
  -- nur gesetzt, wenn Google den Zugriff befristet (Testing-Modus: 7 Tage)
  refresh_token_expires_at timestamptz,
  access_token_enc text,
  access_token_expires_at timestamptz,
  scopes text[] not null default '{}',
  state text not null default 'connected' check (
    state in ('connected', 'reauth_required', 'account_not_linked', 'api_disabled', 'missing_scope', 'error')
  ),
  last_error text,
  -- je Sync-Schritt das Datum, bis zu dem Daten vollständig übernommen sind
  cursors jsonb not null default '{}',
  connected_at timestamptz not null default now(),
  last_sync_at timestamptz
);

create table public.daily_metrics (
  user_id uuid not null references public.app_users (id) on delete cascade,
  date date not null,
  steps integer,
  distance_m double precision,
  calories_kcal double precision,
  active_minutes_light integer,
  active_minutes_moderate integer,
  active_minutes_vigorous integer,
  active_zone_minutes integer,
  hr_avg double precision,
  hr_min double precision,
  hr_max double precision,
  resting_hr double precision,
  hrv_ms double precision,
  hrv_deep_ms double precision,
  respiratory_rate double precision,
  spo2_avg double precision,
  skin_temp_c double precision,
  skin_temp_baseline_c double precision,
  vo2_max double precision,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table public.activities (
  user_id uuid not null references public.app_users (id) on delete cascade,
  id text not null,
  type text not null,
  category text not null check (category in ('run', 'bike', 'swim', 'other')),
  name text not null,
  start_time timestamptz not null,
  end_time timestamptz not null,
  local_date date not null,
  active_seconds integer,
  distance_m double precision,
  calories_kcal double precision,
  avg_hr double precision,
  steps integer,
  elevation_m double precision,
  active_zone_minutes integer,
  zone_light_s integer,
  zone_moderate_s integer,
  zone_vigorous_s integer,
  zone_peak_s integer,
  swim_lengths double precision,
  pool_length_m double precision,
  hr_synced boolean not null default false,
  primary key (user_id, id)
);
create index activities_user_date_idx on public.activities (user_id, local_date desc);

create table public.sleep_sessions (
  user_id uuid not null references public.app_users (id) on delete cascade,
  id text not null,
  local_date date not null,
  start_time timestamptz not null,
  end_time timestamptz not null,
  is_main boolean not null,
  is_nap boolean not null,
  has_stages boolean not null,
  minutes_asleep integer,
  minutes_awake integer,
  minutes_in_period integer,
  minutes_deep integer,
  minutes_light integer,
  minutes_rem integer,
  stages jsonb not null default '[]',
  primary key (user_id, id)
);
create index sleep_sessions_user_date_idx on public.sleep_sessions (user_id, local_date desc);

-- 300 s: Tagesverlauf, 60 s: Verlauf während Aktivitäten
create table public.heart_rate_buckets (
  user_id uuid not null references public.app_users (id) on delete cascade,
  window_seconds smallint not null check (window_seconds in (60, 300)),
  time timestamptz not null,
  avg double precision not null,
  min double precision,
  max double precision,
  primary key (user_id, window_seconds, time)
);

create table public.latest_heart_rate (
  user_id uuid primary key references public.app_users (id) on delete cascade,
  bpm integer not null,
  measured_at timestamptz not null
);

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users (id) on delete cascade,
  trigger text not null check (trigger in ('manual', 'visit', 'cron')),
  status text not null default 'running' check (status in ('running', 'success', 'partial', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  counts jsonb not null default '{}',
  issues jsonb not null default '[]'
);
create index sync_runs_user_idx on public.sync_runs (user_id, started_at desc);
-- Sperre: pro Person läuft höchstens eine Synchronisation gleichzeitig.
create unique index sync_runs_one_running_idx on public.sync_runs (user_id) where status = 'running';

do $$
declare t text;
begin
  foreach t in array array[
    'app_users', 'google_connections', 'daily_metrics', 'activities',
    'sleep_sessions', 'heart_rate_buckets', 'latest_heart_rate', 'sync_runs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end $$;
