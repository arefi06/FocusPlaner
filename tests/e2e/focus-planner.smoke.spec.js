import { test, expect } from '@playwright/test'

const APP = './'

function watchConsole(page) {
  const errors = []
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`)
  })
  return errors
}

async function openPlan(page) {
  await page.goto(APP)
  await expect(
    page.getByRole('heading', { name: 'План на сегодня' }),
  ).toBeVisible()
  await expect(page.getByText('Локально', { exact: true })).toBeVisible()
}

async function attachScreenshot(page, testInfo, name) {
  // Даём короткой анимации экрана (160 ms) завершиться, чтобы снимок был читаемым.
  await page.waitForTimeout(250)
  await testInfo.attach(name, {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  })
}

async function addItem(page, { title, minutes, type = 'task' }) {
  const form = page.locator('form.add-form')
  if (type === 'break') {
    await form
      .getByRole('radio', { name: 'Перерыв', exact: true })
      .click()
  }
  await form.getByLabel('Название пункта').fill(title)
  if (minutes) {
    await form.getByLabel('Своё:').fill(String(minutes))
  }
  await form.getByRole('button', { name: 'Добавить', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: title, exact: true }),
  ).toBeVisible()
}

const cardByTitle = (page, title) =>
  page.locator('article.card').filter({ hasText: title })

test('план: сессия и перерыв, порядок и сохранение после reload', async ({
  page,
}, testInfo) => {
  const consoleErrors = watchConsole(page)
  await openPlan(page)

  // Пустой план: сводки и списка ещё нет.
  await expect(page.locator('.day-summary')).toHaveCount(0)
  await expect(page.locator('.plan-list')).toHaveCount(0)

  await addItem(page, { title: 'Глава 3', minutes: 25 })
  await expect(page.locator('.day-summary')).toHaveText(
    'Запланировано 25 мин · Отработано 0 мин · Выполнено 0 из 1',
  )
  await expect(cardByTitle(page, 'Глава 3')).toContainText('Сессия')

  await addItem(page, { title: 'Чай', type: 'break' })
  await expect(page.locator('.card-title')).toHaveText(['Глава 3', 'Чай'])
  await expect(page.locator('.day-summary')).toHaveText(
    'Запланировано 35 мин · Отработано 0 мин · Выполнено 0 из 2',
  )
  await expect(cardByTitle(page, 'Чай')).toContainText('Перерыв')
  await expect(cardByTitle(page, 'Чай')).toContainText('10 мин')

  // Перестановка: перерыв наверх через меню карточки.
  // Меню открываем с клавиатуры: клик по ещё не выбранной карточке меняет
  // раскладку (появляется «Старт») и может «съесть» первый клик.
  const breakCard = cardByTitle(page, 'Чай')
  const menuTrigger = breakCard.getByRole('button', { name: 'Меню действий' })
  await menuTrigger.focus()
  await menuTrigger.press('Enter')
  await expect(breakCard.locator('.card-menu')).toHaveAttribute('data-open', 'true')
  await breakCard.getByRole('button', { name: 'Выше' }).click()
  await expect(page.locator('.card-title')).toHaveText(['Чай', 'Глава 3'])

  // Перезагрузка: гость хранит план в localStorage, порядок и сводка на месте.
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'План на сегодня' }),
  ).toBeVisible()
  await expect(page.locator('.card-title')).toHaveText(['Чай', 'Глава 3'])
  await expect(page.locator('.day-summary')).toHaveText(
    'Запланировано 35 мин · Отработано 0 мин · Выполнено 0 из 2',
  )
  await expect(cardByTitle(page, 'Чай')).toContainText('Перерыв')
  await expect(cardByTitle(page, 'Глава 3')).toContainText('25 мин')

  const stored = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('focus-planner.v1') ?? '{}'),
  )
  expect(Object.keys(stored.days ?? {})).toHaveLength(1)
  const items = Object.values(stored.days)[0].items
  expect(items.map((item) => [item.title, item.type])).toEqual([
    ['Чай', 'break'],
    ['Глава 3', 'task'],
  ])

  await attachScreenshot(page, testInfo, 'план-после-reload')
  expect(consoleErrors, 'Ошибки в консоли браузера').toEqual([])
})

test('таймер: старт, пауза, завершение и статус «выполнено» после reload', async ({
  page,
}, testInfo) => {
  const consoleErrors = watchConsole(page)
  await openPlan(page)

  // Минутная сессия, чтобы полностью пройти таймер без реального ожидания.
  await addItem(page, { title: 'Сфокусироваться', minutes: 1 })
  await expect(page.locator('.day-summary')).toHaveText(
    'Запланировано 1 мин · Отработано 0 мин · Выполнено 0 из 1',
  )

  await page.getByRole('button', { name: 'Старт', exact: true }).click()
  await expect(page.locator('.clock')).toHaveText('01:00')

  // Переводим часы страницы на ручное управление: 60 секунд «прокручиваем» сразу.
  await page.clock.install()
  await page.getByRole('button', { name: 'Старт', exact: true }).click()
  await page.clock.runFor(2_000)
  await expect(page.locator('.clock')).toHaveText('00:58')

  await page.getByRole('button', { name: 'Пауза' }).click()
  await expect(page.getByRole('button', { name: 'Продолжить' })).toBeVisible()
  await page.clock.runFor(5_000)
  await expect(page.locator('.clock')).toHaveText('00:58')

  await page.getByRole('button', { name: 'Продолжить' }).click()
  await page.clock.runFor(59_000)

  // Экран завершения: иконка и подпись «Выполнено».
  await expect(page.getByRole('img', { name: 'Выполнено' })).toBeVisible()
  await expect(page.getByText('1 мин · Выполнено')).toBeVisible()
  await attachScreenshot(page, testInfo, 'таймер-завершён')

  await page.getByRole('button', { name: 'К плану' }).last().click()
  await expect(page.locator('.day-summary')).toHaveText(
    'Запланировано 1 мин · Отработано 1 мин · Выполнено 1 из 1',
  )
  const card = cardByTitle(page, 'Сфокусироваться')
  await expect(card.getByRole('img', { name: 'Выполнено' })).toBeVisible()
  await expect(
    card.getByRole('button', { name: 'Повторить', exact: true }),
  ).toBeVisible()

  // Статус и отработанное время переживают перезагрузку.
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'План на сегодня' }),
  ).toBeVisible()
  await expect(page.locator('.day-summary')).toHaveText(
    'Запланировано 1 мин · Отработано 1 мин · Выполнено 1 из 1',
  )
  await expect(card.getByRole('img', { name: 'Выполнено' })).toBeVisible()

  await attachScreenshot(page, testInfo, 'план-выполнено-после-reload')
  expect(consoleErrors, 'Ошибки в консоли браузера').toEqual([])
})

test('вход: гостевой оверлей, проверка почты и закрытие по Escape', async ({
  page,
}, testInfo) => {
  const consoleErrors = watchConsole(page)
  await openPlan(page)

  const trigger = page.getByRole('button', { name: 'Войти' })
  await trigger.click()

  const dialog = page.getByRole('dialog', { name: 'Войти в Focus Planner' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('Пароль не нужен.')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Продолжить с Google' })).toBeVisible()

  // В приложении нет входа по паролю — только ссылка на почту и Google.
  await expect(dialog.locator('input[type="password"]')).toHaveCount(0)

  // Пустая и некорректная почта отсекаются локально, письмо не отправляется.
  await dialog.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Введите почту.')

  await dialog.getByLabel('Почта').fill('not-an-email')
  await dialog.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Проверьте адрес почты.')

  await attachScreenshot(page, testInfo, 'вход-оверлей')

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()

  expect(consoleErrors, 'Ошибки в консоли браузера').toEqual([])
})
