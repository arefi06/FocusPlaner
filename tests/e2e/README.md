# Playwright smoke

Три приоритетных сценария для `https://arefi06.github.io/FocusPlaner/`:

1. **План** — добавить сессию 25 мин и перерыв 10 мин, проверить сводку и бейджи,
   переставить перерыв наверх через меню, перезагрузить страницу и убедиться, что
   порядок и сводка сохранились.
2. **Таймер** — сессия 1 мин: старт, пауза (время не идёт), продолжение, полное
   завершение, статус «Выполнено» и сохранение после reload. Часы страницы управляются
   через `page.clock`, поэтому реального ожидания минуты нет.
3. **Вход** — гостевой оверлей, отсутствие поля пароля, локальная валидация почты,
   закрытие по Escape с возвратом фокуса. Письмо не отправляется.

В приложении нет входа по паролю (только magic link и Google), поэтому
`SMOKE_TEST_EMAIL` / `SMOKE_TEST_PASSWORD` не используются. Секреты не нужны.

## Запуск

Из корня проекта, если `pnpm` доступен в терминале:

```powershell
pnpm run test:smoke
```

В окружении DSH (Node не в PATH):

```powershell
$node = "C:\Users\arefi\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
& $node "node_modules\@playwright\test\cli.js" test
```

По умолчанию используется установленный Chrome (`channel: chrome`). Для встроенного
Chromium: `$env:SMOKE_BROWSER_CHANNEL = 'chromium'`, затем
`playwright install chromium`.

## Локальная сборка

```powershell
$env:BASE_PATH = '/FocusPlaner/'
& $node "node_modules\vite\bin\vite.js" build
& $node "node_modules\vite\bin\vite.js" preview   # http://127.0.0.1:4173/FocusPlaner/

$env:SMOKE_BASE_URL = 'http://127.0.0.1:4173/FocusPlaner/'
& $node "node_modules\@playwright\test\cli.js" test
```

## CI

В `.github/workflows/ci.yml` job `smoke` идёт после `deploy` и только на push в `main`.
Адрес берётся из `deploy.outputs.page_url`, поэтому тест идёт по только что
опубликованной версии, а не по захардкоженному адресу.

Секреты для smoke сейчас не нужны: входа по паролю в приложении нет. Поэтому
`SMOKE_TEST_EMAIL` / `SMOKE_TEST_PASSWORD` не передаются и отдельное GitHub
Environment не используется. Из уже существующих секретов для `build` остаются
`VITE_SUPABASE_URL` и `VITE_SUPABASE_PUBLISHABLE_KEY`; для smoke новых нет.
`deploy` по-прежнему использует environment `github-pages`.

Если в приложении появится парольный вход: создайте environment `smoke`
(Settings → Environments), добавьте `SMOKE_TEST_EMAIL` и `SMOKE_TEST_PASSWORD`
как environment secrets, укажите `environment: smoke` в job `smoke` и передайте
эти два секрета только в `env` шага запуска теста. Не выносите их в `env` job
или workflow. Отчёт Playwright при падении сохраняется в artifact
`playwright-report`.

## Где смотреть результат и шаг падения

- HTML-отчёт: `playwright-report/index.html`. Открыть:
  `& $node "node_modules\@playwright\test\cli.js" show-report`.
  В отчёте у упавшего теста виден текст ошибки, строка в spec-файле и `Call log`
  последнего действия — это и есть шаг, на котором тест остановился.
- Трейс: `test-results\<имя-теста>\trace.zip` (пишется при падении). Открыть:
  `& $node "node_modules\@playwright\test\cli.js" show-trace "test-results\<...>\trace.zip"`.
  В Trace Viewer слева пошаговая лента действий; у каждого шага есть DOM-снимок
  «до/после» и консоль — видно, на каком действии всё встало.
- Пошаговая отладка: `... test --debug` (Inspector) или `... test --ui` (UI Mode).
- Скриншоты успешных сценариев приложены к отчёту как attachments; при падении
  Playwright сам снимает скриншот.
