import { beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEY } from '../../src/constants.js'
import {
  createId,
  isLinked,
  loadState,
  saveState,
  userCacheKey,
} from '../../src/storage.js'

const remote = vi.hoisted(() => ({
  fetchDay: vi.fn(),
  fetchAllDays: vi.fn(),
  hasAnyDays: vi.fn(),
  importDays: vi.fn(),
  saveDay: vi.fn(),
}))

vi.mock('../../src/data/planRemote.js', () => remote)

const {
  applyMerge,
  bootstrap,
  clearLocal,
  loadUserCache,
  saveUserCache,
} = await import('../../src/data/planRepository.js')

const DAY = '2026-12-13'
const OTHER_DAY = '2026-12-12'

function item(title, overrides = {}) {
  return {
    id: createId(),
    type: 'task',
    title,
    durationMin: 25,
    status: 'todo',
    spentSec: 0,
    order: 0,
    ...overrides,
  }
}

function day(title, updatedAt) {
  return { items: [item(title)], updatedAt }
}

function doc(title, updatedAt = '2026-12-13T10:00:00.000Z') {
  return {
    version: 1,
    activeDate: DAY,
    days: { [DAY]: day(title, updatedAt) },
  }
}

function storageKeys() {
  return Array.from({ length: localStorage.length }, (_, index) =>
    localStorage.key(index),
  )
}

beforeEach(() => {
  localStorage.clear()
  remote.fetchDay.mockReset()
  remote.fetchAllDays.mockReset()
  remote.hasAnyDays.mockReset()
  remote.importDays.mockReset().mockResolvedValue({ ok: true })
  remote.saveDay.mockReset()
})

describe('R13. Кэш разделён по пользователям', () => {
  it('A и B не читают кэш друг друга', () => {
    saveUserCache('user-a', doc('A'))
    saveUserCache('user-b', doc('B'))
    saveState(doc('Гость'), STORAGE_KEY)

    expect(loadUserCache('user-a').days[DAY].items[0].title).toBe('A')
    expect(loadUserCache('user-b').days[DAY].items[0].title).toBe('B')
    expect(loadState(STORAGE_KEY).days[DAY].items[0].title).toBe('Гость')
  })

  it('clearLocal удаляет кэши, гостя и бэкапы, но не токен Supabase', () => {
    saveUserCache('user-a', doc('A'))
    saveUserCache('user-b', doc('B'))
    saveState(doc('Гость'), STORAGE_KEY)
    saveState(doc('Копия'), 'focus-planner.v1.pre-cloud.1700000000000')
    localStorage.setItem('focus-planner.auth.v2', '{"access_token":"token"}')
    localStorage.setItem('focus-planner.v2.user-a.linked', '1')

    clearLocal()

    expect(loadUserCache('user-a')).toBeNull()
    expect(loadUserCache('user-b')).toBeNull()
    expect(loadState(STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem('focus-planner.v1.pre-cloud.1700000000000')).toBeNull()
    expect(localStorage.getItem('focus-planner.v2.user-a.linked')).toBeNull()
    expect(localStorage.getItem('focus-planner.auth.v2')).toBe('{"access_token":"token"}')
  })
})

describe('R14. Bootstrap выбирает более новый источник', () => {
  it('гость не обращается к облаку', async () => {
    const result = await bootstrap({ userId: null, day: DAY })

    expect(result.doc.days[DAY].items).toEqual([])
    expect(result.source).toBe('guest')
    expect(remote.fetchDay).not.toHaveBeenCalled()
  })

  it('более новый облачный день побеждает кэш', async () => {
    saveUserCache('user-a', doc('Старый', '2026-12-13T10:00:00.000Z'))
    remote.fetchDay.mockResolvedValue({
      ok: true,
      exists: true,
      day: day('Новый', '2026-12-13T12:00:00.000Z'),
    })

    const result = await bootstrap({ userId: 'user-a', day: DAY })

    expect(result.doc.days[DAY].items[0].title).toBe('Новый')
    expect(result.needsSave).toBe(false)
    expect(loadUserCache('user-a').days[DAY].items[0].title).toBe('Новый')
  })

  it('более новый локальный день требует сохранения', async () => {
    saveUserCache('user-a', doc('Новый', '2026-12-13T12:00:00.000Z'))
    remote.fetchDay.mockResolvedValue({
      ok: true,
      exists: true,
      day: day('Старый', '2026-12-13T10:00:00.000Z'),
    })

    const result = await bootstrap({ userId: 'user-a', day: DAY })

    expect(result.doc.days[DAY].items[0].title).toBe('Новый')
    expect(result.needsSave).toBe(true)
  })

  it('ошибка загрузки отдаёт кэш и сообщение, не теряя данные', async () => {
    saveUserCache('user-a', doc('Кэш'))
    remote.fetchDay.mockResolvedValue({ ok: false, error: 'Нет связи' })

    const result = await bootstrap({ userId: 'user-a', day: DAY })

    expect(result.doc.days[DAY].items[0].title).toBe('Кэш')
    expect(result.error).toBe('Нет связи')
    expect(result.source).toBe('cache')
  })
})

describe('R15. Первый вход: импорт пустого облака или диалог', () => {
  it('пустое облако импортирует гостевые дни и очищает гостевой ключ', async () => {
    saveState(doc('Гость'), STORAGE_KEY)
    remote.fetchDay.mockResolvedValue({ ok: true, exists: false })
    remote.hasAnyDays.mockResolvedValue({ ok: true, hasDays: false })

    const result = await bootstrap({ userId: 'user-a', day: DAY })

    expect(result.migrated).toBe(true)
    expect(result.needsMerge).toBe(false)
    expect(remote.importDays).toHaveBeenCalledWith('user-a', {
      [DAY]: expect.objectContaining({
        items: [expect.objectContaining({ title: 'Гость' })],
      }),
    })
    expect(loadState(STORAGE_KEY)).toBeNull()
    expect(isLinked('user-a')).toBe(true)
    expect(loadUserCache('user-a').days[DAY].items[0].title).toBe('Гость')
  })

  it('непустое облако не перезаписывает гостя и просит merge', async () => {
    saveState(doc('Гость'), STORAGE_KEY)
    remote.fetchDay.mockResolvedValue({ ok: true, exists: false })
    remote.hasAnyDays.mockResolvedValue({ ok: true, hasDays: true })
    remote.fetchAllDays.mockResolvedValue({
      ok: true,
      days: { [OTHER_DAY]: day('Облако', '2026-12-12T10:00:00.000Z') },
    })

    const result = await bootstrap({ userId: 'user-a', day: DAY })

    expect(result.needsMerge).toBe(true)
    expect(result.merge.guestDays[DAY].items[0].title).toBe('Гость')
    expect(result.merge.remoteDays[OTHER_DAY].items[0].title).toBe('Облако')
    expect(loadState(STORAGE_KEY).days[DAY].items[0].title).toBe('Гость')
    expect(remote.importDays).not.toHaveBeenCalled()
  })
})

describe('R16. Merge: три варианта, бэкап и ошибка импорта', () => {
  function setupMerge(choice) {
    saveState(doc('Гость'), STORAGE_KEY)
    const merge = {
      day: DAY,
      guestDays: {
        [DAY]: day('Гость', '2026-12-13T12:00:00.000Z'),
      },
      remoteDays: {
        [DAY]: day('Облако', '2026-12-13T10:00:00.000Z'),
        [OTHER_DAY]: day('Прошлое', '2026-12-12T10:00:00.000Z'),
      },
    }
    return applyMerge({ userId: 'user-a', choice, merge })
  }

  function backupKeys() {
    return storageKeys().filter((key) =>
      key.startsWith('focus-planner.v1.pre-cloud.'),
    )
  }

  it('«облако» оставляет облачные дни и создаёт бэкап', async () => {
    const result = await setupMerge('cloud')

    expect(result.ok).toBe(true)
    expect(result.doc.days[DAY].items[0].title).toBe('Облако')
    expect(Object.keys(result.doc.days)).toEqual([DAY, OTHER_DAY])
    expect(loadState(STORAGE_KEY)).toBeNull()
    expect(loadUserCache('user-a').days[DAY].items[0].title).toBe('Облако')
    expect(backupKeys()).toHaveLength(1)
    expect(isLinked('user-a')).toBe(true)
    expect(remote.importDays).not.toHaveBeenCalled()
  })

  it('«устройство» импортирует гостя и заменяет те же дни', async () => {
    const result = await setupMerge('local')

    expect(result.ok).toBe(true)
    expect(remote.importDays).toHaveBeenCalledWith('user-a', {
      [DAY]: expect.objectContaining({
        items: [expect.objectContaining({ title: 'Гость' })],
      }),
    })
    expect(result.doc.days[DAY].items[0].title).toBe('Гость')
    expect(result.doc.days[OTHER_DAY].items[0].title).toBe('Прошлое')
    expect(loadState(STORAGE_KEY)).toBeNull()
    expect(backupKeys()).toHaveLength(1)
  })

  it('«объединить» берёт более новый день и создаёт бэкап', async () => {
    const result = await setupMerge('merge')

    expect(result.ok).toBe(true)
    expect(result.doc.days[DAY].items[0].title).toBe('Гость')
    expect(result.doc.days[OTHER_DAY].items[0].title).toBe('Прошлое')
    expect(remote.importDays).toHaveBeenCalledWith(
      'user-a',
      expect.objectContaining({
        [DAY]: expect.objectContaining({
          items: [expect.objectContaining({ title: 'Гость' })],
        }),
      }),
    )
    expect(backupKeys()).toHaveLength(1)
  })

  it('ошибка импорта сохраняет гостя и не помечает устройство связанным', async () => {
    remote.importDays.mockResolvedValue({ ok: false, error: 'Импорт упал' })
    const result = await setupMerge('local')

    expect(result.ok).toBe(false)
    expect(result.error).toBe('Импорт упал')
    expect(loadState(STORAGE_KEY).days[DAY].items[0].title).toBe('Гость')
    expect(isLinked('user-a')).toBe(false)
    expect(loadUserCache('user-a')).toBeNull()
  })
})
