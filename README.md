# Focus Planner

Веб-приложение для планирования рабочего и учебного времени: план дня из сессий и
перерывов с индивидуальной длительностью и встроенный таймер.

**Опубликованная версия:** <https://arefi06.github.io/FocusPlaner/>

## Возможности

- план на сегодня: сессии и перерывы, длительность 1–180 минут, перестановка,
  редактирование и удаление пунктов;
- таймер: старт, пауза, продолжение, досрочное завершение, пропуск и статусы
  «выполнено / частично / пропущено»;
- гостевой режим: план хранится в `localStorage`, вход не требуется;
- вход по ссылке из письма или через Google, синхронизация плана с Supabase;
- адаптивная вёрстка для компьютера и телефона.

## Стек

React 19, Vite 8, JavaScript (JSX), Tailwind CSS 4, shadcn/ui и Radix UI,
Supabase (`@supabase/supabase-js`). Тесты — Vitest + Testing Library, smoke —
Playwright. Требования: Node.js 24+, pnpm 11+.

## Запуск

```bash
pnpm install
```

Скопируйте `.env.example` в `.env.local` и заполните публичные ключи Supabase:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

В браузер попадает только publishable key. Секретный ключ `sb_secret_…` и
`service_role` в проект добавлять нельзя. Без переменных окружения приложение
запускается в гостевом режиме, но вход и облачная синхронизация недоступны.

Запуск dev-сервера:

```bash
pnpm dev
# http://127.0.0.1:5173
```

Сборка и предпросмотр:

```bash
pnpm build
pnpm preview
# http://127.0.0.1:4173
```

Для проверки пути GitHub Pages сборка делается с `BASE_PATH`:

```bash
# PowerShell
$env:BASE_PATH = '/FocusPlaner/'
pnpm build
pnpm preview
# http://127.0.0.1:4173/FocusPlaner/

# bash
BASE_PATH=/FocusPlaner/ pnpm build
```

## Проверки

```bash
pnpm test           # unit- и компонентные тесты (Vitest)
pnpm test:smoke     # Playwright smoke по опубликованному сайту
pnpm check:secrets  # поиск секретов в src, supabase, dist и VITE_*
```

Smoke-тесты по умолчанию открывают опубликованный сайт. Для локальной сборки:

```bash
# PowerShell
$env:SMOKE_BASE_URL = 'http://127.0.0.1:4173/FocusPlaner/'
pnpm test:smoke

# bash
SMOKE_BASE_URL=http://127.0.0.1:4173/FocusPlaner/ pnpm test:smoke
```

Playwright использует установленный Chrome. Если нужен встроенный Chromium,
задайте `SMOKE_BROWSER_CHANNEL=chromium` и выполните `pnpm exec playwright install chromium`.

## Публикация

Публикация автоматизирована в `.github/workflows/ci.yml`:

1. `test` — `pnpm test` и `pnpm check:secrets`;
2. `build` — сборка с `BASE_PATH=/FocusPlaner/`, проверка base path, CSP и отсутствия
   секретов;
3. `deploy` — выкладка `dist/` в GitHub Pages;
4. `smoke` — Playwright-проверка уже опубликованного адреса.

Любой push в `main` проходит эти шаги. В GitHub Actions должны быть заданы секреты
`VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY`, а в настройках репозитория —
Pages с источником «GitHub Actions».

## Основной сценарий для проверки

1. Открыть <https://arefi06.github.io/FocusPlaner/>.
2. Добавить сессию (например, 25 минут) и перерыв (10 минут), поменять их порядок.
3. Нажать «Старт», поставить таймер на паузу и завершить его.
4. Вернуться к плану и обновить страницу — пункты, порядок, статус и отработанное
   время сохраняются.
5. При необходимости войти через Google и проверить, что план синхронизируется.

Для внешних проверяющих основной вход — Google: без собственного SMTP Supabase
отправляет письма со ссылкой только адресам команды проекта.

## Структура

```text
src/
  App.jsx, main.jsx, constants.js, storage.js
  components/        экраны, карточки, формы, UI-компоненты
  hooks/             состояние плана, таймер, авторизация
  data/              работа с Supabase и локальным репозиторием
  lib/               клиент Supabase и утилиты
  utils/             чистые функции времени
  styles.css         токены оформления и раскладка
supabase/migrations/ SQL-схема, RLS и RPC save_day
tests/               Vitest-тесты и Playwright smoke
scripts/             проверка секретов
```

## Документация

- [PRD.md](./PRD.md) — требования и границы версий;
- [DESIGN.md](./DESIGN.md) — визуальные токены и правила интерфейса;
- [ARCHITECTURE.md](./ARCHITECTURE.md) — архитектура и потоки данных;
- [TEST-PLAN.md](./TEST-PLAN.md) — план тестирования;
- [SECURITY-AUDIT-2026-12-13.md](./SECURITY-AUDIT-2026-12-13.md) — аудит безопасности;
- [PLAN-v1.27-security.md](./PLAN-v1.27-security.md) — внесённые правки по безопасности;
- [AGENTS.md](./AGENTS.md) — правила разработки и подробные команды окружения.

## Безопасность

RLS включён на всех таблицах Supabase, роль `anon` не имеет прав на таблицы и
`save_day`, запись идёт через RPC с `auth.uid()`. В клиенте используется только
publishable key. В production-сборку добавляются CSP и `Referrer-Policy`, а CI
проверяет сборку на отсутствие секретов. Подробности и остаточные риски — в
[SECURITY-AUDIT-2026-12-13.md](./SECURITY-AUDIT-2026-12-13.md).
