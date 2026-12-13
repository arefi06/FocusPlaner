-- Focus Planner v2 — начальная схема облачного хранения.
--
-- Применяется один раз в SQL Editor проекта Supabase (роль postgres).
-- Повторный запуск на уже применённой схеме остановится на "relation ... already exists":
-- это нормально для миграции. Если схема применена частично, сначала выполните сброс из
-- PLAN-v1.22-supabase.md (§ «Если миграция упала посередине»), затем запустите файл снова.
--
-- Модель доступа: RLS на всех таблицах, клиент работает только с publishable key.
-- secret key / service_role в браузере не используются.

begin;

-- ---------------------------------------------------------------------------
-- Профиль пользователя: строка создаётся триггером на auth.users.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 80),
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- День плана: одна строка на пользователя и календарную дату.
-- ---------------------------------------------------------------------------
create table public.plan_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);

-- ---------------------------------------------------------------------------
-- Пункт плана: порядок задаёт position, а не order из localStorage.
-- Составной FK не даёт положить пункт в чужой день.
-- ---------------------------------------------------------------------------
create table public.plan_items (
  id uuid primary key,
  user_id uuid not null,
  day date not null,
  position integer not null check (position >= 0),
  type text not null check (type in ('task', 'break')),
  title text not null check (char_length(title) between 1 and 200),
  duration_min integer not null check (duration_min between 1 and 180),
  status text not null default 'todo'
    check (status in ('todo', 'in_progress', 'done', 'partial', 'skipped')),
  spent_sec integer not null default 0 check (spent_sec >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plan_items_day_fk
    foreign key (user_id, day) references public.plan_days (user_id, day) on delete cascade,
  constraint plan_items_pos_uq unique (user_id, day, position)
    deferrable initially deferred,
  constraint plan_items_spent_le_plan check (spent_sec <= duration_min * 60)
);

create index plan_items_day_idx on public.plan_items (user_id, day, position);

-- ---------------------------------------------------------------------------
-- RLS: каждый пользователь видит и меняет только свои строки.
-- anon не получает грантов на таблицы вовсе.
-- ---------------------------------------------------------------------------
alter table public.profiles   enable row level security;
alter table public.plan_days  enable row level security;
alter table public.plan_items enable row level security;

revoke all on public.profiles, public.plan_days, public.plan_items from anon;

create policy profiles_select_own on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles
  for update to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy days_select_own on public.plan_days
  for select to authenticated using ((select auth.uid()) = user_id);
create policy days_insert_own on public.plan_days
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy days_update_own on public.plan_days
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy days_delete_own on public.plan_days
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy items_select_own on public.plan_items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy items_insert_own on public.plan_items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy items_update_own on public.plan_items
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy items_delete_own on public.plan_items
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Профиль на каждого нового пользователя.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- updated_at для прямых обновлений; save_day ставит его сам.
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger plan_days_touch before update on public.plan_days
  for each row execute function public.touch_updated_at();
create trigger plan_items_touch before update on public.plan_items
  for each row execute function public.touch_updated_at();
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Единственная точка записи плана: атомарно заменяет день целиком.
-- security invoker — RLS действует и внутри функции; user_id берётся из auth.uid().
-- ---------------------------------------------------------------------------
create or replace function public.save_day(p_day date, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_ids uuid[] := array[]::uuid[];
  v_pos integer := 0;
  v_duration integer;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;
  if p_day is null then
    raise exception 'DAY_REQUIRED';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'ITEMS_NOT_ARRAY';
  end if;
  if jsonb_array_length(p_items) > 200 then
    raise exception 'TOO_MANY_ITEMS';
  end if;

  insert into public.plan_days (user_id, day)
  values (v_uid, p_day)
  on conflict (user_id, day) do update
    set updated_at = now(),
        revision = public.plan_days.revision + 1;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if (v_item->>'id') is null then
      raise exception 'ITEM_ID_REQUIRED';
    end if;

    v_duration := least(180, greatest(1, coalesce((v_item->>'durationMin')::integer, 1)));
    v_ids := v_ids || (v_item->>'id')::uuid;

    insert into public.plan_items
      (id, user_id, day, position, type, title, duration_min, status, spent_sec)
    values (
      (v_item->>'id')::uuid,
      v_uid,
      p_day,
      v_pos,
      case when v_item->>'type' = 'break' then 'break' else 'task' end,
      left(coalesce(nullif(btrim(v_item->>'title'), ''), 'Без названия'), 200),
      v_duration,
      case when v_item->>'status' in ('todo','in_progress','done','partial','skipped')
           then v_item->>'status' else 'todo' end,
      least(v_duration * 60, greatest(0, coalesce((v_item->>'spentSec')::integer, 0)))
    )
    on conflict (id) do update set
      day = excluded.day,
      position = excluded.position,
      type = excluded.type,
      title = excluded.title,
      duration_min = excluded.duration_min,
      status = excluded.status,
      spent_sec = excluded.spent_sec,
      updated_at = now()
    where public.plan_items.user_id = v_uid;

    v_pos := v_pos + 1;
  end loop;

  delete from public.plan_items
  where user_id = v_uid and day = p_day and id <> all (v_ids);
end;
$$;

revoke all on function public.save_day(date, jsonb) from public, anon;
grant execute on function public.save_day(date, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
