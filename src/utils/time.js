export function pad2(value) {
  return String(value).padStart(2, '0')
}

function safeNonNegative(value) {
  const num = Number(value)
  return Number.isFinite(num) ? Math.max(0, num) : 0
}

export function formatClock(totalSec) {
  const safe = Math.floor(safeNonNegative(totalSec))
  return `${pad2(Math.floor(safe / 60))}:${pad2(safe % 60)}`
}

export function formatDuration(minutes) {
  const safe = Math.round(safeNonNegative(minutes))
  if (safe < 60) return `${safe} мин`
  const hours = Math.floor(safe / 60)
  const rest = safe % 60
  return rest ? `${hours} ч ${rest} мин` : `${hours} ч`
}

export function formatSecondsAsDuration(totalSec) {
  const safe = Math.round(safeNonNegative(totalSec))
  if (safe === 0) return '0 мин'
  if (safe < 60) return `${safe} с`
  return formatDuration(Math.round(safe / 60))
}

export function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function formatDayTitle(date = new Date()) {
  const dayAndMonth = new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
  }).format(date)
  const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'long' }).format(date)
  return `${dayAndMonth}, ${weekday}`
}
