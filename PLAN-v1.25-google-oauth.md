# PLAN v1.25 — вход через Google

Дата: 2026-12-13. Статус: **выполнено** (код и документация); вход реальным Google-аккаунтом
и проверка двух аккаунтов — вручную.

## Задача

Пользователь подключил Google как OAuth-провайдер в Supabase (Authentication → Providers →
Google) и попросил добавить в интерфейс кнопку входа через Google-аккаунт. До этого вход был
только по ссылке из письма, а PRD §10.3 относил Google к следующему этапу.

## Решение

- На шаге почты в карточке входа над полем появляется вторичная кнопка
  **«Продолжить с Google»**: белая, 44 px, на всю ширину, с официальным четырёхцветным
  логотипом 18 px. Ниже — разделитель «или», затем прежние поле почты и основная кнопка
  «Продолжить». Акцент остаётся только у основной кнопки.
- Вход — `supabase.auth.signInWithOAuth({ provider: 'google' })` с `redirectTo =
  window.location.origin` и `queryParams: { prompt: 'select_account' }`, чтобы Google
  показывал выбор аккаунта. Клиент живёт в `implicit`-потоке, поэтому Supabase не добавляет
  `code_challenge`, а возвращает токены в hash; `detectSessionInUrl` создаёт сессию, как и
  после ссылки из письма. `skipBrowserRedirect` не используется: библиотека сама делает
  `window.location.assign`.
- Во время перехода кнопка подписана «Переходим в Google…», получает `aria-busy` и
  блокируется; кнопка почты на это время тоже недоступна.
- Ошибки OAuth — плашкой `skipped-soft`/`skipped-ink` под кнопкой Google:
  - `provider is not enabled` / `unsupported provider` → «Вход через Google не включён в
    Supabase…»;
  - `redirect_uri_mismatch` → «Google не разрешает адрес возврата…»;
  - `access_denied` / `user denied` → «Вход через Google отменён. Попробуйте ещё раз.».
- Возврат после отмены Google читается тем же `readAuthLinkError` в `supabase.js`, поэтому
  `App` сам открывает экран входа с сообщением. Раньше любой `access_denied` показывал
  «Ссылка истекла или уже использована» — теперь это только `otp_expired`.
- Меню аккаунта уже подписывало способ `google` как «Google»; дополнительных правок не
  потребовалось.
- Удалены мёртвые стили демо-входа `.auth-demo*` и старого шага `.auth-google-*`; класс
  `.auth-divider` теперь используется по назначению.
- Google-аккаунт с email, который уже есть в проекте, Supabase связывает с существующим
  пользователем (политика «link identities by email» включена по умолчанию).

## Изменённые файлы

- `src/components/GoogleIcon.jsx` — новый: официальный логотип Google, 4 path, `aria-hidden`.
- `src/components/AuthScreen.jsx` — кнопка Google, разделитель «или», состояние `googleBusy`,
  блокировка почты во время перехода, ошибка `oauth`.
- `src/hooks/useAuth.js` — `signInWithGoogle`, `redirectTo`, `prompt=select_account`.
- `src/auth/errors.js` — сообщения про провайдера, redirect URI, отмену; `access_denied`
  больше не выдаётся за истёкшую ссылку.
- `src/styles.css` — `.auth-sso`, `.auth-google`, `.auth-sso-error`; удалены `.auth-demo*`
  и старые `.auth-google-*`.
- `PRD.md`, `DESIGN.md` (ревизия 22), `AGENTS.md`, этот план.

## Проверки

- `vite build` — без ошибок, 2238 модулей; предупреждение только о размере чанка.
- Конфигурация Supabase проверена запросом `GET /auth/v1/authorize?provider=google` из Node:
  `302` на `accounts.google.com` с `client_id`, `redirect_uri=https://<ref>.supabase.co/auth/v1/callback`,
  `scope=email profile` — провайдер включён и настроен. Отдельно проверено, что
  `prompt=select_account` доходит до Google, а не отбрасывается Supabase.
- Headless Chrome (CDP, preview `http://127.0.0.1:4173`) — 31/31:
  - гость → «Войти»: заголовок, кнопка «Продолжить с Google», 4 цветных path, «или», поле
    почты, «Продолжить»; кнопка 44 px, на всю ширину (350/350 px на десктопе, 308/308 px на
    390 px), белая с рамкой `#E6E8F2`, текст `#16142A`; фокус на поле почты, `body` заблокирован;
  - 390 px: горизонтальной прокрутки нет, карточка и кнопка влезают;
  - Escape закрывает вход, фокус возвращается на «Войти»;
  - клик по Google перехвачен CDP: URL содержит `provider=google`,
    `redirect_to=http://127.0.0.1:4173`, `prompt=select_account`, без `code_challenge`;
  - возврат по redirect не ломает экран, оверлей закрыт, гость снова видит «Войти»;
  - консоль без ошибок.
- Сообщения об ошибках проверены Node-импортом `src/auth/errors.js` (6/6).
- Скриншоты — `.tmp-v1.25-shots/auth-google-1280.png`, `auth-google-390.png` (артефакты
  проверки, не часть приложения).

Не проверено вживую: реальный вход в Google-аккаунт, согласие, возврат с токенами и второй
аккаунт — для этого нужен браузер с настоящей Google-сессией.

## Что осталось вручную

1. **Google Cloud → Credentials → OAuth 2.0 Client:** Authorized redirect URI ровно
   `https://<project-ref>.supabase.co/auth/v1/callback` (не адрес приложения).
2. **Supabase → Authentication → URL Configuration:** Redirect URLs содержат адрес, на
   котором открыто приложение: `http://localhost:5173`, `http://127.0.0.1:5173`,
   при необходимости `http://localhost:4173` и `http://127.0.0.1:4173`.
3. **Supabase → Providers → Google:** Client ID и Client Secret заполнены, провайдер включён.
4. Пройти вход реальным аккаунтом: «Войти» → «Продолжить с Google» → выбор аккаунта →
   возврат; проверить, что в шапке «Аккаунт», в меню email и «Google», план синхронизируется,
   reload сохраняет сессию, выход работает.
5. Проверить отмену на экране Google: возврат на вход с сообщением «Вход отменён…», ошибки
   консоли нет.
6. Проверить вход Google-аккаунтом с email, который уже входил по ссылке: должен открыться
   тот же пользователь и тот же план, без второго аккаунта.

## Замечание по безопасности

Оставлен `implicit`-поток, общий с входом по ссылке: токены приходят в hash. Для Google это
типовая схема Supabase; при переходе на PKCE ссылка из письма перестанет открываться в другом
браузере, поэтому поток меняется только вместе с решением по magic link.
