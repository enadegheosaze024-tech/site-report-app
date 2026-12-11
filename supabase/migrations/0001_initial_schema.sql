-- Migration: initial schema for daily reports and private cash ledger.
-- All tables live in `public`; isolation is RLS-enforced (auth.uid() = user_id).
-- Zero foreign keys between ledger_entries and any daily-report table.

create table daily_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  report_date date not null,
  contractor_name text not null default '',
  engineer_name text not null default '',
  hts numeric not null default 0,
  weather text not null check (weather in ('SUNNY','CLOUDY','WINDY','RAIN')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table material_deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  report_id uuid references daily_reports(id) on delete cascade not null,
  item_name text not null default '',
  quantity numeric not null default 0,
  unit text not null default '',
  created_at timestamptz not null default now()
);

create table equipment_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  report_id uuid references daily_reports(id) on delete cascade not null,
  equipment_name text not null default '',
  hours numeric not null default 0,
  created_at timestamptz not null default now()
);

create table stockpile_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  report_id uuid references daily_reports(id) on delete cascade not null,
  material_name text not null default '',
  quantity numeric not null default 0,
  unit text not null default '',
  created_at timestamptz not null default now()
);

create table work_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  report_id uuid references daily_reports(id) on delete cascade not null,
  description text not null default '',
  quantity numeric not null default 0,
  unit text not null default '',
  created_at timestamptz not null default now()
);

-- Private cash ledger — completely separate from daily reports. Zero FKs.
create table ledger_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  entry_date date not null,
  type text not null check (type in ('income','expense')),
  category text not null default '',
  amount numeric not null default 0,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- RLS
alter table daily_reports enable row level security;
alter table material_deliveries enable row level security;
alter table equipment_entries enable row level security;
alter table stockpile_entries enable row level security;
alter table work_entries enable row level security;
alter table ledger_entries enable row level security;

create policy daily_reports_user_isolation on daily_reports
  using (auth.uid() = user_id);
create policy material_deliveries_user_isolation on material_deliveries
  using (auth.uid() = user_id);
create policy equipment_entries_user_isolation on equipment_entries
  using (auth.uid() = user_id);
create policy stockpile_entries_user_isolation on stockpile_entries
  using (auth.uid() = user_id);
create policy work_entries_user_isolation on work_entries
  using (auth.uid() = user_id);
create policy ledger_entries_user_isolation on ledger_entries
  using (auth.uid() = user_id);
