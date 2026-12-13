# PLAN v1.27 — безопасность перед публикацией для оценки

Дата: 2026-12-13. Статус: **код и документация выполнены**; настройки Supabase, Google
Cloud и GitHub и живой вход — вручную.

## Задача

Перед тем как открыть учебный проект другим людям для оценки, проверить хранение секретов,
права на данные, вход, восстановление доступа и адреса возврата; убрать то, что можно
исправить в коде, и зафиксировать принятые риски. Полный аудит — в
[SECURITY-AUDIT-2026-12-13.md](./SECURITY-AUDIT-2026-12-13.md).

Решение владельца (2026-12-13):

- остаёмся на `implicit`, PKCE не внедряем;
- отдельный домен не нужен, общий origin `arefi06.github.io` — принятый риск;
- юридический контур (политика, согласие, экспорт, удаление), восстановление аккаунта и свой
  SMTP — вне объёма: проект учебный, открывается для оценки;
- для внешних оценщиков основной вход — Google с **Published** consent screen.

## Что сделано

### 1. Запросы плана фильтруются по `user_id` (D1)

- `src/data/planRemote.js`: `fetchDay`, `fetchAllDays` и `hasAnyDays` получили
  `.eq('user_id', userId)`. RLS остаётся вторым барьером, но теперь ошибка в политике не
  приведёт к выгрузке чужих строк на клиент.
- `tests/data/planRemote.test.js` — новый тест: проверяет фильтр для всех трёх запросов.

### 2. Выход очищает все локальные данные (D2)

- `src/storage.js`: `clearAppState()` удаляет гостевой план, кэши всех пользователей,
  маркеры `linked` и `pre-cloud`-бэкапы; токен `focus-planner.auth.*` не трогает — им
  управляет Supabase.
- `pruneBackups()` удаляет бэкапы старше 7 дней и битые ключи; вызывается при загрузке и
  перед созданием нового бэкапа в `src/data/planRepository.js`.
- `clearLocal()` теперь вызывает `clearAppState()`; выход больше не оставляет названия
  планов в браузере.
- Тесты: `tests/unit/storage.test.js` (B15), `tests/data/repository.test.js` (R13).

### 3. CSP и Referrer-Policy в сборке (A3, A1-митигация)

- `vite.config.js`: плагин `securityMeta` добавляет в `dist/index.html` только при сборке:
  `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'`,
  `style-src 'self' 'unsafe-inline'`, `img-src 'self' data:`, `font-src 'self' data:`,
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co`, `base-uri 'none'`,
  `form-action 'self'`, `object-src 'none'`) и `Referrer-Policy:
  strict-origin-when-cross-origin`.
- В dev CSP не добавляется: Vite/React Refresh вставляют inline-скрипты, которые строгая
  политика заблокировала бы.
- `font-src` пришлось расширить до `data:`: Vite инлайнит маленький шрифт в CSS data-URI;
  первый прогон smoke поймал это как CSP-ошибку.
- `frame-ancestors` через meta не работает; кликджекинг остаётся принятым риском без
  прокси/Cloudflare.

### 4. Проверка секретов в CI (S2)

- `scripts/check-secrets.mjs`: сканирует `src`, `supabase`, `dist`, `index.html`,
  `vite.config.js`, `package.json`, `.env.example` и все `VITE_*` из окружения. Ищет
  `sb_secret_…`, `SUPABASE_SERVICE_ROLE_KEY` и JWT с `role: "service_role"` (payload
  декодируется). Секреты в лог не печатаются — только префикс.
- `package.json`: скрипт `check:secrets`.
- `.github/workflows/ci.yml`: проверка в job `test` и после сборки в `build`; плюс grep CSP
  в `dist/index.html`.
- `tests/unit/secrets.test.js` — тесты на чистый текст, `sb_secret_`, `service_role` JWT,
  `anon` JWT и имя переменной.

### 5. Архив больше не в git (S1)

- `focus-planner-v0.1.0-2026-11-22.zip` и `.sha256` убраны из индекса (`git rm --cached`);
  файлы остались на диске, но игнорируются `.gitignore` (`focus-planner-*.zip`).
- В архиве был старый `mockAuth.js` с кодом `123456`; секретов внутри не найдено, но
  хранить бинарник в репозитории и сканировать его CI не мог.

### 6. Документация адресов возврата (O1)

- `supabase/email-templates/README.md`: Site URL — прод; Redirect URLs — точные адреса без
  wildcard; отдельно сказано, что для оценки нужен Published consent screen.
- `PRD.md` §10.1/§10.2/§10.5/§10.6: очистка выхода, фильтр `user_id`, CSP, `check:secrets`,
  Google для оценщиков, точные Redirect URLs.
- `AGENTS.md`: устойчивые правила по CSP, `check:secrets`, очистке выхода и проверкам.

## Изменённые файлы

- `src/storage.js` — `clearAppState`, `pruneBackups`, префиксы ключей.
- `src/data/planRepository.js` — очистка при выходе, TTL бэкапов.
- `src/data/planRemote.js` — `.eq('user_id', userId)`.
- `vite.config.js` — CSP/Referrer-Policy только в build.
- `scripts/check-secrets.mjs` — новый.
- `.github/workflows/ci.yml` — `check:secrets` в test и build, grep CSP.
- `.gitignore` — zip-архивы.
- `package.json` — скрипт `check:secrets`.
- `tests/data/planRemote.test.js`, `tests/unit/secrets.test.js` — новые.
- `tests/unit/storage.test.js`, `tests/data/repository.test.js`, `tests/unit/config.test.js` —
  обновлены.
- `PRD.md`, `AGENTS.md`, `ARCHITECTURE.md`, `supabase/email-templates/README.md`,
  `SECURITY-AUDIT-2026-12-13.md`.
- Git: удалены из индекса `focus-planner-v0.1.0-2026-11-22.zip` и `.sha256`.

## Проверки

- `vitest run` — **158 тестов, 17 файлов, все зелёные** (после добавления теста CSP).
- `vite build` с `BASE_PATH=/FocusPlaner/` — без ошибок; в `dist/index.html` есть CSP и
  Referrer-Policy; предупреждение только о размере чанка (552 kB).
- `scripts/check-secrets.mjs` — `ok` на исходниках и на `dist`.
- Playwright smoke на локальной сборке (`SMOKE_BASE_URL=http://127.0.0.1:4173/FocusPlaner/`) —
  3/3: план и reload, таймер, гостевой оверлей; консоль без CSP-ошибок.
- `pnpm audit --prod` — известных уязвимостей нет (до правок; зависимости не менялись).

## Что осталось вручную

1. **Supabase → Authentication → URL Configuration:** Site URL —
   `https://arefi06.github.io/FocusPlaner/`; Redirect URLs — прод,
   `http://localhost:5173`, `http://127.0.0.1:5173`, при необходимости `:4173`; без
   wildcard. Проверить вход на проде.
2. **Google Cloud → OAuth consent screen:** перевести из Testing в Published (scopes
   `email profile`), иначе внешние оценщики не войдут. Redirect URI — Supabase callback.
3. **Supabase → Sessions / Rate Limits:** зафиксировать JWT expiry, refresh rotation, OTP
   expiry, лимиты; для оценки достаточно разумных значений по умолчанию.
4. **GitHub и Supabase:** 2FA, минимум owners, branch protection на `main` (PR + review +
   CI), запрет force-push.
5. **Живой вход:** Google из инкогнито не из test users; после возврата — «Аккаунт», план
   синхронизируется, reload сохраняет сессию. Почтовый вход для внешних адресов не
   заработает без SMTP — это ожидаемо.
6. **Два аккаунта A/B:** A не читает и не меняет B; после выхода в localStorage нет данных
   плана; `save_day` без JWT отклоняется.

## Вне объёма (решение владельца)

- L1: политика конфиденциальности, согласие, экспорт и удаление аккаунта.
- R1: восстановление аккаунта и смена email.
- O3: свой SMTP, SPF/DKIM/DMARC.
- A2: отдельный домен и изоляция origin.
- PKCE: остаёмся на implicit; токены в URL/localStorage — принятый риск, снижаем CSP и
  коротким TTL.

## Остаточные риски

- Любой другой проект на `arefi06.github.io` может читать `focus-planner.auth.v2` и кэш;
  это следствие общего origin, а не ошибка кода.
- CSP не защищает от кликджекинга (`frame-ancestors` в meta игнорируется).
- При implicit-потоке токены проходят через URL; CSP снижает последствия XSS, но не убирает
  риск полностью.
- Почтовый вход в интерфейсе остаётся, хотя без SMTP он работает только для адресов Team;
  оценщикам нужно использовать Google.
- `dist/` — артефакт; сборка с CSP проверяется в CI, но не коммитится.
- Zip-архив убран из текущего дерева, но остаётся в истории git. Секретов в нём не было;
  если понадобится полностью вычистить историю, это отдельная операция с перезаписью
  (filter-repo) и согласованием.
