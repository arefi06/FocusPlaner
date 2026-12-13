# PLAN v1.22 — облачная версия v2: Supabase, вход по коду, синхронизация плана

Дата: 2026-12-13. Статус: **выполнено** — документы v2, миграция Supabase, вход по email-коду,
чтение и запись плана через `save_day`, слияние, индикатор сохранения и ограничения 200
символов / `spentSec` реализованы. Проект Supabase создан, миграция `0001_init.sql`
применена, `anon` получает `permission denied` на все три таблицы и на `save_day`. Сборка и
гостевой сценарий проверены; вход и изоляция двух аккаунтов проверяются вручную.

## Задача

Перевести Focus Planner из локального демо в облачную версию v2: настоящий вход, хранение
плана на сервере, синхронизация между устройствами. Функции v1 (план дня, таймер, статусы,
смена дня, выбор карточки, визуал) сохраняются.

Согласованные решения пользователя:

1. Оформляем как **v2/облачную версию** с правкой PRD.
2. Вход — **email OTP** (6 цифр). Google не берём, кнопку убираем до настройки.
3. **Гостевой режим** с локальным планом остаётся.
4. При первом входе с непустым облаком — **спрашивать** о слиянии.
5. Схема — **нормализованные `plan_days` + `plan_items`**.
6. **Чиним `spentSec`** при уменьшении длительности.
7. **Лимит названия 200 символов** в UI и БД.
8. **Постоянный индикатор** состояния сохранения в шапке.

## Решение

### Вход

- `AuthScreen` вызывает `supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })`,
  затем `supabase.auth.verifyOtp({ email, token, type: 'email' })`.
- Шаги «Почта» и «Код» остаются; шаг «Демо-Google», кнопка «Войти с Google», разделитель и
  демо-плашка удалены. `mockAuth.js` и `useMockAuth.js` удалены.
- Сессия восстанавливается через `getSession()` и `onAuthStateChange`; `AuthScreen` не
  показывается, пока `authLoading`.
- Код живёт 10 минут, resend — 60 секунд. Счётчик трёх попыток остаётся как UX, но не
  выдаётся за защиту: реальные лимиты — на стороне Supabase.
- Ошибки Supabase маппятся в русские сообщения (`otp_expired`, `invalid_credentials`,
  `over_email_send_rate_limit`, `email_address_invalid`, сеть).
- Выход: `signOut()` + удаление локального кэша плана. На сервере данные остаются.

### Данные и доступ

- `profiles` — одна строка на пользователя, создаётся триггером `handle_new_user`.
- `plan_days` — `(user_id, day)`; `revision`, `created_at`, `updated_at`.
- `plan_items` — UUID, `position`, `type`, `title` 1–200, `duration_min` 1–180, `status`,
  `spent_sec`; составной FK на `plan_days`, `check spent_sec <= duration_min * 60`.
- RLS включён на всех таблицах; политики — только `authenticated` и только своя строка
  (`(select auth.uid()) = user_id`). `anon` не имеет грантов.
- Запись — только через RPC `save_day(date, jsonb)` (`security invoker`): атомарно заменяет
  день, ставит `user_id = auth.uid()`, пересчитывает `position`, удаляет исчезнувшие пункты,
  обновляет `updated_at` и `revision`.
- `localStorage` остаётся кэшем и очередью; ключ кэша — на пользователя. После выхода кэш
  удаляется, чтобы следующий человек на устройстве не увидел чужой план.

### Синхронизация

- Изменение → reducer → мгновенная запись в локальный кэш → debounce 600–800 мс →
  `save_day` для активного дня.
- Чтение при старте: кэш → сегодняшний день с сервера (прошлые дни по требованию).
- Офлайн: изменения в кэше и очереди, повтор при `online`; после N неудач — состояние
  «Не сохранено».
- Конфликты: по дню побеждает более новый `updated_at` (как «последняя запись побеждает»).
- `spentSec` чекпоинты раз в 10 с идут тем же `save_day` (payload дня < 2 КБ).

### Слияние при входе

- Сервер пуст → локальные дни выгружаются автоматически, без диалога.
- Локальный план пуст → загружается облако.
- Оба непустые → диалог `MergePlanDialog`:
  «Оставить план в аккаунте» (по умолчанию, Escape), «Перенести план с устройства»
  (перезапись дней, `window.confirm`), «Объединить по дням» (для каждого дня — более новый
  `updatedAt`; дни, которых нет на одной стороне, добавляются).
- Перед вариантами 2 и 3 — бэкап `focus-planner.v1.pre-cloud.<timestamp>`.

### Индикатор сохранения

Постоянный элемент верхней плашки:

| Состояние | Текст | Когда |
|---|---|---|
| `local` | `Локально` | гость |
| `saved` | `Сохранено` | вошёл, очередь пуста |
| `saving` | `Сохраняем…` | debounce/запрос |
| `error` | `Не сохранено` | сеть/500/таймаут; клик — retry |

`role="status"`, `aria-live="polite"`; ошибка — текст `#FFD7DD` на `#353752` (~8,7:1),
точка `#FF8FA3` декоративная; обычный текст — `ink-inverse` (11,5:1). На < 900 px те же
подписи, 12 px, без переноса. Детали — DESIGN.md, ревизия 20.

### Исправления

- `updateItem` всегда ограничивает `spentSec` новым `durationMin`, а не только когда
  `spentSec` передан в патче. При длительности 25 и отработанных 50 минутах сразу
  становится 1500 секунд; серверный `check` проходит.
- Название: `maxLength={200}` в форме добавления и редактирования, обрезка при нормализации
  и импорте, `check` 1–200 в БД.

## Схема и миграция

Файл — [supabase/migrations/0001_init.sql](./supabase/migrations/0001_init.sql). Он
применяется один раз; в шапке файла — порядок действий при частичном применении.

### Если миграция упала посередине

Если миграция упала посередине (например, `relation "profiles" already exists`), сначала
сбросить только объекты v2:

```sql
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.save_day(date, jsonb) cascade;
drop function if exists public.handle_new_user() cascade;
drop function if exists public.touch_updated_at() cascade;
drop table if exists public.plan_items cascade;
drop table if exists public.plan_days cascade;
drop table if exists public.profiles cascade;
```

и затем выполнить `0001_init.sql` целиком. На новом проекте данных в этих таблицах нет;
если строки уже есть — сначала сохранить их.

## Изменённые файлы

- `supabase/migrations/0001_init.sql` — схема, RLS, триггеры, `save_day`.
- `.env.example` — `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
- `.env.local` — реальные URL и publishable key (в `.gitignore`, не коммитится).
- `package.json`, `pnpm-lock.yaml` — `@supabase/supabase-js@2.120.0`.
- `src/lib/supabase.js` — клиент и проверка env.
- `src/auth/errors.js` — русские сообщения входа и синхронизации.
- `src/hooks/useAuth.js` — сессия, OTP, выход.
- `src/components/AuthScreen.jsx` — вход по коду без Google и демо.
- `src/components/AccountMenu.jsx` — реальный аккаунт и выход.
- `src/components/SyncStatus.jsx` — постоянный индикатор.
- `src/components/MergePlanDialog.jsx` — три варианта слияния.
- `src/data/planRemote.js` — чтение, `save_day`, импорт дней.
- `src/data/planRepository.js` — кэш, bootstrap, слияние, LWW.
- `src/hooks/useDayPlan.js` — асинхронная загрузка, debounce, очередь, фикс `spentSec`.
- `src/storage.js`, `src/constants.js` — ключи кэша, UUID, лимит 200.
- `src/App.jsx`, `src/components/PlanScreen.jsx` — аккаунт, индикатор, диалог, загрузка.
- `src/components/AddItemForm.jsx`, `src/components/PlanItemCard.jsx` — `maxLength=200`.
- `src/styles.css` — стили индикатора, загрузки и диалога.
- `index.html` — favicon data-URI, чтобы не было 404 в консоли.
- `src/mockAuth.js`, `src/hooks/useMockAuth.js` — удалены.
- `PRD.md`, `ARCHITECTURE.md`, `DESIGN.md`, `AGENTS.md` — документация v2.
- `PLAN-v1.22-supabase.md` — этот файл.

## Проверки

- Миграция применена в проекте Supabase; SQL Editor вернул `Success`.
- REST-проверка publishable-ключом: `GET /rest/v1/profiles`, `/plan_days`, `/plan_items` →
  `401`, код `42501`, `permission denied for table …`; `POST /rest/v1/rpc/save_day` → `401`,
  `permission denied for function save_day`. Таблицы и функция существуют, `anon` закрыт.
- `vite build` — без ошибок, 2238 модулей; предупреждение только о размере чанка
  (550 КБ, Supabase-клиент).
- Гостевой сценарий (headless Chrome через CDP): «Локально», добавление пункта, reload —
  пункт и `localStorage` на месте; вход открывается как «Войти в Focus Planner», без
  «Google» и «Демо»; Escape закрывает; ошибок консоли нет.
- Таймер: пункт 1 мин с 59 отработанными, «Продолжить» → ноль → `done`, `spentSec = 60`,
  «Дальше» открывает следующий пункт плана.
- `spentSec`: пункт 50 мин с 50 отработанными, длительность уменьшена до 25 → сразу
  `spentSec = 1500`, карточка «25 мин · отработано 25 мин».
- Лимит названия: `maxlength=200` в форме добавления и редактирования.
- 360/1440/900 px: горизонтальной прокрутки нет, плашка 56/64 px, индикатор помещается.
- Ошибка сохранения (поддельная сессия, 401): карточка и кэш сохраняются, индикатор
  «Не сохранено», клик повторяет попытку и не теряет данные; после очистки — снова гость.
- Вход по коду и изоляция двух аккаунтов — вручную, см. ниже.
- По миграции в проекте три таблицы, триггер `on_auth_user_created`, функция
  `save_day(date, jsonb)` и 10 политик (4 + 4 + 2); SQL-проверки — ниже.

### Проверка после миграции

```sql
select relname, relrowsecurity
from pg_class
where relname in ('profiles', 'plan_days', 'plan_items')
order by relname;

select tablename, count(*) as policies
from pg_policies
where schemaname = 'public'
group by tablename
order by tablename;
```

Ожидание: у всех трёх таблиц `relrowsecurity = true`; политик `profiles` — 2,
`plan_days` — 4, `plan_items` — 4.

## Этапы

1. **Документы и миграция** — выполнено.
2. **Код входа:** `@supabase/supabase-js`, `useAuth`, `AuthScreen` без Google, `AccountMenu` —
   выполнено.
3. **Чтение:** `planRemote`, `planRepository`, кэш на пользователя, загрузка сегодняшнего
   дня, `authLoading` — выполнено.
4. **Запись:** `save_day`, debounce, очередь, миграция локального плана, фикс `spentSec`,
   лимит 200 — выполнено.
5. **Слияние и индикатор:** `MergePlanDialog`, `SyncStatus`, стили — выполнено.
6. **Проверки:** сборка и гостевой сценарий пройдены; вход, изоляция и второе устройство
   проверяются вручную.

## Что осталось вручную

- Настроить в Supabase Email OTP (6 цифр, срок 10 минут) и `{{ .Token }}` в шаблонах
  «Confirm sign up» и «Magic link or OTP», иначе письмо придёт ссылкой. Готовые шаблоны
  письма и порядок настройки — [supabase/email-templates/README.md](./supabase/email-templates/README.md).
  С 3 июня 2026 новые free-проекты не могут править шаблоны на встроенном SMTP: сначала
  нужен свой SMTP (подойдёт любой почтовый ящик — Яндекс, Mail.ru, Gmail — или Mailtrap
  для локальных тестов). Альтернатива без SMTP — вход по ссылке, но это меняет сценарий
  PRD и требует отдельного согласования.
- Добавить два тестовых адреса в Team или настроить SMTP: встроенный SMTP отправляет только
  адресам команды и не больше 2 писем в час.
- Пройти вход на двух аккаунтах, проверить сохранение и индикатор, изоляцию данных, reload и
  второе устройство.
- Визуально принять индикатор на 360/390/480/900/1440 px и диалог слияния.
