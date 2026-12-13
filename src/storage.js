import {
  ITEM_TYPES,
  MAX_DURATION,
  MAX_TITLE_LENGTH,
  MIN_DURATION,
  STATUS,
  STORAGE_KEY,
  USER_CACHE_PREFIX,
  AUTH_LINKED_SUFFIX,
} from './constants'

const VALID_STATUSES = new Set(Object.values(STATUS))
const VALID_TYPES = new Set(Object.values(ITEM_TYPES))
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

// Ключи, которые принадлежат данным плана (гость, кэши, бэкапы, старый демо-вход).
// Токен Supabase (`focus-planner.auth.*`) сюда не входит: им управляет библиотека.
const APP_STATE_PREFIXES = [
  'focus-planner.v1',
  'focus-planner.v2.',
  'focus-planner.demo-auth.',
]
const AUTH_STATE_PREFIX = 'focus-planner.auth.'
const BACKUP_KEY_PREFIX = 'focus-planner.v1.pre-cloud.'
const BACKUP_TTL_MS = 7 * 24 * 60 * 60 * 1000

function randomUuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()

  const bytes = new Uint8Array(16)
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function createId() {
  return randomUuid()
}

export function isUuid(value) {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

export function userCacheKey(userId) {
  return `${USER_CACHE_PREFIX}${userId}`
}

export function linkedKey(userId) {
  return `${USER_CACHE_PREFIX}${userId}${AUTH_LINKED_SUFFIX}`
}

export function backupKey() {
  return `${BACKUP_KEY_PREFIX}${Date.now()}`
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
    id: isUuid(raw.id) ? raw.id : createId(),
    type,
    title: (title || 'Без названия').slice(0, MAX_TITLE_LENGTH),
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

export function loadState(key = STORAGE_KEY) {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.version !== 1 || !parsed.days || typeof parsed.days !== 'object') {
      return null
    }
    const days = {}
    for (const [dayKey, value] of Object.entries(parsed.days)) {
      if (DATE_KEY_PATTERN.test(dayKey)) days[dayKey] = normalizeDay(value)
    }
    return {
      activeDate: typeof parsed.activeDate === 'string' ? parsed.activeDate : null,
      days,
    }
  } catch {
    return null
  }
}

export function saveState(state, key = STORAGE_KEY) {
  try {
    if (typeof localStorage === 'undefined') return false
    localStorage.setItem(key, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function clearState(key = STORAGE_KEY) {
  try {
    if (typeof localStorage === 'undefined') return false
    localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

// Выход из аккаунта: убираем гостевой план, кэши всех пользователей, маркеры и
// резервные копии. Токен Supabase не трогаем — его удаляет auth.signOut().
export function clearAppState() {
  try {
    if (typeof localStorage === 'undefined') return false
    const keys = []
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (!key || key.startsWith(AUTH_STATE_PREFIX)) continue
      if (APP_STATE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        keys.push(key)
      }
    }
    for (const key of keys) localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

// Бэкапы перед слиянием живут ограниченное время, чтобы в браузере не копились
// названия планов. Битые/устаревшие ключи удаляются.
export function pruneBackups(maxAgeMs = BACKUP_TTL_MS, now = Date.now()) {
  try {
    if (typeof localStorage === 'undefined') return 0
    const expired = []
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (!key || !key.startsWith(BACKUP_KEY_PREFIX)) continue
      const createdAt = Number(key.slice(BACKUP_KEY_PREFIX.length))
      if (!Number.isFinite(createdAt) || now - createdAt > maxAgeMs) {
        expired.push(key)
      }
    }
    for (const key of expired) localStorage.removeItem(key)
    return expired.length
  } catch {
    return 0
  }
}

export function markLinked(userId) {
  try {
    if (typeof localStorage === 'undefined') return false
    localStorage.setItem(linkedKey(userId), '1')
    return true
  } catch {
    return false
  }
}

export function isLinked(userId) {
  try {
    if (typeof localStorage === 'undefined') return false
    return localStorage.getItem(linkedKey(userId)) === '1'
  } catch {
    return false
  }
}
