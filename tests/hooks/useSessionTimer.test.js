import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSessionTimer } from '../../src/hooks/useSessionTimer.js'

const START = new Date('2026-12-13T12:00:00.000Z')

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(START)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('B10. Пауза и продолжение не теряют и не добавляют время', () => {
  it('60 с: 10 с работы, пауза 30 с, продолжение, ноль', () => {
    const onFinish = vi.fn()
    const { result } = renderHook(() => useSessionTimer(60, 60, onFinish))

    expect(result.current.remaining).toBe(60)

    act(() => {
      expect(result.current.start()).toBe(true)
    })
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(result.current.remaining).toBe(50)

    act(() => {
      result.current.pause()
    })
    expect(result.current.remaining).toBe(50)

    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(result.current.remaining).toBe(50)

    act(() => {
      result.current.start()
    })
    act(() => {
      vi.advanceTimersByTime(50_000)
    })

    expect(result.current.remaining).toBe(0)
    expect(result.current.running).toBe(false)
    expect(result.current.finished).toBe(true)
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(onFinish).toHaveBeenCalledWith(60)
  })
})

describe('B11. Таймер считается по дедлайну, а не по числу тиков', () => {
  it('после 5 минут в фоне один тик завершает 60-секундную сессию', () => {
    const onFinish = vi.fn()
    const { result } = renderHook(() => useSessionTimer(60, 60, onFinish))

    act(() => {
      result.current.start()
    })
    act(() => {
      vi.setSystemTime(new Date(START.getTime() + 5 * 60_000))
      vi.advanceTimersByTime(200)
    })

    expect(result.current.remaining).toBe(0)
    expect(result.current.finished).toBe(true)
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(onFinish).toHaveBeenCalledWith(60)
  })
})

describe('B12. Завершение срабатывает ровно один раз', () => {
  it('несколько тиков у нуля не вызывают onFinish повторно', () => {
    const onFinish = vi.fn()
    const { result } = renderHook(() => useSessionTimer(60, 60, onFinish))

    act(() => {
      result.current.start()
    })
    act(() => {
      vi.advanceTimersByTime(59_800)
    })
    expect(result.current.remaining).toBe(1)

    act(() => {
      vi.advanceTimersByTime(1_000)
    })

    expect(result.current.remaining).toBe(0)
    expect(result.current.finished).toBe(true)
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(onFinish).toHaveBeenCalledWith(60)
  })
})

describe('B13. Нулевая сессия не запускается', () => {
  it('start() возвращает false и не вызывает onFinish', () => {
    const onFinish = vi.fn()
    const { result } = renderHook(() => useSessionTimer(60, 0, onFinish))

    let started
    act(() => {
      started = result.current.start()
    })

    expect(started).toBe(false)
    expect(result.current.running).toBe(false)
    expect(result.current.started).toBe(false)
    expect(result.current.finished).toBe(false)

    act(() => {
      vi.advanceTimersByTime(5_000)
    })
    expect(onFinish).not.toHaveBeenCalled()
  })
})
