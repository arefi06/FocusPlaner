export const STORAGE_KEY = 'focus-planner.v1'
export const USER_CACHE_PREFIX = 'focus-planner.v2.'
export const AUTH_LINKED_SUFFIX = '.linked'
export const MAX_TITLE_LENGTH = 200

export const ITEM_TYPES = {
  TASK: 'task',
  BREAK: 'break',
}

export const TASK_PRESETS = [15, 25, 45, 50, 90]
export const BREAK_PRESETS = [5, 10, 15]

export const MIN_DURATION = 1
export const MAX_DURATION = 180
export const DEFAULT_TASK_DURATION = 45
export const DEFAULT_BREAK_DURATION = 10

export const STATUS = {
  TODO: 'todo',
  IN_PROGRESS: 'in_progress',
  DONE: 'done',
  PARTIAL: 'partial',
  SKIPPED: 'skipped',
}

export const TYPE_LABELS = {
  [ITEM_TYPES.TASK]: 'Сессия',
  [ITEM_TYPES.BREAK]: 'Перерыв',
}

const STATUS_LABELS = {
  [STATUS.TODO]: 'Не начато',
  [STATUS.IN_PROGRESS]: 'В работе',
  [STATUS.DONE]: 'Выполнено',
  [STATUS.PARTIAL]: 'Частично',
  [STATUS.SKIPPED]: 'Пропущено',
}

export function statusLabel(status) {
  return STATUS_LABELS[status] ?? status
}

export function presetsFor(type) {
  return type === ITEM_TYPES.BREAK ? BREAK_PRESETS : TASK_PRESETS
}

export function defaultDuration(type) {
  return type === ITEM_TYPES.BREAK ? DEFAULT_BREAK_DURATION : DEFAULT_TASK_DURATION
}
