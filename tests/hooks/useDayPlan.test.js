import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDayPlan } from '../../src/hooks/useDayPlan.js'
import { loadState } from '../../src/storage.js'

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
})

async function renderGuestPlan(options = {}) {
  const hook = renderHook(
    ({ holdDateSwitch = false }) =>
      useDayPlan({ userId: null, holdDateSwitch, ...options }),
    { initialProps: { holdDateSwitch: false } },
  )
  await waitFor(() => {
    expect(hook.result.current.loading).toBe(false)
  })
  return hook
}

describe('B01. Уменьшение длительности сразу ограничивает отработанное время', () => {
  it('50 минут и 3000 секунд → 25 минут, spentSec = 1500', async () => {
    const { result } = await renderGuestPlan()

    act(() => {
      result.current.addItem({ type: 'task', title: 'Задача', durationMin: 50 })
    })
    const id = result.current.items[0].id

    act(() => {
      result.current.setSpent(id, 3000)
    })
    expect(result.current.items[0].spentSec).toBe(3000)

    act(() => {
      result.current.updateItem(id, { durationMin: 25 })
    })
    expect(result.current.items[0]).toMatchObject({
      durationMin: 25,
      spentSec: 1500,
    })

    act(() => {
      result.current.updateItem(id, { durationMin: 10 })
    })
    expect(result.current.items[0]).toMatchObject({
      durationMin: 10,
      spentSec: 600,
    })
  })
})

describe('R01. Добавление пункта нормализует данные и порядок', () => {
  it('append, тип, название, длительность и order', async () => {
    const { result } = await renderGuestPlan()

    act(() => {
      result.current.addItem({
        type: 'weird',
        title: '  Задача  ',
        durationMin: 0,
      })
    })

    expect(result.current.items[0]).toMatchObject({
      type: 'task',
      title: 'Задача',
      durationMin: 1,
      status: 'todo',
      spentSec: 0,
      order: 0,
    })

    act(() => {
      result.current.addItem({
        type: 'break',
        title: '   ',
        durationMin: 999,
      })
    })

    expect(result.current.items[1]).toMatchObject({
      type: 'break',
      title: 'Без названия',
      durationMin: 180,
      order: 1,
    })

    act(() => {
      result.current.addItem({
        type: 'task',
        title: 'x'.repeat(201),
        durationMin: 50,
      })
    })

    expect(result.current.items[2].title).toHaveLength(200)
    expect(result.current.items[2].order).toBe(2)
  })
})

describe('R02. Редактирование сохраняет корректные значения', () => {
  it('trim, игнор пустого имени, clamp длительности и spentSec', async () => {
    const { result } = await renderGuestPlan()

    act(() => {
      result.current.addItem({ type: 'task', title: 'Старое', durationMin: 50 })
    })
    const id = result.current.items[0].id

    act(() => {
      result.current.setSpent(id, 3000)
    })
    act(() => {
      result.current.updateItem(id, { title: '  Новое  ' })
    })
    expect(result.current.items[0].title).toBe('Новое')

    act(() => {
      result.current.updateItem(id, { durationMin: 25 })
    })
    expect(result.current.items[0].spentSec).toBe(1500)

    act(() => {
      result.current.updateItem(id, { title: '   ' })
    })
    expect(result.current.items[0].title).toBe('Новое')

    act(() => {
      result.current.updateItem(id, { durationMin: 181 })
    })
    expect(result.current.items[0].durationMin).toBe(180)

    act(() => {
      result.current.updateItem(id, { spentSec: -10 })
    })
    expect(result.current.items[0].spentSec).toBe(0)

    act(() => {
      result.current.updateItem(id, { title: 'y'.repeat(201) })
    })
    expect(result.current.items[0].title).toHaveLength(200)
  })
})

describe('R03. Удаление и перемещение не ломают порядок', () => {
  it('переставляет соседей, не выходит за границы и удаляет только target', async () => {
    const { result } = await renderGuestPlan()

    act(() => {
      result.current.addItem({ type: 'task', title: 'A', durationMin: 10 })
      result.current.addItem({ type: 'task', title: 'B', durationMin: 10 })
      result.current.addItem({ type: 'task', title: 'C', durationMin: 10 })
    })

    const byTitle = (title) =>
      result.current.items.find((item) => item.title === title)

    act(() => {
      result.current.moveItem(byTitle('C').id, -1)
    })
    expect(result.current.items.map((item) => item.title)).toEqual(['A', 'C', 'B'])
    expect(result.current.items.map((item) => item.order)).toEqual([0, 1, 2])

    act(() => {
      result.current.moveItem(byTitle('A').id, -1)
    })
    expect(result.current.items.map((item) => item.title)).toEqual(['A', 'C', 'B'])

    act(() => {
      result.current.moveItem(byTitle('B').id, 1)
    })
    expect(result.current.items.map((item) => item.title)).toEqual(['A', 'C', 'B'])

    act(() => {
      result.current.removeItem(byTitle('C').id)
    })
    expect(result.current.items.map((item) => item.title)).toEqual(['A', 'B'])
    expect(result.current.items.map((item) => item.order)).toEqual([0, 1])
  })
})

describe('R04. Статусы меняются только операциями таймера', () => {
  it('begin → in_progress, finish → done/partial/skipped, resetSpent только при повторе', async () => {
    const { result } = await renderGuestPlan()

    act(() => {
      result.current.addItem({ type: 'task', title: 'Задача', durationMin: 10 })
    })
    const id = result.current.items[0].id

    expect(result.current).not.toHaveProperty('setStatus')

    act(() => {
      result.current.beginItem(id)
    })
    expect(result.current.items[0]).toMatchObject({
      status: 'in_progress',
      spentSec: 0,
    })

    act(() => {
      result.current.setSpent(id, 300)
    })
    act(() => {
      result.current.beginItem(id)
    })
    expect(result.current.items[0].spentSec).toBe(300)

    act(() => {
      result.current.beginItem(id, { resetSpent: true })
    })
    expect(result.current.items[0]).toMatchObject({
      status: 'in_progress',
      spentSec: 0,
    })

    act(() => {
      result.current.finishItem(id, 123, 'partial')
    })
    expect(result.current.items[0]).toMatchObject({
      status: 'partial',
      spentSec: 123,
    })

    act(() => {
      result.current.finishItem(id, 99999, 'done')
    })
    expect(result.current.items[0]).toMatchObject({
      status: 'done',
      spentSec: 600,
    })

    act(() => {
      result.current.finishItem(id, 5, 'skipped')
    })
    expect(result.current.items[0]).toMatchObject({
      status: 'skipped',
      spentSec: 5,
    })
  })
})

describe('R08. Смена дня откладывается, пока открыта сессия', () => {
  it('при hold день не меняется, после снятия hold появляется новый пустой день', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 13, 23, 59))

    const { result, rerender } = renderHook(
      ({ hold }) => useDayPlan({ userId: null, holdDateSwitch: hold }),
      { initialProps: { hold: true } },
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })
    expect(result.current.activeDate).toBe('2026-12-13')

    act(() => {
      result.current.addItem({ type: 'task', title: 'Старый', durationMin: 10 })
    })
    expect(result.current.items).toHaveLength(1)

    vi.setSystemTime(new Date(2026, 11, 14, 0, 1))
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })

    expect(result.current.activeDate).toBe('2026-12-13')
    expect(result.current.items[0].title).toBe('Старый')

    rerender({ hold: false })

    expect(result.current.activeDate).toBe('2026-12-14')
    expect(result.current.items).toEqual([])

    await waitFor(() => {
      const loaded = loadState()
      expect(loaded.days['2026-12-13'].items[0].title).toBe('Старый')
      expect(loaded.days['2026-12-14'].items).toEqual([])
    })
  })
})
describe('R28. Переключение дня по visibilitychange', () => {
  it('visible-событие переключает день, когда сессия не открыта', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 13, 23, 59))

    const { result } = renderHook(() =>
      useDayPlan({ userId: null, holdDateSwitch: false }),
    )
    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })
    expect(result.current.activeDate).toBe('2026-12-13')

    vi.setSystemTime(new Date(2026, 11, 14, 0, 1))
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })

    expect(result.current.activeDate).toBe('2026-12-14')
    expect(result.current.items).toEqual([])
  })
})