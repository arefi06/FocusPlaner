# PLAN v1.26 — CI/CD и публикация на GitHub Pages

Дата: 2026-12-13. Статус: workflow и правки готовы локально; push, включение Pages и
первый деплой выполняет пользователь.

## Задача

- Проверять pull request: тесты и production-сборка.
- Публиковать сборку при push в `main` только после успешных проверок.
- Разместить сайт на GitHub Pages: `https://arefi06.github.io/FocusPlaner/`.
- Сверить папку сборки и путь к ресурсам, чтобы ассеты и возврат после входа не ломались
  на подпути `/FocusPlaner/`.

## Решение

- **Хостинг:** GitHub Pages, проект публикуется из Actions, а не из ветки.
- **Папка сборки:** `dist/`; workflow передаёт её в `actions/upload-pages-artifact`.
- **Путь ресурсов:** `vite.config.js` читает `BASE_PATH`; в CI задан
  `BASE_PATH=/FocusPlaner/`. Локально и в preview по умолчанию остаётся `/`.
- **Возврат после входа:** `useAuth` строит `redirectTo` от `import.meta.env.BASE_URL`,
  а не от `window.location.origin`. На Pages origin — `https://arefi06.github.io`, без
  `/FocusPlaner/`, поэтому прежний вариант уводил письмо и Google на корень домена.
- **Workflow:** `.github/workflows/ci.yml`.
  - `pull_request`: `test` → `build`.
  - `push` в `main`: `test` → `build` → `deploy` (GitHub Pages).
  - `deploy` использует environment `github-pages` и permissions `pages: write`,
    `id-token: write`.
  - `build` до сборки отклоняет `sb_secret_`/`service_role` в значениях secrets,
    чтобы ключ не попал в `dist`; после сборки проверяет, что в `dist/index.html` есть
    `/FocusPlaner/assets/`, а в `dist` нет реального ключа `sb_secret_…`. Литерал
    `sb_secret_` внутри `@supabase/supabase-js` — не ключ и не считается ошибкой.
- **Секреты:** `VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY` — только имена;
  значения хранятся в GitHub Actions secrets и в логи не выводятся. `service_role`
  не добавляется.

## Изменённые файлы

- `vite.config.js` — `base` из `BASE_PATH`.
- `src/hooks/useAuth.js` — `getRedirectTo()` от `BASE_URL` для письма и Google.
- `tests/hooks/useAuth.test.js` — ожидаемый redirect с завершающим `/`.
- `.github/workflows/ci.yml` — проверки, сборка, артефакт и деплой.
- `AGENTS.md` — команды тестов, CI/CD и актуальное состояние Git.
- `PRD.md` §10.5 — production URL и Redirect URLs Supabase.

## Проверки

- `vitest run`: 15 файлов, 146 тестов — зелёные.
- `BASE_PATH=/FocusPlaner/ vite build` — без ошибок.
- `dist/index.html`: скрипт и стили ссылаются на `/FocusPlaner/assets/…`.
- CSS: шрифты отдаются по `/FocusPlaner/assets/…`, внешних CDN нет.
- `vite preview` с тем же `BASE_PATH`: `/FocusPlaner/`, JS, CSS и woff2 — HTTP 200.
- В `dist` нет реального ключа `sb_secret_…` и `service_role`; литерал `sb_secret_`
  из библиотеки Supabase не считается ключом.
- Workflow локально не запускался: для первого прогона нужен push.

## Что осталось вручную

1. Включить Pages: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Добавить Actions secrets с именами `VITE_SUPABASE_URL` и
   `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Защитить `main`: **Settings → Branches → Add branch protection rule**; включить
   «Require status checks to pass before merging» и выбрать `test` и `build`.
4. В Supabase **Authentication → URL Configuration**: Site URL
   `https://arefi06.github.io/FocusPlaner/`, в Redirect URLs добавить тот же адрес
   (с завершающим `/`) и `http://localhost:5173`.
5. В Google Cloud Authorized redirect URI не меняется — это callback Supabase
   `https://<project-ref>.supabase.co/auth/v1/callback`.
6. Сделать push в `main` и проверить Actions → CI/CD → `deploy`, затем открыть
   `https://arefi06.github.io/FocusPlaner/` и пройти вход по ссылке и через Google.

## Ограничения

- Для приватного репозитория GitHub Pages требует платный план; для публичного —
  доступен на Free.
- SPA без роутера, поэтому fallback `404.html` не нужен; прямых deep links нет.
- `deploy` не запускается для pull request и не публикует сборку из PR.
