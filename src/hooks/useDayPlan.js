import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { ITEM_TYPES, MAX_TITLE_LENGTH, STATUS, STORAGE_KEY } from '../constants'
import { clampDuration, createEmptyDay, createId, saveState, userCacheKey } from '../storage'
import { todayKey } from '../utils/time'
import { syncErrorMessage } from '../auth/errors'
import { applyMerge, bootstrap, clearLocal } from '../data/planRepository'
import { saveDay } from '../data/planRemote'

function reindex(items) {
  return items.map((item, index) => ({ ...item, order: index }))
}

function clampSpent(item, sec) {
  const plannedSec = item.durationMin * 60
  const safe = Number.isFinite(Number(sec)) ? Math.round(Number(sec)) : 0
  return Math.min(plannedSec, Math.max(0, safe))
}

function updateDay(state, updater) {
  const day = state.days[state.activeDate] ?? createEmptyDay()
  return {
    ...state,
    days: {
      ...state.days,
      [state.activeDate]: {
        items: reindex(updater(day.items)),
        updatedAt: new Date().toISOString(),
      },
    },
  }
}

function reducer(state, action) {
  switch (action.type) {
    case 'hydrate':
      return {
        activeDate: action.doc?.activeDate ?? state.activeDate,
        days: action.doc?.days ?? state.days,
      }
    case 'switchDay': {
      if (state.activeDate === action.date) return state
      const days = state.days[action.date]
        ? state.days
        : { ...state.days, [action.date]: createEmptyDay() }
      return { ...state, activeDate: action.date, days }
    }
    case 'addItem':
      return updateDay(state, (items) => [...items, action.item])
    case 'updateItem':
      return updateDay(state, (items) =>
        items.map((item) => {
          if (item.id !== action.id) return item
          const next = { ...item, ...action.patch }
          next.spentSec = clampSpent(next, next.spentSec)
          return next
        }),
      )
    case 'removeItem':
      return updateDay(state, (items) => items.filter((item) => item.id !== action.id))
    case 'moveItem': {
      const items = [...(state.days[state.activeDate]?.items ?? [])]
      const index = items.findIndex((item) => item.id === action.id)
      const target = index + action.delta
      if (index < 0 || target < 0 || target >= items.length) return state
      const [moved] = items.splice(index, 1)
      items.splice(target, 0, moved)
      return updateDay(state, () => items)
    }
    case 'beginItem':
      return updateDay(state, (items) =>
        items.map((item) =>
          item.id === action.id
            ? {
                ...item,
                status: STATUS.IN_PROGRESS,
                spentSec: action.resetSpent ? 0 : clampSpent(item, item.spentSec),
              }
            : item,
        ),
      )
    case 'setSpent':
      return updateDay(state, (items) =>
        items.map((item) =>
          item.id === action.id
            ? { ...item, spentSec: clampSpent(item, action.sec) }
            : item,
        ),
      )
    case 'finishItem':
      return updateDay(state, (items) =>
        items.map((item) =>
          item.id === action.id
            ? {
                ...item,
                status: action.status,
                spentSec: clampSpent(item, action.sec),
              }
            : item,
        ),
      )
    default:
      return state
  }
}

function createInitialState() {
  const date = todayKey()
  return { activeDate: date, days: { [date]: createEmptyDay() } }
}

export function useDayPlan({
  holdDateSwitch = false,
  userId = null,
  authLoading = false,
} = {}) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState)
  const [loading, setLoading] = useState(true)
  const [loadedFor, setLoadedFor] = useState(null)
  const [syncState, setSyncState] = useState('local')
  const [syncError, setSyncError] = useState(null)
  const [merge, setMerge] = useState(null)
  const [mergeBusy, setMergeBusy] = useState(false)
  const [mergeError, setMergeError] = useState(null)

  const stateRef = useRef(state)
  stateRef.current = state
  const userIdRef = useRef(userId)
  userIdRef.current = userId
  const syncStateRef = useRef(syncState)
  syncStateRef.current = syncState
  const mergeRef = useRef(merge)
  mergeRef.current = merge
  const hydratedRef = useRef(false)
  const skipRemoteRef = useRef(true)
  const timerRef = useRef(null)
  const savingRef = useRef(false)
  const pendingRef = useRef(false)
  const holdDateSwitchRef = useRef(holdDateSwitch)
  holdDateSwitchRef.current = holdDateSwitch

  const saveNow = useCallback(async () => {
    const currentUserId = userIdRef.current
    if (!currentUserId || !hydratedRef.current || mergeRef.current) return
    if (savingRef.current) {
      pendingRef.current = true
      return
    }

    const doc = stateRef.current
    const day = doc.activeDate
    const items = doc.days[day]?.items ?? []

    savingRef.current = true
    setSyncState('saving')

    let result
    try {
      result = await saveDay(currentUserId, day, items)
    } catch (error) {
      result = { ok: false, error: syncErrorMessage(error) }
    } finally {
      savingRef.current = false
    }

    if (result.ok) {
      if (pendingRef.current) {
        setSyncState('saving')
      } else {
        setSyncState('saved')
        setSyncError(null)
      }
    } else {
      setSyncState('error')
      setSyncError(result.error)
    }

    if (pendingRef.current) {
      pendingRef.current = false
      void saveNow()
    }
  }, [])

  const scheduleSave = useCallback(
    (delay = 700) => {
      if (!userIdRef.current) return
      setSyncState('saving')
      window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => {
        void saveNow()
      }, delay)
    },
    [saveNow],
  )

  useEffect(() => {
    if (authLoading) return undefined

    let cancelled = false
    hydratedRef.current = false
    skipRemoteRef.current = true
    mergeRef.current = null
    setLoading(true)
    setMerge(null)
    setMergeBusy(false)
    setMergeError(null)

    const day = todayKey()

    bootstrap({ userId, day })
      .then((result) => {
        if (cancelled) return

        hydratedRef.current = true
        skipRemoteRef.current = !result.needsSave
        mergeRef.current = result.needsMerge ? result.merge : null
        dispatch({ type: 'hydrate', doc: result.doc })
        setLoading(false)
        setLoadedFor(userId)

        if (result.needsMerge) {
          setMerge(result.merge)
          setSyncState('local')
          return
        }

        if (result.error) {
          setSyncError(result.error)
          setSyncState(userId ? 'error' : 'local')
          return
        }

        setSyncError(null)
        setSyncState(
          userId ? (result.needsSave ? 'saving' : 'saved') : 'local',
        )
      })
      .catch((error) => {
        if (cancelled) return
        hydratedRef.current = true
        skipRemoteRef.current = true
        setLoading(false)
        setLoadedFor(userId)
        setSyncState(userId ? 'error' : 'local')
        setSyncError(error?.message ?? 'Не удалось загрузить план.')
      })

    return () => {
      cancelled = true
    }
  }, [userId, authLoading])

  useEffect(() => {
    if (!hydratedRef.current) return

    const doc = { version: 1, activeDate: state.activeDate, days: state.days }
    const key = userId ? userCacheKey(userId) : STORAGE_KEY

    if (userId && mergeRef.current) {
      saveState(doc, STORAGE_KEY)
      return
    }

    saveState(doc, key)

    if (!userId) return
    if (skipRemoteRef.current) {
      skipRemoteRef.current = false
      return
    }
    scheduleSave()
  }, [state, userId, scheduleSave])

  useEffect(() => {
    const syncDate = () => {
      if (holdDateSwitchRef.current) return
      dispatch({ type: 'switchDay', date: todayKey() })
    }
    syncDate()
    const intervalId = setInterval(syncDate, 60_000)
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncDate()
    }
    window.addEventListener('focus', syncDate)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      clearInterval(intervalId)
      window.removeEventListener('focus', syncDate)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [holdDateSwitch])

  useEffect(() => {
    const flush = () => {
      if (userIdRef.current && hydratedRef.current) void saveNow()
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    const handleOnline = () => {
      if (syncStateRef.current === 'error') flush()
    }

    window.addEventListener('pagehide', flush)
    window.addEventListener('online', handleOnline)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      window.clearTimeout(timerRef.current)
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('online', handleOnline)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [saveNow])

  const retrySync = useCallback(() => {
    if (!userIdRef.current) return
    pendingRef.current = false
    void saveNow()
  }, [saveNow])

  const resolveMerge = useCallback(
    async (choice) => {
      if (!merge || !userId) return
      setMergeBusy(true)
      setMergeError(null)

      const result = await applyMerge({ userId, choice, merge })
      if (!result.ok) {
        setMergeBusy(false)
        setMergeError(result.error)
        return
      }

      hydratedRef.current = true
      skipRemoteRef.current = true
      mergeRef.current = null
      dispatch({ type: 'hydrate', doc: result.doc })
      setMerge(null)
      setMergeBusy(false)
      setSyncState('saved')
      setSyncError(null)
    },
    [merge, userId],
  )

  const forgetLocal = useCallback(() => {
    hydratedRef.current = false
    mergeRef.current = null
    window.clearTimeout(timerRef.current)
    clearLocal(userIdRef.current)
    setSyncState('local')
    setSyncError(null)
    setMerge(null)
  }, [])

  const addItem = useCallback(({ type, title, durationMin }) => {
    dispatch({
      type: 'addItem',
      item: {
        id: createId(),
        type: type === ITEM_TYPES.BREAK ? ITEM_TYPES.BREAK : ITEM_TYPES.TASK,
        title: (String(title ?? '').trim() || 'Без названия').slice(0, MAX_TITLE_LENGTH),
        durationMin: clampDuration(durationMin),
        status: STATUS.TODO,
        spentSec: 0,
      },
    })
  }, [])

  const updateItem = useCallback((id, patch) => {
    const next = { ...patch }
    if (next.durationMin !== undefined) next.durationMin = clampDuration(next.durationMin)
    if (typeof next.title === 'string') {
      const trimmed = next.title.trim()
      if (trimmed) next.title = trimmed.slice(0, MAX_TITLE_LENGTH)
      else delete next.title
    }
    dispatch({ type: 'updateItem', id, patch: next })
  }, [])

  const removeItem = useCallback((id) => dispatch({ type: 'removeItem', id }), [])
  const moveItem = useCallback((id, delta) => dispatch({ type: 'moveItem', id, delta }), [])
  const beginItem = useCallback(
    (id, { resetSpent = false } = {}) =>
      dispatch({ type: 'beginItem', id, resetSpent }),
    [],
  )
  const setSpent = useCallback(
    (id, sec) => dispatch({ type: 'setSpent', id, sec }),
    [],
  )
  const finishItem = useCallback(
    (id, sec, status) => dispatch({ type: 'finishItem', id, sec, status }),
    [],
  )

  const items = state.days[state.activeDate]?.items ?? []

  return {
    activeDate: state.activeDate,
    items,
    loading: loading || loadedFor !== userId,
    syncState,
    syncError,
    merge,
    mergeBusy,
    mergeError,
    retrySync,
    resolveMerge,
    forgetLocal,
    addItem,
    updateItem,
    removeItem,
    moveItem,
    beginItem,
    setSpent,
    finishItem,
  }
}
