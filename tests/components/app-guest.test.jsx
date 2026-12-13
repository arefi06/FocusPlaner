import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { todayKey } from '../../src/utils/time.js'
import { createId, loadState, saveState } from '../../src/storage.js'

const auth = vi.hoisted(() => ({
  current: {
    user: null,
    loading: false,
    error: null,
    configured: true,
    sendLink: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
  },
}))

vi.mock('../../src/hooks/useAuth.js', () => ({
  useAuth: () => auth.current,
}))

vi.mock('../../src/lib/supabase.js', () => ({
  authLinkError: null,
  isSupabaseConfigured: false,
  supabase: null,
}))

const { default: App } = await import('../../src/App.jsx')

const DAY = todayKey()

function item(title, overrides = {}) {
  return {
    id: createId(),
    type: 'task',
    title,
    durationMin: 1,
    status: 'todo',
    spentSec: 0,
    order: 0,
    ...overrides,
  }
}

function seed(items) {
  saveState(
    {
      version: 1,
      activeDate: DAY,
      days: {
        [DAY]: {
          items: items.map((entry, index) => ({ ...entry, order: index })),
          updatedAt: new Date().toISOString(),
        },
      },
    },
    'focus-planner.v1',
  )
}

function savedItems() {
  return loadState().days[DAY].items
}

async function renderApp() {
  const view = render(<App />)
  await screen.findByText('План на сегодня')
  return view
}

beforeEach(() => {
  localStorage.clear()
  auth.current = {
    user: null,
    loading: false,
    error: null,
    configured: true,
    sendLink: vi.fn(),
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
  }
})

afterEach(() => {
  vi.useRealTimers()
  cleanup()
})

describe('R05. Экран подготовки не меняет статус до фактического старта', () => {
  it('«К плану» до старта оставляет todo, после старта — in_progress', async () => {
    seed([item('A')])
    await renderApp()

    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    expect(screen.getByRole('timer')).toBeInTheDocument()
    expect(savedItems()[0].status).toBe('todo')

    fireEvent.click(screen.getByRole('button', { name: /К плану/ }))
    expect(screen.getByText('План на сегодня')).toBeInTheDocument()
    expect(savedItems()[0].status).toBe('todo')

    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    expect(savedItems()[0].status).toBe('in_progress')

    fireEvent.click(screen.getByRole('button', { name: /К плану/ }))
    expect(savedItems()[0].status).toBe('in_progress')
    expect(document.querySelector('[data-selected="true"]')).toHaveTextContent('A')
  })
})

describe('R06. Досрочное завершение и пропуск', () => {
  it('досрочно → partial; пропуск → skipped и сразу следующий пункт', async () => {
    seed([item('A'), item('B', { type: 'break', durationMin: 5 }), item('C')])
    await renderApp()
    vi.useFakeTimers()

    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Завершить досрочно' }))

    expect(screen.getByText('План на сегодня')).toBeInTheDocument()
    expect(savedItems()[0]).toMatchObject({
      status: 'partial',
      spentSec: 10,
    })

    fireEvent.click(screen.getByText('B').closest('article'))
    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    fireEvent.click(screen.getByRole('button', { name: 'Пропустить' }))

    expect(screen.getByRole('timer')).toBeInTheDocument()
    expect(screen.getByText('C')).toBeInTheDocument()
    expect(savedItems()[1].status).toBe('skipped')
  })
})

describe('R07. Ноль завершает сессию и «Дальше» идёт по порядку плана', () => {
  it('1 минута → done, spentSec = 60, следующим открывается перерыв B, а не задача C', async () => {
    seed([item('A'), item('B', { type: 'break', durationMin: 1 }), item('C')])
    await renderApp()
    vi.useFakeTimers()

    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    act(() => {
      vi.advanceTimersByTime(60_000)
    })

    expect(screen.getByText('A')).toBeInTheDocument()
    expect(screen.getByText(/1 мин · Выполнено/)).toBeInTheDocument()
    expect(savedItems()[0]).toMatchObject({ status: 'done', spentSec: 60 })

    fireEvent.click(screen.getByRole('button', { name: /Дальше: B/ }))

    expect(screen.getByRole('timer')).toBeInTheDocument()
    expect(screen.getByText('B')).toBeInTheDocument()
    expect(screen.queryByText('C')).not.toBeInTheDocument()
  })
})

describe('R09. Reload не продолжает сессию, но сохраняет статус и время', () => {
  it('открывает план с in_progress и spentSec без таймера', async () => {
    seed([item('A', { status: 'in_progress', spentSec: 30 })])
    await renderApp()

    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(savedItems()[0]).toMatchObject({
      status: 'in_progress',
      spentSec: 30,
    })
    expect(screen.getByText(/отработано 30 с/)).toBeInTheDocument()
  })
})

describe('R17. Выбор карточки и возврат после таймера', () => {
  it('одна выбранная, «Старт» у неё, после «К плану» — использованная, после reload — первая', async () => {
    seed([item('A'), item('B'), item('C')])
    const first = await renderApp()

    expect(document.querySelectorAll('[data-selected="true"]')).toHaveLength(1)
    expect(document.querySelector('[data-selected="true"]')).toHaveTextContent('A')
    expect(screen.getAllByRole('button', { name: 'Старт' })).toHaveLength(1)

    fireEvent.click(screen.getByText('B').closest('article'))
    expect(document.querySelector('[data-selected="true"]')).toHaveTextContent('B')

    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    fireEvent.click(screen.getByRole('button', { name: /К плану/ }))
    expect(document.querySelector('[data-selected="true"]')).toHaveTextContent('B')

    first.unmount()
    await renderApp()
    expect(document.querySelector('[data-selected="true"]')).toHaveTextContent('A')
  })
})

describe('R18. Чекпоинты spentSec', () => {
  it('раз в 10 секунд и на pagehide сохраняет отработанное время', async () => {
    seed([item('A')])
    await renderApp()
    vi.useFakeTimers()

    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    fireEvent.click(screen.getByRole('button', { name: 'Старт' }))
    act(() => {
      vi.advanceTimersByTime(10_000)
    })

    expect(savedItems()[0].spentSec).toBe(10)

    act(() => {
      vi.advanceTimersByTime(5_000)
      window.dispatchEvent(new Event('pagehide'))
    })

    expect(savedItems()[0].spentSec).toBe(15)
  })
})

describe('R29. Оверлей входа закрывает фон и возвращает фокус', () => {
  it('dialog + inert, Escape закрывает и фокусирует кнопку входа', async () => {
    seed([])
    await renderApp()

    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      media: '',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })

    const trigger = screen.getByRole('button', { name: 'Войти' })
    fireEvent.click(trigger)

    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true')
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-labelledby')
    expect(document.querySelector('[inert]')).not.toBeNull()
    expect(document.body.style.overflow).toBe('hidden')

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.querySelector('[inert]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
})
