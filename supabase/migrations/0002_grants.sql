-- Focus Planner v2 — гранты роли authenticated на таблицы плана.
--
-- Причина: 0001 создаёт таблицы и включает RLS, но выдаёт права только на
-- функцию save_day. В этом проекте таблицы не получили стандартных грантов
-- Supabase для роли authenticated, поэтому после входа по ссылке клиент
-- получал для SELECT и для RPC:
--   permission denied for table plan_days (код 42501)
-- В результате план не читался и не сохранялся: в plan_days/plan_items не
-- появлялось ни одной строки, а индикатор показывал «Не сохранено».
--
-- Права выдаются явно, а не через default privileges: так схема не зависит
-- от настроек проекта и от роли, под которой применялась 0001.
-- RLS остаётся единственным ограничителем доступа к строкам: каждая политика
-- разрешает authenticated только свои строки (user_id = auth.uid()).
--
-- Применяется один раз в SQL Editor проекта Supabase (роль postgres).
-- Повторный запуск безопасен: GRANT идемпотентен.

begin;

grant usage on schema public to authenticated;

-- План: чтение дня, запись только через save_day (нужны insert/update/delete).
grant select, insert, update, delete on public.plan_days to authenticated;
grant select, insert, update, delete on public.plan_items to authenticated;

-- Профиль: политики есть с 0001, приложению сейчас не нужен, но права
-- держим согласованными с политиками (только своя строка).
grant select, update on public.profiles to authenticated;

-- Функция уже выдана в 0001; повторно — чтобы схема была самодостаточной.
grant execute on function public.save_day(date, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
