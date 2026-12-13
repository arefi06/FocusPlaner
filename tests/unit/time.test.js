import { describe, expect, it } from 'vitest'
import {
  formatClock,
  formatDayTitle,
  formatDuration,
  formatSecondsAsDuration,
  todayKey,
} from '../../src/utils/time.js'

describe('B07. Часы таймера форматируются без 00:60 и отрицательных значений', () => {
  it.each([
    [0, '00:00'],
    [59, '00:59'],
    [60, '01:00'],
    [3599, '59:59'],
    [3600, '60:00'],
    [-1, '00:00'],
    [59.9, '00:59'],
  ])('formatClock(%s) → %s', (input, expected) => {
    expect(formatClock(input)).toBe(expected)
  })
})

describe('B08. Сводка показывает длительности и секунды без потери смысла', () => {
  it.each([
    [0, '0 мин'],
    [59, '59 мин'],
    [60, '1 ч'],
    [61, '1 ч 1 мин'],
    [175, '2 ч 55 мин'],
    [180, '3 ч'],
  ])('formatDuration(%s) → %s', (input, expected) => {
    expect(formatDuration(input)).toBe(expected)
  })

  it.each([
    [0, '0 мин'],
    [1, '1 с'],
    [30, '30 с'],
    [59, '59 с'],
    [60, '1 мин'],
    [89, '1 мин'],
    [90, '2 мин'],
    [1500, '25 мин'],
    [3600, '1 ч'],
  ])('formatSecondsAsDuration(%s) → %s', (input, expected) => {
    expect(formatSecondsAsDuration(input)).toBe(expected)
  })
})

describe('B09. Ключ дня считается по локальной дате', () => {
  it.each([
    [new Date(2026, 0, 5), '2026-01-05'],
    [new Date(2026, 8, 9), '2026-09-09'],
    [new Date(2026, 11, 31), '2026-12-31'],
  ])('todayKey(%s) → %s', (date, expected) => {
    expect(todayKey(date)).toBe(expected)
  })
})

describe('R28. Дата дня и переключение дня', () => {
  it('formatDayTitle(5 января 2026) → «5 января, понедельник»', () => {
    expect(formatDayTitle(new Date(2026, 0, 5))).toBe('5 января, понедельник')
  })
})

describe('R32. Форматирование не показывает NaN', () => {
  it.each([
    [formatClock, NaN, '00:00'],
    [formatClock, Infinity, '00:00'],
    [formatDuration, NaN, '0 мин'],
    [formatDuration, Infinity, '0 мин'],
    [formatSecondsAsDuration, NaN, '0 мин'],
    [formatSecondsAsDuration, Infinity, '0 мин'],
  ])('%s(%s) → %s', (formatter, input, expected) => {
    expect(formatter(input)).toBe(expected)
  })
})
