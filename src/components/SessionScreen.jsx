import { useEffect, useRef } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { ITEM_TYPES, STATUS, TYPE_LABELS, statusLabel } from '../constants'
import { useSessionTimer } from '../hooks/useSessionTimer'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Progress } from './ui/progress'
import {
  formatClock,
  formatDuration,
  formatSecondsAsDuration,
} from '../utils/time'

const typeCardClass = (type) =>
  type === ITEM_TYPES.BREAK ? 'session-card-break' : 'session-card-task'

const typeBadgeVariant = (type) =>
  type === ITEM_TYPES.BREAK ? 'type-break' : 'type-task'

export default function SessionScreen({
  item,
  nextItem,
  baseSpentSec,
  onBegin,
  onSyncSpent,
  onDone,
  onEarlyFinish,
  onSkip,
  onBackToPlan,
  onClose,
  onNext,
}) {
  const totalSec = item.durationMin * 60
  const initialRemaining = Math.max(
    0,
    Math.min(totalSec, totalSec - baseSpentSec),
  )
  const handledRef = useRef(false)
  const headingRef = useRef(null)
  const syncRef = useRef(() => {})

  const timer = useSessionTimer(totalSec, initialRemaining, (spentSec) => {
    if (handledRef.current) return
    handledRef.current = true
    onDone(spentSec)
  })

  const progress = totalSec > 0 ? Math.min(1, timer.elapsed() / totalSec) : 1
  const canContinue = initialRemaining < totalSec

  syncRef.current = () => {
    if (!timer.started || timer.finished) return
    onSyncSpent(item.id, baseSpentSec + timer.consumed())
  }

  useEffect(() => {
    headingRef.current?.focus()
  }, [timer.finished])

  useEffect(() => {
    if (!timer.started || timer.finished) return undefined
    const flush = () => syncRef.current()
    const intervalId = setInterval(flush, 10_000)
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      clearInterval(intervalId)
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [timer.started, timer.finished, item.id, baseSpentSec, onSyncSpent])

  const start = () => {
    if (!timer.started) onBegin()
    timer.start()
  }

  const pause = () => {
    timer.pause()
    onSyncSpent(item.id, baseSpentSec + timer.consumed())
  }

  const leave = () => {
    if (handledRef.current || timer.finished) {
      onClose()
      return
    }
    if (timer.started && timer.remaining <= 0) return
    onBackToPlan(timer.started ? timer.consumed() : 0)
  }

  const finishEarly = () => {
    if (handledRef.current || timer.finished || !timer.started) return
    if (timer.remaining <= 0) return
    const spentSec = timer.consumed()
    timer.pause()
    onEarlyFinish(spentSec)
  }

  const skip = () => {
    if (handledRef.current || timer.finished) return
    if (timer.started && timer.remaining <= 0) return
    const spentSec = timer.consumed()
    timer.pause()
    onSkip(spentSec)
  }

  if (timer.finished) {
    return (
      <main className="app session screen-enter">
        <Button
          type="button"
          variant="link"
          size="link"
          className="session-back"
          onClick={onClose}
        >
          <ArrowLeft />
          К плану
        </Button>
        <section className={`session-card ${typeCardClass(item.type)}`}>
          <div className="card-badges">
            <Badge variant={typeBadgeVariant(item.type)}>
              {TYPE_LABELS[item.type]}
            </Badge>
            <span
              className="card-status-icon card-status-done"
              role="img"
              aria-label="Выполнено"
            >
              <Check aria-hidden="true" />
            </span>
          </div>
          <h1
            className="session-title session-title-finished"
            tabIndex={-1}
            ref={headingRef}
          >
            {item.title}
          </h1>
          <p className="session-meta">
            {formatDuration(item.durationMin)} · {statusLabel(STATUS.DONE)}
          </p>
          <div className="session-actions">
            {nextItem ? (
              <Button
                type="button"
                className="h-auto min-h-[38px] whitespace-normal px-4 py-2"
                onClick={onNext}
              >
                Дальше: {nextItem.title}
              </Button>
            ) : (
              <Button type="button" onClick={onClose}>
                К плану
              </Button>
            )}
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="app session screen-enter">
      <Button
        type="button"
        variant="link"
        size="link"
        className="session-back"
        onClick={leave}
      >
        <ArrowLeft />
        К плану
      </Button>

      <section className={`session-card ${typeCardClass(item.type)}`}>
        <div className="card-badges">
          <Badge variant={typeBadgeVariant(item.type)}>
            {TYPE_LABELS[item.type]}
          </Badge>
          <Badge className="badge-on-tint">
            {formatDuration(item.durationMin)}
          </Badge>
          {baseSpentSec > 0 && (
            <Badge className="badge-on-tint">
              уже отработано {formatSecondsAsDuration(baseSpentSec)}
            </Badge>
          )}
        </div>

        <h1 className="session-title" tabIndex={-1} ref={headingRef}>
          {item.title}
        </h1>

        <p
          className="clock"
          role="timer"
          aria-label={`Осталось ${formatClock(timer.remaining)}`}
        >
          {formatClock(timer.remaining)}
        </p>

        <Progress
          className="progress"
          value={Math.round(progress * 100)}
          aria-label="Прогресс сессии"
        />

        <div className="session-actions">
          {timer.started ? (
            <Button
              type="button"
              onClick={timer.running ? pause : start}
            >
              {timer.running ? 'Пауза' : 'Продолжить'}
            </Button>
          ) : (
            <Button type="button" onClick={start}>
              {canContinue ? 'Продолжить' : 'Старт'}
            </Button>
          )}
          {timer.started && (
            <Button
              type="button"
              variant="outline"
              onClick={finishEarly}
            >
              Завершить досрочно
            </Button>
          )}
          <Button type="button" variant="outline" onClick={skip}>
            Пропустить
          </Button>
        </div>

        <p className="session-next">
          {nextItem
            ? `Далее: ${TYPE_LABELS[nextItem.type].toLowerCase()} «${nextItem.title}» · ${formatDuration(nextItem.durationMin)}`
            : 'Больше незавершённых пунктов нет'}
        </p>
      </section>
    </main>
  )
}
