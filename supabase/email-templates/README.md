# Письмо входа: ссылка

Focus Planner входит по ссылке из письма (magic link): `signInWithOtp`, затем Supabase
присылает стандартное письмо с `{{ .ConfirmationURL }}`, переход по ссылке открывает
приложение и создаёт сессию. Кода из шести цифр больше нет, `{{ .Token }}` не нужен.

Править шаблоны для входа **не требуется**: стандартные шаблоны Supabase уже содержат
ссылку. Файлы ниже нужны, только если шаблоны когда-то заменили на код и теперь нужно
вернуть ссылку.

> **Ограничение free-плана.** С 3 июня 2026 новые free-проекты не могут менять шаблоны
> писем без своего SMTP ([changelog](https://supabase.com/changelog/46599-changes-to-email-template-customisation-on-free-tier)).
> Для входа по ссылке это не мешает: стандартный шаблон уже правильный. Если шаблон был
> заменён на код и вы хотите его вернуть, сначала подключите свой SMTP (раздел ниже).

## Если нужно вернуть стандартное письмо

1. **Authentication → Emails → Magic Link** и **Confirm signup**.
2. Subject: `Вход в Focus Planner`.
3. Body — HTML из [magic-link.html](./magic-link.html) (для обоих шаблонов).
4. Сохранить и проверить: в письме одна кнопка «Войти в Focus Planner», без цифр кода.

## Адреса приложения в Supabase

**Authentication → URL Configuration**:

- **Site URL**: `https://arefi06.github.io/FocusPlaner/` (прод).
- **Redirect URLs** — точные адреса, без wildcard:
  - `https://arefi06.github.io/FocusPlaner/`
  - `http://localhost:5173`
  - `http://127.0.0.1:5173`
  - `http://localhost:4173` и `http://127.0.0.1:4173` — для `vite preview`.

Если адрес не разрешён, Supabase подставит Site URL, и ссылка может открыть не тот адрес.
С `implicit`-потоком токены возвращаются в hash, поэтому широкий wildcard в Redirect URLs
опасен: токены можно увести на чужой сайт.

Для оценки без своего SMTP основной вход — Google: consent screen должен быть **Published**
(не Testing), иначе внешние адреса не войдут. Встроенный SMTP отправляет письма только
адресам Team и около 2 писем в час.

## Свой SMTP (для доставки)

Для входа по ссылке всё равно нужно, чтобы письмо дошло. Встроенный SMTP отправляет только
адресам из Team и около 2 писем в час. Свой SMTP включается в
**Authentication → Emails → SMTP Settings**.

Поля формы:

| Поле | Что вводить |
| --- | --- |
| Host | адрес SMTP-сервера провайдера |
| Port | `465` (SSL) или `587` (STARTTLS) |
| Username | логин; у большинства — полный адрес ящика |
| Password | пароль приложения или SMTP-ключ, **не** пароль от почты |
| Sender email | адрес в поле From; провайдер должен разрешать с него отправку |
| Sender name | `Focus Planner` |

Готовые значения:

- **Яндекс Почта:** `smtp.yandex.ru`, порт `465`, логин — полный адрес, пароль —
  пароль приложения (Яндекс ID → Безопасность → Пароли приложений), в настройках
  ящика включён доступ почтовым программам. Sender email — этот же ящик.
- **Mail.ru:** `smtp.mail.ru`, порт `465`, полный адрес, пароль для внешних приложений.
- **Gmail:** `smtp.gmail.com`, порт `465` или `587`, пароль приложения (нужна
  двухфакторная аутентификация). From — только сам gmail-адрес.
- **Brevo:** `smtp-relay.brevo.com`, порт `587`, логин — email аккаунта, пароль —
  SMTP-ключ (SMTP & API → SMTP keys); отправителя подтвердить.
- **SendGrid:** `smtp.sendgrid.net`, порт `587`, логин `apikey`, пароль — API key;
  подтвердить Single Sender.
- **Resend:** `smtp.resend.com`, порт `465`, логин `resend`, пароль — API key; нужен
  свой домен.

### Mailtrap

- **Sandbox** (только тесты, письма не уходят наружу): `sandbox.smtp.mailtrap.io`, порт
  `587`, логин и пароль — из **Email Testing → Inbox → SMTP Settings**. Ссылку видно в
  письме в интерфейсе Mailtrap.
- **Live Sending** (`live.smtp.eu.mailtrap.io`): требует домен, подтверждённый в
  **Domains**; From должен быть на этом домене. Иначе ответ
  `550 5.7.1 Sending from domain … is not allowed`. Адрес `smtp@mailtrap.io` в Sender
  email не подойдёт — это чужой домен.

Пароль хранится в Supabase и в `.env.local` не нужен. Ошибка `550` означает, что Sender
email не разрешён у провайдера, `535` — неверный логин или пароль.
