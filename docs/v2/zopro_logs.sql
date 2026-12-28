-- Zopro reads the food log. Additive and nullable: nothing existing changes, no backfill.
alter table meal_logs add column if not exists eaten_at timestamptz;
alter table meal_logs add column if not exists timezone text;          -- IANA zone the meal was logged in
alter table meal_logs add column if not exists meal_slot text;         -- breakfast | lunch | dinner | snack
alter table meal_logs add column if not exists category text;          -- cooked | home | out_healthy | out_unhealthy
alter table meal_logs add column if not exists estimated boolean;
create index if not exists meal_logs_eaten_at_idx on meal_logs (user_id, eaten_at);
alter table profile add column if not exists where_am_i text;     -- Europe/London | Asia/Kuala_Lumpur
