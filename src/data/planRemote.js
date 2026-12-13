import { supabase } from '../lib/supabase'
import { syncErrorMessage } from '../auth/errors'
import { createId, isUuid, normalizeDay } from '../storage'

const DAY_COLUMNS = 'day, updated_at'
const ITEM_COLUMNS =
  'id, day, position, type, title, duration_min, status, spent_sec'

function rowToItem(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    durationMin: row.duration_min,
    status: row.status,
    spentSec: row.spent_sec,
    order: row.position,
  }
}

export function itemsToPayload(items) {
  return items.map((item) => ({
    id: isUuid(item.id) ? item.id : createId(),
    type: item.type,
    title: String(item.title ?? '').slice(0, 200),
    durationMin: item.durationMin,
    status: item.status,
    spentSec: item.spentSec,
  }))
}

export async function fetchDay(userId, day) {
  if (!supabase) return { ok: false, error: 'Supabase не настроен.' }

  const [dayResult, itemsResult] = await Promise.all([
    supabase
      .from('plan_days')
      .select(DAY_COLUMNS)
      .eq('user_id', userId)
      .eq('day', day)
      .maybeSingle(),
    supabase
      .from('plan_items')
      .select(ITEM_COLUMNS)
      .eq('user_id', userId)
      .eq('day', day)
      .order('position', { ascending: true }),
  ])

  if (dayResult.error) {
    return { ok: false, error: syncErrorMessage(dayResult.error), raw: dayResult.error }
  }
  if (itemsResult.error) {
    return { ok: false, error: syncErrorMessage(itemsResult.error), raw: itemsResult.error }
  }
  if (!dayResult.data) {
    return { ok: true, exists: false, day: null }
  }

  return {
    ok: true,
    exists: true,
    day: normalizeDay({
      items: (itemsResult.data ?? []).map(rowToItem),
      updatedAt: dayResult.data.updated_at,
    }),
  }
}

export async function fetchAllDays(userId) {
  if (!supabase) return { ok: false, error: 'Supabase не настроен.' }

  const [daysResult, itemsResult] = await Promise.all([
    supabase.from('plan_days').select(DAY_COLUMNS).eq('user_id', userId),
    supabase
      .from('plan_items')
      .select(ITEM_COLUMNS)
      .eq('user_id', userId)
      .order('position', { ascending: true }),
  ])

  if (daysResult.error) {
    return { ok: false, error: syncErrorMessage(daysResult.error), raw: daysResult.error }
  }
  if (itemsResult.error) {
    return { ok: false, error: syncErrorMessage(itemsResult.error), raw: itemsResult.error }
  }

  const itemsByDay = new Map()
  for (const row of itemsResult.data ?? []) {
    if (!itemsByDay.has(row.day)) itemsByDay.set(row.day, [])
    itemsByDay.get(row.day).push(rowToItem(row))
  }

  const days = {}
  for (const row of daysResult.data ?? []) {
    days[row.day] = normalizeDay({
      items: itemsByDay.get(row.day) ?? [],
      updatedAt: row.updated_at,
    })
  }

  return { ok: true, days }
}

export async function hasAnyDays(userId) {
  if (!supabase) return { ok: false, error: 'Supabase не настроен.' }

  const { count, error } = await supabase
    .from('plan_days')
    .select('day', { count: 'exact', head: true })
    .eq('user_id', userId)

  if (error) return { ok: false, error: syncErrorMessage(error), raw: error }
  return { ok: true, hasDays: (count ?? 0) > 0 }
}

export async function saveDay(userId, day, items) {
  if (!supabase) return { ok: false, error: 'Supabase не настроен.' }

  const { error } = await supabase.rpc('save_day', {
    p_day: day,
    p_items: itemsToPayload(items),
  })

  if (error) return { ok: false, error: syncErrorMessage(error), raw: error }
  return { ok: true, savedAt: new Date().toISOString() }
}

export async function importDays(userId, days) {
  if (!supabase) return { ok: false, error: 'Supabase не настроен.' }

  const entries = Object.entries(days ?? {}).filter(([, value]) =>
    Array.isArray(value?.items),
  )

  for (const [day, value] of entries) {
    const result = await saveDay(userId, day, value.items)
    if (!result.ok) return result
  }

  return { ok: true, imported: entries.length }
}
