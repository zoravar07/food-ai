-- Home meals: freezer stock of home-cooked packets.
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to run twice: every statement checks first.

create table if not exists home_varieties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade default auth.uid(),
  name text not null,
  kind text not null default 'main' check (kind in ('main', 'daal', 'carb')),
  kcal numeric not null default 0,
  protein numeric not null default 0,
  carbs numeric not null default 0,
  fat numeric not null default 0,
  verified boolean not null default false,   -- false = a rough estimate, not his own numbers
  archived boolean not null default false,   -- "deleted": hidden, history kept
  sort int not null default 0,
  created_at timestamptz default now()
);

-- One row per change of stock. A variety's count is the sum of its rows.
create table if not exists home_stock_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade default auth.uid(),
  variety_id uuid references home_varieties(id) on delete set null,
  variety_name text not null,                -- kept so history reads after a variety is renamed or removed
  delta int not null check (delta <> 0),
  reason text not null check (reason in ('start', 'eaten', 'gave_away', 'binned', 'got_more', 'correction')),
  log_date date not null default current_date,
  slot text,                                 -- set when a planned meal was logged as eaten
  note text,
  created_at timestamptz default now()
);

-- A planned meal logged twice must not take stock off twice.
create unique index if not exists home_stock_eaten_once
  on home_stock_log (user_id, variety_id, log_date, slot)
  where reason = 'eaten' and slot is not null;

create index if not exists home_stock_log_variety on home_stock_log (variety_id, log_date);

alter table home_varieties enable row level security;
alter table home_stock_log enable row level security;

do $$
declare tbl text;
begin
  foreach tbl in array array['home_varieties', 'home_stock_log']
  loop
    execute format('drop policy if exists %I on %I', 'owner access', tbl);
    execute format(
      'create policy %I on %I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())',
      'owner access', tbl);
  end loop;
end $$;
