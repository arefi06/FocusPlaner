import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { todayKey } from '../../src/utils/time.js'

const mocks = vi.hoisted(() => ({
  saveDay: vi.fn(),
  bootstrap: vi.fn(),
  applyMerge: vi.fn(),
  clearLocal: vi.fn(),
}))

vi.mock('../../src/data/planRemote.js', () => ({
  saveDay: mocks.saveDay,
}))

vi.mock('../../src/data/planRepository.js', () => ({
  bootstrap: mocks.bootstrap,
  applyMerge: mocks.applyMerge,
  clearLocal: mocks.clearLocal,
}))

const { useDayPlan } = await import('../../src/hooks/useDayPlan.js')

const DAY = todayKey()

function doc(items = []) {
  return {
    version: 1,
    activeDate: DAY,
    days: {
      [DAY]: {
        items,
        updatedAt: new Date().toISOString(),
      },
    },
  }
}

function bootstrapOk(overrides = {}) {
  return {
    doc: doc(),
    needsMerge: false,
    needsSave: false,
    error: null,
    ...overrides,
  }
}

async function flush() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
}

async function advance(ms) {
  await act(async () => {
    vi.advanceTimersByTime(ms)
    await Promise.resolve()
    await Promise.resolve()
    await Promise.resolve()
  })
}

async function renderLoggedIn() {
  const hook = renderHook(() => useDayPlan({ userId: 'user-a' }))
  await flush()
  expect(hook.result.current.loading).toBe(false)
  return hook
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  mocks.saveDay.mockReset().mockResolvedValue({ ok: true })
  mocks.bootstrap.mockReset().mockResolvedValue(bootstrapOk())
  mocks.applyMerge.mockReset()
  mocks.clearLocal.mockReset()
})

describe('R10. Очередь сохранения не теряет последнюю правку', () => {
  it('серия правок уходит одним сохранением с последним состоянием', async () => {
    const { result } = await renderLoggedIn()

    act(() => {
      result.current.addItem({ type: 'task', title: 'A', durationMin: 10 })
      result.current.addItem({ type: 'task', title: 'B', durationMin: 10 })
    })

    expect(mocks.saveDay).not.toHaveBeenCalled()

    await advance(699)
    expect(mocks.saveDay).not.toHaveBeenCalled()

    await advance(1)

    expect(mocks.saveDay).toHaveBeenCalledTimes(1)
    expect(mocks.saveDay.mock.calls[0][0]).toBe('user-a')
    expect(mocks.saveDay.mock.calls[0][1]).toBe(DAY)
    expect(mocks.saveDay.mock.calls[0][2].map((item) => item.title)).toEqual([
      'A',
      'B',
    ])
    expect(result.current.syncState).toBe('saved')
  })

  it('правка во время in-flight запускает второе сохранение с новым состоянием', async () => {
    let resolveFirst
    mocks.saveDay.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve
        }),
    )

    const { result } = await renderLoggedIn()

    act(() => {
      result.current.addItem({ type: 'task', title: 'A', durationMin: 10 })
    })
    await advance(700)
    expect(mocks.saveDay).toHaveBeenCalledTimes(1)

    act(() => {
      result.current.addItem({ type: 'task', title: 'B', durationMin: 10 })
    })
    await advance(700)
    expect(mocks.saveDay).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveFirst({ ok: true })
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(mocks.saveDay).toHaveBeenCalledTimes(2)
    expect(mocks.saveDay.mock.calls[1][2].map((item) => item.title)).toEqual([
      'A',
      'B',
    ])
    expect(result.current.syncState).toBe('saved')
  })
})

describe('R11. Ошибка сохранения не залипает в «Сохраняем…»', () => {
  it('ошибка → error, повтор по retrySync → saved', async () => {
    mocks.saveDay.mockResolvedValueOnce({ ok: false, error: 'Нет связи' })
    const { result } = await renderLoggedIn()

    act(() => {
      result.current.addItem({ type: 'task', title: 'A', durationMin: 10 })
    })
    await advance(700)

    expect(result.current.syncState).toBe('error')
    expect(result.current.syncError).toBe('Нет связи')

    mocks.saveDay.mockResolvedValueOnce({ ok: true })
    act(() => {
      result.current.retrySync()
    })
    await flush()

    expect(mocks.saveDay).toHaveBeenCalledTimes(2)
    expect(result.current.syncState).toBe('saved')
  })

  it('исключение из saveDay обрабатывается и не оставляет savingRef залипшим', async () => {
    mocks.saveDay.mockRejectedValueOnce(new Error('Failed to fetch'))
    const { result } = await renderLoggedIn()

    act(() => {
      result.current.addItem({ type: 'task', title: 'A', durationMin: 10 })
    })
    await advance(700)

    expect(result.current.syncState).toBe('error')
    expect(result.current.syncError).toContain('Нет связи с сервером')

    mocks.saveDay.mockResolvedValueOnce({ ok: true })
    act(() => {
      result.current.retrySync()
    })
    await flush()

    expect(mocks.saveDay).toHaveBeenCalledTimes(2)
    expect(result.current.syncState).toBe('saved')
  })
})

describe('R12. Гость, hydrate и merge не пишут в облако', () => {
  it('гость не вызывает saveDay даже после правки', async () => {
    const { result } = renderHook(() => useDayPlan({ userId: null }))
    await flush()

    act(() => {
      result.current.addItem({ type: 'task', title: 'A', durationMin: 10 })
    })
    await advance(700)

    expect(mocks.saveDay).not.toHaveBeenCalled()
  })

  it('до завершения hydrate saveDay не вызывается', async () => {
    mocks.bootstrap.mockReturnValue(new Promise(() => {}))
    const { result } = renderHook(() => useDayPlan({ userId: 'user-a' }))

    act(() => {
      result.current.addItem({ type: 'task', title: 'A', durationMin: 10 })
    })
    await advance(700)

    expect(mocks.saveDay).not.toHaveBeenCalled()
  })

  it('во время merge saveDay не вызывается', async () => {
    mocks.bootstrap.mockResolvedValue(
      bootstrapOk({
        needsMerge: true,
        merge: { day: DAY, guestDays: {}, remoteDays: {} },
      }),
    )
    const { result } = await renderLoggedIn()

    act(() => {
      result.current.addItem({ type: 'task', title: 'A', durationMin: 10 })
    })
    await advance(700)

    expect(mocks.saveDay).not.toHaveBeenCalled()
  })
})
