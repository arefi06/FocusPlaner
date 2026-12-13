import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEY } from '../../src/constants.js'
import {
  backupKey,
  clampDuration,
  clearAppState,
  createId,
  isUuid,
  linkedKey,
  loadState,
  normalizeDay,
  pruneBackups,
  saveState,
  userCacheKey,
} from '../../src/storage.js'

const DAY = '2026-12-13'

beforeEach(() => {
  localStorage.clear()
})

describe('B02. План переживает сохранение и чтение', () => {
  it('возвращает те же пункты, статусы, время и пересчитанный порядок', () => {
    const items = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        type: 'task',
        title: 'Глава 3',
        durationMin: 25,
        status: 'done',
        spentSec: 1500,
        order: 5,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        type: 'break',
        title: 'Чай',
        durationMin: 10,
        status: 'todo',
        spentSec: 0,
        order: 2,
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        type: 'task',
        title: 'Практика',
        durationMin: 50,
        status: 'partial',
        spentSec: 1200,
        order: 9,
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        type: 'break',
        title: 'Пауза',
        durationMin: 5,
        status: 'skipped',
        spentSec: 300,
        order: 1,
      },
    ]
    const doc = {
      version: 1,
      activeDate: DAY,
      days: {
        [DAY]: {
          items,
          updatedAt: '2026-12-13T10:00:00.000Z',
        },
      },
    }

    expect(saveState(doc, STORAGE_KEY)).toBe(true)
    const loaded = loadState()

    expect(loaded).not.toBeNull()
    expect(loaded.activeDate).toBe(DAY)
    expect(loaded.days[DAY].updatedAt).toBe('2026-12-13T10:00:00.000Z')
    expect(loaded.days[DAY].items).toEqual([
      { ...items[0], order: 0 },
      { ...items[1], order: 1 },
      { ...items[2], order: 2 },
      { ...items[3], order: 3 },
    ])
  })
})

describe('B03. Повреждённое хранилище не роняет приложение', () => {
  it.each([
    ['битый JSON', '{'],
    ['version = 2', JSON.stringify({ version: 2, days: {} })],
    ['нет version', JSON.stringify({ days: {} })],
    ['null', 'null'],
    ['массив вместо объекта', '[]'],
    ['нет days', JSON.stringify({ version: 1 })],
  ])('%s → loadState возвращает null', (_case, raw) => {
    localStorage.setItem(STORAGE_KEY, raw)
    expect(loadState()).toBeNull()
  })

  it('отбрасывает невалидные ключи дней, сохраняя валидный день', () => {
    saveState({
      version: 1,
      activeDate: '2026-01-05',
      days: {
        'not-a-date': { items: [] },
        '2026-01-05': { items: [] },
      },
    })

    const loaded = loadState()

    expect(loaded.activeDate).toBe('2026-01-05')
    expect(Object.keys(loaded.days)).toEqual(['2026-01-05'])
  })
})

describe('B04. Нормализация повреждённого пункта', () => {
  it('исправляет тип, статус, id, название, длительность, время и порядок', () => {
    const generatedId = createId()
    const raw = {
      items: [
        {
          id: 'bad',
          type: 'weird',
          title: '  Hello  ',
          durationMin: 0,
          status: 'weird',
          spentSec: 999,
          order: 7,
        },
        {
          id: generatedId,
          type: 'break',
          title: '   ',
          durationMin: 999,
          status: 'done',
          spentSec: -5,
          order: 2,
        },
        {
          title: 'x'.repeat(201),
          durationMin: 25,
          spentSec: 3000,
        },
        null,
        'not-an-item',
      ],
    }

    const items = normalizeDay(raw).items

    expect(items).toHaveLength(3)
    const [first, second, third] = items

    expect(isUuid(first.id)).toBe(true)
    expect(first.type).toBe('task')
    expect(first.status).toBe('todo')
    expect(first.title).toBe('Hello')
    expect(first.durationMin).toBe(1)
    expect(first.spentSec).toBe(60)
    expect(first.order).toBe(0)

    expect(second.id).toBe(generatedId)
    expect(second.type).toBe('break')
    expect(second.status).toBe('done')
    expect(second.title).toBe('Без названия')
    expect(second.durationMin).toBe(180)
    expect(second.spentSec).toBe(0)
    expect(second.order).toBe(1)

    expect(third.title).toBe('x'.repeat(200))
    expect(third.durationMin).toBe(25)
    expect(third.spentSec).toBe(1500)
    expect(third.order).toBe(2)
  })
})

describe('B05. Длительность ограничивается 1–180 минутами', () => {
  it.each([
    [0, 1],
    [-5, 1],
    [1, 1],
    [180, 180],
    [181, 180],
    [2.4, 2],
    [2.5, 3],
    ['45', 45],
    ['abc', 1],
    [null, 1],
    [undefined, 1],
    [Infinity, 1],
    [NaN, 1],
  ])('clampDuration(%s) → %s', (input, expected) => {
    expect(clampDuration(input)).toBe(expected)
  })
})

describe('B06. Отработанное время при загрузке не больше плана', () => {
  it('ограничивает spentSec диапазоном 0…durationMin * 60', () => {
    const makeItem = (spentSec) => ({
      id: createId(),
      type: 'task',
      title: 'Задача',
      durationMin: 25,
      status: 'in_progress',
      spentSec,
    })

    const items = normalizeDay({
      items: [makeItem(3000), makeItem(-10), makeItem(59.9), makeItem(NaN)],
    }).items

    expect(items.map((item) => item.spentSec)).toEqual([1500, 0, 59, 0])
  })
})

describe('B14. Ключи кэша и бэкапа разделены', () => {
  it('гость, пользователи A/B и бэкап используют разные ключи', () => {
    expect(STORAGE_KEY).toBe('focus-planner.v1')
    expect(userCacheKey('user-a')).toBe('focus-planner.v2.user-a')
    expect(userCacheKey('user-a')).not.toBe(userCacheKey('user-b'))
    expect(linkedKey('user-a')).toBe('focus-planner.v2.user-a.linked')
    expect(linkedKey('user-a')).not.toBe(userCacheKey('user-a'))
    expect(backupKey()).toMatch(/^focus-planner\.v1\.pre-cloud\.\d+$/)
  })
})

describe('B15. Выход не оставляет данные плана на устройстве', () => {
  it('clearAppState удаляет гостя, кэши, маркеры и бэкапы, но не токен', () => {
    saveState({ version: 1, activeDate: DAY, days: {} }, STORAGE_KEY)
    saveState({ version: 1, activeDate: DAY, days: {} }, userCacheKey('user-a'))
    saveState({ version: 1, activeDate: DAY, days: {} }, userCacheKey('user-b'))
    saveState({ version: 1, activeDate: DAY, days: {} }, 'focus-planner.v1.pre-cloud.1')
    localStorage.setItem('focus-planner.v2.user-a.linked', '1')
    localStorage.setItem('focus-planner.auth.v2', '{"access_token":"token"}')

    expect(clearAppState()).toBe(true)

    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem(userCacheKey('user-a'))).toBeNull()
    expect(localStorage.getItem(userCacheKey('user-b'))).toBeNull()
    expect(localStorage.getItem('focus-planner.v1.pre-cloud.1')).toBeNull()
    expect(localStorage.getItem('focus-planner.v2.user-a.linked')).toBeNull()
    expect(localStorage.getItem('focus-planner.auth.v2')).toBe('{"access_token":"token"}')
  })

  it('pruneBackups удаляет старые и битые копии, свежую оставляет', () => {
    const now = 1_800_000_000_000
    const day = 24 * 60 * 60 * 1000
    saveState({ version: 1, days: {} }, `focus-planner.v1.pre-cloud.${now - 8 * day}`)
    saveState({ version: 1, days: {} }, `focus-planner.v1.pre-cloud.${now - 1 * day}`)
    localStorage.setItem('focus-planner.v1.pre-cloud.broken', '{}')

    expect(pruneBackups(7 * day, now)).toBe(2)

    expect(localStorage.getItem(`focus-planner.v1.pre-cloud.${now - 8 * day}`)).toBeNull()
    expect(localStorage.getItem('focus-planner.v1.pre-cloud.broken')).toBeNull()
    expect(localStorage.getItem(`focus-planner.v1.pre-cloud.${now - 1 * day}`)).not.toBeNull()
  })
})
