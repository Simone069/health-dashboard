-- Health Dashboard: Training und Ernährung
--
-- Ergänzt das erste Schema und lässt vorhandene Daten unverändert. Kann gefahrlos mehrfach laufen.

create table if not exists public.user_profiles (
  user_id uuid primary key references public.app_users (id) on delete cascade,
  birth_date date,
  sex text check (sex in ('female', 'male')),
  height_cm double precision check (height_cm between 100 and 250),
  weight_kg double precision check (weight_kg between 30 and 300),
  activity_level text check (activity_level in ('low', 'medium', 'high')),
  goal text not null default 'maintain' check (goal in ('lose', 'maintain', 'gain')),
  -- 7 Einträge ab Montag, z. B. ["push", "pull", "legs", "rest", ...]
  week_plan jsonb check (week_plan is null or jsonb_array_length(week_plan) = 7),
  updated_at timestamptz not null default now()
);

-- Google kennt nur "Krafttraining"; der Schwerpunkt kommt von dir oder aus deiner Notiz.
create table if not exists public.activity_labels (
  user_id uuid not null,
  activity_id text not null,
  focus text not null check (focus in ('push', 'pull', 'legs', 'upper', 'lower', 'full')),
  primary key (user_id, activity_id),
  foreign key (user_id, activity_id) references public.activities (user_id, id) on delete cascade
);

create table if not exists public.body_measurements (
  user_id uuid not null references public.app_users (id) on delete cascade,
  date date not null,
  weight_kg double precision,
  height_cm double precision,
  primary key (user_id, date)
);

do $$
declare t text;
begin
  foreach t in array array['user_profiles', 'activity_labels', 'body_measurements'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end $$;

-- Damit die Daten-API die neuen Tabellen sofort kennt.
notify pgrst, 'reload schema';
