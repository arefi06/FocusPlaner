import { useCallback, useEffect, useReducer, useRef } from 'react'
import { ITEM_TYPES, STATUS } from '../constants'
import {
  clampDuration,
  createEmptyDay,
  createId,
  loadState,
  saveState,
} from '../storage'
import { todayKey } from '../utils/time'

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
          if (action.patch.spentSec !== undefined) {
            next.spentSec = clampSpent(next, action.patch.spentSec)
          }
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
  const stored = loadState()
  const days = stored?.days ?? {}
  const date = todayKey()
  if (!days[date]) days[date] = createEmptyDay()
  return { activeDate: date, days }
}

export function useDayPlan({ holdDateSwitch = false } = {}) {
  const [state, dispatch] = useReducer(reducer, undefined, createInitialState)
  const holdDateSwitchRef = useRef(holdDateSwitch)
  holdDateSwitchRef.current = holdDateSwitch

  useEffect(() => {
    saveState({ version: 1, activeDate: state.activeDate, days: state.days })
  }, [state])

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

  const addItem = useCallback(({ type, title, durationMin }) => {
    dispatch({
      type: 'addItem',
      item: {
        id: createId(),
        type: type === ITEM_TYPES.BREAK ? ITEM_TYPES.BREAK : ITEM_TYPES.TASK,
        title: String(title ?? '').trim() || 'Без названия',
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
      if (trimmed) next.title = trimmed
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
    addItem,
    updateItem,
    removeItem,
    moveItem,
    beginItem,
    setSpent,
    finishItem,
  }
}
