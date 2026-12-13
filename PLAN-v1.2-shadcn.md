# План v1.2: переход Focus Planner на shadcn/ui

Статус: выполнен 2026-11-08; миграция завершена, автоматические проверки пройдены, ожидается ручная визуальная приёмка.
Дата: 2026-11-08. Связанные документы: [PRD.md](./PRD.md), [PLAN-v1.1.md](./PLAN-v1.1.md).

Предыдущий план [PLAN-v1.1.md](./PLAN-v1.1.md) не переписывается этим файлом. Здесь зафиксирован только план перехода на shadcn/ui.

## 1. Цель и границы

Перевести элементы интерфейса Focus Planner на shadcn/ui, сохранив:

- функции и пользовательский сценарий;
- все тексты;
- общую компоновку;
- данные в `localStorage` (`focus-planner.v1`);
- текущую бизнес-логику таймера, статусов и плана.

### Границы этапа сохранения плана

На этапе сохранения плана был создан **только документ** `PLAN-v1.2-shadcn.md`. Код, `package.json`, `vite.config.js`, `index.html`, `src/**`, `PRD.md` и `PLAN-v1.1.md` не менялись. Зависимости не устанавливались, localStorage не затрагивался.

После отдельного согласования миграция выполнена; результат и проверки — в разделе 13.

### Критерии этапа сохранения плана

- [x] `PLAN-v1.2-shadcn.md` создан.
- [x] `PLAN-v1.1.md` не изменён.
- [x] На момент сохранения плана `package.json`, `src/**`, `vite.config.js`, `index.html` не изменялись.
- [x] На момент сохранения плана новые пакеты не устанавливались.
- [x] В документе зафиксированы решения, зависимости, этапы и проверки.

## 2. Проверка доступности shadcn/ui

Проверено на временной копии проекта:

- `shadcn` CLI **4.23.0** запускается; требуется Node `>= 20.18.1`, в окружении **Node 24.21.0**.
- Registry `ui.shadcn.com` доступен, компоненты скачиваются.
- `@tailwindcss/vite` **4.3.5** поддерживает Vite `^5.2 || ^6 || ^7 || ^8`; в проекте **Vite 8.3.6**.
- JavaScript поддерживается: при `"tsx": false` CLI генерирует `.jsx`, а не `.tsx`.
- Временный проект с `shadcn init -b radix -p nova` создал `components.json` с `"tsx": false`; `shadcn add` сгенерировал 10 `.jsx`-компонентов; `vite build` прошёл успешно.
- Временные файлы и кэш удалены; реальный проект не изменялся.

Ограничение окружения: CLI запускает pnpm дочерним процессом, а Vite 8 на Windows вызывает `net use`; для установки и сборки в DSH нужен полный доступ. Это не влияет на код приложения.

## 3. Аудит интерфейса и карта замен

Смотрены оба экрана: пустой план, список из 5 карточек (задача/перерыв, `done`/`partial`/`skipped`) и экран сессии.

| Сейчас | Компонент shadcn | Что сохраняется |
|---|---|---|
| `button.primary`, `.ghost`, `.link`, `.icon`, `.small` | `Button` с вариантами `default`, `outline`, `ghost`, `link` и размерами `sm`, `icon` | Подписи, `disabled`, `title`, `aria-label`, `type="button"` |
| Поля названия в [AddItemForm.jsx](./src/components/AddItemForm.jsx) и [PlanItemCard.jsx](./src/components/PlanItemCard.jsx) | `Input` | Placeholder, `aria-label`, `autoFocus`, `autoComplete`, `id` |
| Поле «Своё: … мин» в [DurationPicker.jsx](./src/components/DurationPicker.jsx) | `Input type="number"` + `Label` | `min`, `max`, `inputMode`, ограничение 1–180, возврат значения при пустом поле |
| Статус в [PlanItemCard.jsx](./src/components/PlanItemCard.jsx) | `Select` + `SelectTrigger` + `SelectContent` + `SelectItem` | Те же 5 статусов и тексты |
| Бейджи типа, статуса и «Следующий» | `Badge` | Тексты и цвета |
| Переключатель «Задача / Перерыв» | `ToggleGroup` + `ToggleGroupItem` | Два варианта, `aria-pressed`, запрет снятия выбора |
| Пресеты длительности (чипы) | `Button` с `variant="outline"` и активным классом | Значения 15/25/45/50/90 и 5/10/15, подписи «N мин» |
| Прогресс-бар сессии | `Progress` | Значение 0–100, `aria-label="Прогресс сессии"`, толщина 10 px |
| Подписи «Статус», «Своё:», «мин» | `Label` / обычный `span` | Тексты и визуальный вес |

### Отметка выполнения

По решению пользователя отдельный `Checkbox` не добавляется. В текущем интерфейсе его нет: выполнение — это статус `done`, который ставится автоматически по таймеру или вручную через `<select>`. В плане:

- `<select>` заменяется на `Select` с теми же пятью статусами;
- бейдж «Выполнено» заменяется на `Badge`;
- сценарий ручной смены статуса не меняется.

### Что осознанно не заменяется в этом проходе

- **`Card`** — добавляет свою flex-сетку, `gap` и `padding`; замена `article.card` / `section.session-card` сдвинет компоновку.
- **`Empty`** — меняет структуру пустого состояния.
- **`AlertDialog`** — сейчас подтверждения идут через `window.confirm`; замена меняет сценарий.
- **`Separator`, `Tooltip`, `DropdownMenu`, `Tabs`** — либо не подходят по смыслу, либо требуют менять структуру карточки.

## 4. Что сохраняется

- **Функции и сценарий:** добавление, редактирование, удаление, перемещение, старт, пауза, досрочное завершение, пропуск, «К плану», «Дальше», автозавершение, ручные статусы, смена дня.
- **Тексты:** все подписи, placeholder’ы, статусы, сообщения `window.confirm` и строки сводки остаются дословно.
- **Данные:** ключ `focus-planner.v1`, `version: 1`, поля `id`, `type`, `title`, `durationMin`, `status`, `spentSec`, `order`, `activeDate`, `updatedAt` не меняются. Миграция данных не нужна; старый localStorage читается как есть.
- **Логика:** `useDayPlan`, `useSessionTimer`, `storage.js`, `constants.js`, `utils/time.js` и `App.jsx` не переписываются.
- **Компоновка:** остаются `.app`, шапка, список карточек, сводка, форма добавления и экран сессии; меняются только внутренние контролы.
- **Публичный API и схема данных:** изменений нет. Новые поля, ключи и маршруты не появляются.

## 5. Зависимости

| Пакет | Версия | Куда | Зачем |
|---|---:|---|---|
| `tailwindcss` | 4.3.5 | devDependencies | Tailwind v4 |
| `@tailwindcss/vite` | 4.3.5 | devDependencies | Vite-плагин Tailwind |
| `tw-animate-css` | 1.4.0 | devDependencies | Анимации `Select` |
| `shadcn` | 4.23.0 | devDependencies | CLI и `shadcn/tailwind.css` с custom variants |
| `cn` | 0.5.2 | dependencies | Слияние классов; заменяет `clsx` + `tailwind-merge` |
| `class-variance-authority` | 0.7.1 | dependencies | Варианты `Button`, `Badge`, `Toggle` |
| `radix-ui` | 1.8.1 | dependencies | `Select`, `ToggleGroup`, `Progress`, `Label`, `Slot` |
| `lucide-react` | 1.70.0 | dependencies | Иконки `Chevron`/`Check` внутри компонентов |
| `@fontsource-variable/geist` | 5.3.0 | **не добавляем** | Иначе изменится шрифт; сохраняем Segoe UI |

Отдельные `@radix-ui/react-*`, `clsx`, `tailwind-merge`, `postcss` и `autoprefixer` не нужны: в shadcn v4 их заменяют `radix-ui`, `cn` и Vite-плагин Tailwind.

Оговорка: пакет `shadcn` тянет около 224 dev-зависимостей, но в runtime-бандл попадает только CSS. Если это критично, можно инлайнить `shadcn/tailwind.css` и убрать пакет, но это отклонение от стандартной схемы.

## 6. Этапы миграции кода

Этапы ниже были выполнены после отдельного согласования миграции; результат — в разделе 13.

### Этап 0. Точка возврата

Git в проекте не настроен. Перед правками сделать копию `src/`, `package.json`, `vite.config.js`, `index.html` и `PRD.md`. После изменения `vite.config.js` перезапустить dev-сервер.

### Этап 1. Инфраструктура

1. Добавить `.npmrc` с `node-linker=hoisted` и `store-dir=.pnpm-store`, чтобы pnpm не ушёл в другой store.
2. Обновить [package.json](./package.json): зависимости из таблицы, без Geist.
3. Выполнить `pnpm install --node-linker=hoisted`.
4. В [vite.config.js](./vite.config.js) подключить `tailwindcss()` и alias `@ → ./src` через `import.meta.dirname`.
5. Добавить `jsconfig.json` с `paths: { "@/*": ["./src/*"] }`.
6. Создать `components.json` вручную, без интерактивного `init`:
   - `style: "radix-nova"`;
   - `tsx: false`;
   - `tailwind.css: "src/index.css"`;
   - `baseColor: "neutral"`;
   - aliases как в документации.
7. Создать `src/lib/utils.js`:
   ```js
   export { cn } from "cn"
   ```
8. Создать `src/index.css`: Tailwind + текущий `styles.css` + `tw-animate-css` + `shadcn/tailwind.css`; импорт `styles.css` убрать из [main.jsx](./src/main.jsx).
9. Установить компоненты:
   ```powershell
   & $node "node_modules\shadcn\dist\index.js" add button input label select badge progress toggle-group -y
   ```

### Этап 2. Замена компонентов по файлам

1. [AddItemForm.jsx](./src/components/AddItemForm.jsx): `ToggleGroup`, `Input`, `Button`; логика `switchType`, `submit`, тексты и состояние не меняются.
2. [DurationPicker.jsx](./src/components/DurationPicker.jsx): чипы → `Button`, число → `Input`, подпись → `Label`; `clampDuration`, `commitText`, `onBlur` сохраняются.
3. [PlanItemCard.jsx](./src/components/PlanItemCard.jsx): иконки → `Button variant="outline" size="icon"`, «Старт/Повторить/Продолжить» → `Button`, статус → `Select`, бейджи → `Badge`; `editing`, `save`, `remove`, `changeStatus` и подтверждения остаются.
4. [PlanScreen.jsx](./src/components/PlanScreen.jsx): кнопки «+ Добавить» и «Добавить первую задачу» → `Button`; `focusAdd` не меняется.
5. [SessionScreen.jsx](./src/components/SessionScreen.jsx): «К плану» → `Button variant="link"`, действия → `Button`, прогресс → `Progress`, бейджи → `Badge`; таймер и обработчики не трогаются.
6. [DaySummary.jsx](./src/components/DaySummary.jsx), [App.jsx](./src/App.jsx), хуки и storage — без изменений.

### Этап 3. Тема и CSS

Главный технический риск: в текущем [styles.css](./src/styles.css) уже есть переменные `--accent` (синий) и `--muted` (серый текст), а shadcn использует те же имена для других значений. Если оставить как есть, синяя кнопка может стать бледно-голубой, а серый текст — почти невидимым.

Решение:

- механически переименовать текущие токены в `--fp-*` (`--fp-accent`, `--fp-muted`, `--fp-border`, `--fp-radius` и т. д.), значения не менять;
- обновить все `var(--...)` в `styles.css`;
- определить токены shadcn через `--fp-*`: `--primary: var(--fp-accent)`, `--background: var(--fp-bg)`, `--border: var(--fp-border)`, `--radius: 9px`, `--fp-radius: 12px` для карточек;
- сохранить Segoe UI, не подключать Geist;
- после замены удалить неиспользуемые `.primary`, `.ghost`, `.icon`, `.chip`, `.text-input`, `.status-select select`, `.progress`, `.progress-fill` и базовый `.badge`, но оставить layout-классы.

Тема Nova/Geist в этот проход не входит: по решению пользователя её обсуждаем отдельно. До этого момента используются текущие цвета и шрифт, чтобы миграция не превратилась в редизайн.

### Этап 4. Проверки

- `vite build`.
- Три проверки из PRD §8: план после перезагрузки, таймер с паузой и автопереходом, ручные статусы и пересчёт сводки.
- Старый localStorage с `version: 1` читается без миграции; битый JSON не ломает приложение.
- Визуально: пустой экран, 5 карточек, экран сессии, мобильная ширина; тексты и порядок блоков не изменились.
- Консоль браузера без ошибок; `type="button"` у всех не-submit кнопок сохранён.

## 7. Риски и меры

- **Конфликт CSS-переменных** — переименование в `--fp-*` до подключения shadcn.
- **Tailwind Preflight** — `styles.css` остаётся после Tailwind и продолжает задавать layout; старые классы не навешиваются на shadcn-компоненты.
- **Размеры контролов** — у shadcn кнопки 32 px, инпуты 32 px, прогресс 4 px; классами возвращаются текущие 38/40/10 px и `text-base`, иначе интерфейс станет мельче.
- **ToggleGroup** при повторном клике может вернуть пустое значение — обрабатывается как «ничего не делать», чтобы сохранить текущий запрет снятия выбора.
- **Select** рендерится в portal — проверяются клавиатура, фокус и доступное имя «Статус».
- **Установка и сборка в DSH** — CLI запускает pnpm дочерним процессом, Vite 8 вызывает `net use`; этим командам нужен полный доступ. Это ограничение окружения, не приложения.
- **Нет git** — перед миграцией делается файловая копия.

## 8. Крайние случаи

- Пустой план: кнопка «Добавить первую задачу» и пустое состояние работают как раньше.
- Длинные названия: `overflow-wrap: anywhere` сохраняется.
- Перемещение первого/последнего пункта: disabled-состояния кнопок сохраняются.
- Смена статуса на «Не начато» при `spentSec > 0`: подтверждение и сброс времени сохраняются.
- «Повторить» для `done`/`skipped`: подтверждение и сброс времени сохраняются.
- Активная сессия и смена календарного дня: поведение `holdDateSwitch` не меняется.
- Битый/чужой localStorage: обработка остаётся в `storage.js`.
- `Select` с пятью статусами: значения остаются строками `todo`, `in_progress`, `done`, `partial`, `skipped`.

## 9. Что не входит

- Чекбокс выполнения (по решению пользователя).
- `AlertDialog` вместо `window.confirm`.
- `Card`, `Empty`, `Separator` и перестройка карточек.
- Тема Nova/Geist — отдельное обсуждение.
- Тёмная тема, новые анимации, drag & drop, новые экраны и функции.
- Изменения в `useDayPlan`, `useSessionTimer`, `storage.js`, `constants.js`, `App.jsx`.
- Обновление PRD и AGENTS до завершения миграции; после неё отдельным шагом можно зафиксировать новый стек в PRD §7.

## 10. Откат

Миграция выполнена. Точка возврата — копия `src/`, `package.json`, `vite.config.js`, `index.html`, `PRD.md`, сделанная перед правками. Для отката нужно вернуть эти файлы, удалить новые `src/components/ui/*`, `components.json`, `jsconfig.json`, `src/index.css`, `src/lib/utils.js` и вернуть зависимости к прежнему `package.json`; затем выполнить `pnpm install --node-linker=hoisted`.

## 11. Решения, зафиксированные с пользователем

- Отдельный `Checkbox` не добавляем: статус остаётся через `Select`.
- Имя файла: `PLAN-v1.2-shadcn.md`; `PLAN-v1.1.md` не трогаем.
- Тему Nova/Geist обсуждаем отдельно; в этом плане сохраняются текущие цвета и Segoe UI.

## 12. Текущий статус

1. [x] Создать `PLAN-v1.2-shadcn.md` с этим содержимым.
2. [x] Убедиться, что `PLAN-v1.1.md` не изменён.
3. [x] Выполнить миграцию после отдельного согласования.
4. [ ] Пройти ручную визуальную приёмку на реальном экране и мобильной ширине.

## 13. Результат выполнения

Статус: выполнен 2026-11-08; автоматические проверки пройдены.

### Изменённые файлы

- [package.json](./package.json), `pnpm-lock.yaml`, `.npmrc`, [vite.config.js](./vite.config.js), `jsconfig.json`, `components.json`.
- [src/index.css](./src/index.css), [src/styles.css](./src/styles.css), [src/main.jsx](./src/main.jsx), `src/lib/utils.js`.
- `src/components/ui/*.jsx` — сгенерированные компоненты shadcn.
- [PlanScreen.jsx](./src/components/PlanScreen.jsx), [AddItemForm.jsx](./src/components/AddItemForm.jsx), [DurationPicker.jsx](./src/components/DurationPicker.jsx), [PlanItemCard.jsx](./src/components/PlanItemCard.jsx), [SessionScreen.jsx](./src/components/SessionScreen.jsx).
- [PLAN-v1.1.md](./PLAN-v1.1.md) не изменён; [PRD.md](./PRD.md) не обновлялся.

### Проверки

- [x] `vite build` проходит: 2184 модуля, CSS 39.96 kB, JS 378.81 kB.
- [x] План, порядок, сводка и данные после перезагрузки сохраняются.
- [x] `Select` меняет статус; при возврате в «Не начато» с отработанным временем срабатывает подтверждение и `spentSec` сбрасывается.
- [x] Сводка пересчитывается: после перевода пункта в «Выполнено» — «Выполнено 2 из 5».
- [x] Таймер: пауза и продолжение работают; автозавершение минутной задачи ставит `done` и `spentSec = 60`; «Дальше» открывает следующий пункт.
- [x] Досрочное завершение ставит `partial`, пропуск — `skipped`; «К плану» до старта не меняет статус, после старта оставляет `in_progress` и сохраняет время.
- [x] `localStorage` с битым JSON не ломает приложение — показывается пустой план.
- [x] Мобильная ширина 390 px: горизонтальной прокрутки нет (`scrollWidth = clientWidth = 390`).
- [x] Ошибок в консоли браузера нет.
- [x] `PLAN-v1.1.md` не изменён.

### Осталось вручную

- [ ] Визуальная приёмка на реальном экране и мобильной ширине.
- [ ] Пройти сценарий целиком в обычном браузере, включая «Повторить» и длинный таймер.
- [ ] Проверить сохранение после закрытия и повторного открытия вкладки.
- [ ] Отдельно обсудить тему Nova/Geist и обновление PRD §7 (стек и зависимости).
