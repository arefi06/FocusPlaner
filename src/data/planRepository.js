import { STORAGE_KEY } from '../constants'
import {
  backupKey,
  clearAppState,
  clearState,
  createEmptyDay,
  loadState,
  markLinked,
  pruneBackups,
  saveState,
  userCacheKey,
} from '../storage'
import { fetchAllDays, fetchDay, hasAnyDays, importDays } from './planRemote'

function hasItems(doc) {
  return Object.values(doc?.days ?? {}).some(
    (day) => Array.isArray(day?.items) && day.items.length > 0,
  )
}

function withToday(doc, day) {
  const days = doc?.days && typeof doc.days === 'object' ? doc.days : {}
  return {
    version: 1,
    activeDate: day,
    days: {
      ...days,
      [day]: days[day] ?? createEmptyDay(),
    },
  }
}

export function loadGuestDoc() {
  const stored = loadState(STORAGE_KEY)
  if (!stored) return null
  return { version: 1, activeDate: stored.activeDate, days: stored.days }
}

export function loadUserCache(userId) {
  const stored = loadState(userCacheKey(userId))
  if (!stored) return null
  return { version: 1, activeDate: stored.activeDate, days: stored.days }
}

export function saveGuestDoc(doc) {
  saveState(doc, STORAGE_KEY)
}

export function saveUserCache(userId, doc) {
  saveState(doc, userCacheKey(userId))
}

// Полный выход: удаляем данные плана всех аккаунтов на этом устройстве,
// включая резервные копии. Серверные данные и токен Supabase не затрагиваются.
export function clearLocal() {
  clearAppState()
}

export function countDays(days) {
  return Object.keys(days ?? {}).length
}

export function countItems(days) {
  return Object.values(days ?? {}).reduce(
    (sum, day) => sum + (Array.isArray(day?.items) ? day.items.length : 0),
    0,
  )
}

export async function bootstrap({ userId, day }) {
  pruneBackups()
  const guest = loadGuestDoc()

  if (!userId) {
    return {
      doc: withToday(guest, day),
      source: 'guest',
      needsMerge: false,
      error: null,
    }
  }

  const cache = loadUserCache(userId)
  const remoteDay = await fetchDay(userId, day)

  if (!remoteDay.ok) {
    return {
      doc: withToday(cache ?? guest, day),
      source: 'cache',
      needsMerge: false,
      error: remoteDay.error,
    }
  }

  if (!cache && hasItems(guest)) {
    const remoteAny = await hasAnyDays(userId)
    if (!remoteAny.ok) {
      return {
        doc: withToday(guest, day),
        source: 'guest',
        needsMerge: false,
        error: remoteAny.error,
      }
    }

    if (!remoteAny.hasDays) {
      const imported = await importDays(userId, guest.days)
      if (!imported.ok) {
        return {
          doc: withToday(guest, day),
          source: 'guest',
          needsMerge: false,
          error: imported.error,
        }
      }

      markLinked(userId)
      const doc = withToday(guest, day)
      saveUserCache(userId, doc)
      clearState(STORAGE_KEY)
      return {
        doc,
        source: 'cloud',
        needsMerge: false,
        migrated: true,
        error: null,
      }
    }

    const remoteAll = await fetchAllDays(userId)
    if (!remoteAll.ok) {
      return {
        doc: withToday(guest, day),
        source: 'guest',
        needsMerge: false,
        error: remoteAll.error,
      }
    }

    return {
      doc: withToday(guest, day),
      source: 'guest',
      needsMerge: true,
      merge: {
        day,
        guestDays: guest.days,
        remoteDays: remoteAll.days,
      },
      error: null,
    }
  }

  let doc = cache ?? { version: 1, activeDate: day, days: {} }
  const localDay = doc.days?.[day]
  const needsSave = Boolean(
    localDay &&
      (!remoteDay.exists ||
        new Date(localDay.updatedAt) > new Date(remoteDay.day.updatedAt)),
  )

  if (remoteDay.exists) {
    const remoteNewer =
      !localDay || new Date(remoteDay.day.updatedAt) >= new Date(localDay.updatedAt)
    if (remoteNewer) {
      doc = {
        ...doc,
        days: { ...doc.days, [day]: remoteDay.day },
      }
    }
  } else if (!localDay) {
    doc = {
      ...doc,
      days: { ...doc.days, [day]: createEmptyDay() },
    }
  }

  const next = withToday(doc, day)
  saveUserCache(userId, next)
  return {
    doc: next,
    source: 'cloud',
    needsMerge: false,
    needsSave,
    error: null,
  }
}

export async function applyMerge({ userId, choice, merge }) {
  const guest = loadGuestDoc()
  pruneBackups()
  if (guest) saveState(guest, backupKey())

  if (choice === 'cloud') {
    markLinked(userId)
    clearState(STORAGE_KEY)
    const doc = withToday({ version: 1, days: merge.remoteDays }, merge.day)
    saveUserCache(userId, doc)
    return { ok: true, doc }
  }

  if (choice === 'local') {
    const imported = await importDays(userId, merge.guestDays)
    if (!imported.ok) return { ok: false, error: imported.error }

    markLinked(userId)
    clearState(STORAGE_KEY)
    const doc = withToday(
      {
        version: 1,
        days: { ...merge.remoteDays, ...merge.guestDays },
      },
      merge.day,
    )
    saveUserCache(userId, doc)
    return { ok: true, doc }
  }

  const chosen = { ...merge.remoteDays }
  for (const [value, guestDay] of Object.entries(merge.guestDays)) {
    const remoteDay = chosen[value]
    if (
      !remoteDay ||
      new Date(guestDay.updatedAt) > new Date(remoteDay.updatedAt)
    ) {
      chosen[value] = guestDay
    }
  }

  const imported = await importDays(userId, chosen)
  if (!imported.ok) return { ok: false, error: imported.error }

  markLinked(userId)
  clearState(STORAGE_KEY)
  const doc = withToday({ version: 1, days: chosen }, merge.day)
  saveUserCache(userId, doc)
  return { ok: true, doc }
}
