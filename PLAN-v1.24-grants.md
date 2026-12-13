# PLAN v1.24 — гранты `authenticated`: план снова сохраняется в облако

Дата: 2026-12-13. Статус: миграция и документация готовы; применение в SQL Editor — вручную.

## Задача

После входа по ссылке из письма приложение показывало «Не сохранено» и «Аккаунт», но в
`plan_days`/`plan_items` не появлялось ни одной строки. В базе был только пользователь
(`auth.users` и строка `profiles`, созданная триггером).

## Причина

`0001_init.sql` создаёт таблицы, включает RLS и выдаёт права только на функцию `save_day`.
В проекте `ddzvgbcppjelllzjtapk` таблицы не получили стандартных грантов Supabase для роли
`authenticated`, поэтому PostgREST отклонял все запросы клиента после входа:

```
42501  permission denied for table plan_days
hint:  Grant the required privileges to the current role with:
       GRANT SELECT, INSERT, UPDATE ON public.plan_days TO authenticated;
```

Ошибка подтверждена из браузера: временная диагностика записала исходный ответ PostgREST в
`localStorage` (`focus-planner.debug.sync`, `stage: "saveDay"`). Импорт, слияние и первичное
чтение дня падали так же — на `SELECT` тех же таблиц.

`save_day` при этом исполнялась: `42501` приходил изнутри функции (`security invoker`),
то есть `EXECUTE` у роли был, а прав на таблицы — нет. Токен сессии валиден: проект подписывает
его ES256-ключом (`kid 6285ab8d-987b-487d-95c3-2543634cf5d6`), ключ отдаётся в JWKS.

## Решение

- Новая миграция `supabase/migrations/0002_grants.sql` (идемпотентна): `grant usage on schema
  public`, `select/insert/update/delete` на `plan_days` и `plan_items`, `select/update` на
  `profiles`, `execute` на `save_day`, затем `notify pgrst, 'reload schema'`.
- `0001_init.sql` не переписывается (правило проекта: схему меняем только новой миграцией).
- RLS не меняется и остаётся ограничителем: политики разрешают `authenticated` только свои
  строки (`user_id = auth.uid()`). `anon` по-прежнему без грантов.
- Права выданы явно, а не через `default privileges`, чтобы схема не зависела от настроек
  проекта и роли, под которой применялась `0001`.

## Изменённые файлы

- `supabase/migrations/0002_grants.sql` — новый файл.
- `AGENTS.md` — порядок применения миграций и признак отсутствия грантов.
- `PLAN-v1.24-grants.md` — этот файл.
- Код приложения не менялся: временная диагностика (запись ошибки в `localStorage`) после
  отладки откатана, UI и тексты прежние.

## Проверки

- PostgREST с publishable key: `plan_days`, `plan_items`, `profiles` → `42501 permission denied
  for table …` (ожидаемо для `anon`); `rpc/save_day` без параметров → `PGRST202` (функция в
  схеме есть); `rpc/save_day` с `p_day`/`p_items` для `anon` → `42501 permission denied for
  function save_day` (подпись резолвится, право есть только у `authenticated`).
- `GET /auth/v1/.well-known/jwks.json` → один ES256-ключ; `GET /auth/v1/settings` →
  `email: true`, `mailer_autoconfirm: false`, `anonymous_users: false`.
- Сессия в браузере есть, кэш пользователя пишется (`focus-planner.v2.<uid>`), то есть
  проблема не во входе и не в `localStorage`.
- Не проверено вживую (нужно применить `0002`): «Сохранено» после входа и строки в таблицах.

## Что осталось вручную

1. Выполнить `supabase/migrations/0002_grants.sql` в SQL Editor проекта.
2. Перезагрузить приложение (`http://127.0.0.1:5173`) и дождаться «Сохранено».
3. Table Editor → `plan_days` (строка на дату) и `plan_items` (строка на пункт); reload и
   второе устройство — план совпадает.
4. Убедиться, что `anon` и гость по-прежнему без доступа, а чужой пользователь не видит план.
