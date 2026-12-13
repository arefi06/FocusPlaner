import {
  ITEM_TYPES,
  MAX_DURATION,
  MIN_DURATION,
  STATUS,
  STORAGE_KEY,
} from './constants'

const VALID_STATUSES = new Set(Object.values(STATUS))
const VALID_TYPES = new Set(Object.values(ITEM_TYPES))
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export function createId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `item-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function clampDuration(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return MIN_DURATION
  return Math.min(MAX_DURATION, Math.max(MIN_DURATION, Math.round(num)))
}

export function createEmptyDay() {
  return { items: [], updatedAt: new Date().toISOString() }
}

function normalizeItem(raw) {
  if (!raw || typeof raw !== 'object') return null
  const type = VALID_TYPES.has(raw.type) ? raw.type : ITEM_TYPES.TASK
  const title = typeof raw.title === 'string' ? raw.title.trim() : ''
  const durationMin = clampDuration(raw.durationMin)
  const plannedSec = durationMin * 60
  const spentSec = Number.isFinite(Number(raw.spentSec))
    ? Math.min(plannedSec, Math.max(0, Math.floor(Number(raw.spentSec))))
    : 0
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : createId(),
    type,
    title: title || 'Без названия',
    durationMin,
    status: VALID_STATUSES.has(raw.status) ? raw.status : STATUS.TODO,
    spentSec,
  }
}

export function normalizeDay(raw) {
  const items = Array.isArray(raw?.items) ? raw.items : []
  return {
    items: items
      .map(normalizeItem)
      .filter(Boolean)
      .map((item, index) => ({ ...item, order: index })),
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  }
}

export function loadState() {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.version !== 1 || !parsed.days || typeof parsed.days !== 'object') {
      return null
    }
    const days = {}
    for (const [key, value] of Object.entries(parsed.days)) {
      if (DATE_KEY_PATTERN.test(key)) days[key] = normalizeDay(value)
    }
    return { days }
  } catch {
    return null
  }
}

export function saveState(state) {
  try {
    if (typeof localStorage === 'undefined') return false
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
