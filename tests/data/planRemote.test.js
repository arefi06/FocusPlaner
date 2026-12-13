import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
}))

vi.mock('../../src/lib/supabase.js', () => ({ supabase: db }))

const { fetchAllDays, fetchDay, hasAnyDays } = await import(
  '../../src/data/planRemote.js'
)

const DAY = '2026-12-13'
const USER = 'user-a'

function query(result) {
  const calls = []
  const builder = {
    select(...args) {
      calls.push(['select', ...args])
      return builder
    },
    eq(column, value) {
      calls.push(['eq', column, value])
      return builder
    },
    order(...args) {
      calls.push(['order', ...args])
      return builder
    },
    maybeSingle() {
      calls.push(['maybeSingle'])
      return Promise.resolve(result)
    },
    then(resolve, reject) {
      return Promise.resolve(result).then(resolve, reject)
    },
  }
  return { builder, calls }
}

beforeEach(() => {
  db.from.mockReset()
  db.rpc.mockReset()
})

describe('B17. Выборки плана всегда ограничены своим user_id', () => {
  it('fetchDay фильтрует день и пункты по user_id', async () => {
    const days = query({
      data: { day: DAY, updated_at: '2026-12-13T10:00:00.000Z' },
      error: null,
    })
    const items = query({ data: [], error: null })
    db.from.mockImplementation((table) =>
      table === 'plan_days' ? days.builder : items.builder,
    )

    const result = await fetchDay(USER, DAY)

    expect(result.ok).toBe(true)
    expect(days.calls).toContainEqual(['eq', 'user_id', USER])
    expect(items.calls).toContainEqual(['eq', 'user_id', USER])
    expect(items.calls).toContainEqual(['eq', 'day', DAY])
  })

  it('fetchAllDays фильтрует оба запроса по user_id', async () => {
    const days = query({ data: [], error: null })
    const items = query({ data: [], error: null })
    db.from.mockImplementation((table) =>
      table === 'plan_days' ? days.builder : items.builder,
    )

    const result = await fetchAllDays(USER)

    expect(result.ok).toBe(true)
    expect(days.calls).toContainEqual(['eq', 'user_id', USER])
    expect(items.calls).toContainEqual(['eq', 'user_id', USER])
  })

  it('hasAnyDays считает только дни пользователя', async () => {
    const days = query({ count: 0, error: null })
    db.from.mockReturnValue(days.builder)

    const result = await hasAnyDays(USER)

    expect(result).toEqual({ ok: true, hasDays: false })
    expect(days.calls).toContainEqual(['eq', 'user_id', USER])
  })
})
