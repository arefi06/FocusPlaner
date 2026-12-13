import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ current: null }))
const plan = vi.hoisted(() => ({ current: null }))

vi.mock('../../src/hooks/useAuth.js', () => ({
  useAuth: () => auth.current,
}))

vi.mock('../../src/hooks/useDayPlan.js', () => ({
  useDayPlan: () => plan.current,
}))

vi.mock('../../src/lib/supabase.js', () => ({
  authLinkError: null,
  isSupabaseConfigured: false,
  supabase: null,
}))

const { default: App } = await import('../../src/App.jsx')

function makePlan(overrides = {}) {
  return {
    items: [],
    loading: false,
    syncState: 'local',
    syncError: null,
    merge: null,
    mergeBusy: false,
    mergeError: null,
    retrySync: vi.fn(),
    resolveMerge: vi.fn(),
    forgetLocal: vi.fn(),
    addItem: vi.fn(),
    updateItem: vi.fn(),
    removeItem: vi.fn(),
    moveItem: vi.fn(),
    beginItem: vi.fn(),
    setSpent: vi.fn(),
    finishItem: vi.fn(),
    ...overrides,
  }
}

function makeAuth(overrides = {}) {
  return {
    user: { id: 'user-1', email: 'anna@example.com', name: 'Анна', method: 'google' },
    loading: false,
    error: null,
    configured: true,
    sendLink: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
    ...overrides,
  }
}

beforeEach(() => {
  plan.current = makePlan()
  auth.current = makeAuth()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('R30. Ошибка выхода не ломает сохранение плана', () => {
  it('при исключении signOut локальный план не очищается', async () => {
    auth.current.signOut.mockRejectedValue(new Error('Failed to fetch'))

    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Аккаунт/ }))
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: /Выйти/ }))
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(plan.current.forgetLocal).not.toHaveBeenCalled()
    expect(screen.getByText(/Не удалось выйти/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Аккаунт/ })).toBeInTheDocument()
  })
})

describe('R31. Тост синхронизации и автоскрытие', () => {
  it('показывает ошибку синхронизации и скрывает тост через 4 секунды', () => {
    vi.useFakeTimers()
    plan.current = makePlan({
      syncState: 'error',
      syncError: 'Нет связи',
    })

    render(<App />)
    expect(screen.getByText('Нет связи')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(4_000)
    })
    expect(screen.queryByText('Нет связи')).not.toBeInTheDocument()
  })
})
