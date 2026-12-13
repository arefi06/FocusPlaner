import { useEffect, useId, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  Ellipsis,
  Pencil,
  SkipForward,
  Trash2,
} from 'lucide-react'
import { ITEM_TYPES, MAX_TITLE_LENGTH, STATUS, TYPE_LABELS } from '../constants'
import { formatDuration, formatSecondsAsDuration } from '../utils/time'
import DurationPicker from './DurationPicker.jsx'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Input } from './ui/input'

export default function PlanItemCard({
  item,
  index,
  total,
  isNext,
  selected,
  onSelect,
  onStart,
  onUpdate,
  onRemove,
  onMove,
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(item.title)
  const [duration, setDuration] = useState(item.durationMin)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  const menuId = useId()

  const canRepeat = item.status === STATUS.DONE || item.status === STATUS.SKIPPED
  const canContinue =
    item.spentSec > 0 &&
    (item.status === STATUS.IN_PROGRESS || item.status === STATUS.PARTIAL)
  const startLabel = canRepeat ? 'Повторить' : canContinue ? 'Продолжить' : 'Старт'

  const beginEdit = () => {
    setTitle(item.title)
    setDuration(item.durationMin)
    setEditing(true)
  }

  const save = (event) => {
    event.preventDefault()
    if (!title.trim()) return
    onUpdate(item.id, { title, durationMin: duration })
    setEditing(false)
  }

  const remove = () => {
    if (window.confirm(`Удалить пункт «${item.title}»?`)) onRemove(item.id)
  }

  const typeClass =
    item.type === ITEM_TYPES.TASK ? 'card-task' : 'card-break'
  const typeVariant =
    item.type === ITEM_TYPES.TASK ? 'type-task' : 'type-break'
  const isDone = item.status === STATUS.DONE
  const isSkipped = item.status === STATUS.SKIPPED
  const statusClass = isDone || isSkipped ? ' card-completed' : ''
  const selectedClass = selected ? ' card-selected' : ''

  const selectCard = () => onSelect?.(item.id)

  useEffect(() => {
    if (!menuOpen) return undefined
    const closeOnOutside = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      menuRef.current?.querySelector('.card-menu-trigger')?.focus()
    }
    document.addEventListener('pointerdown', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [menuOpen])

  const runMenuAction = (action) => {
    setMenuOpen(false)
    action()
    requestAnimationFrame(() => {
      menuRef.current?.querySelector('.card-menu-trigger')?.focus()
    })
  }

  if (editing) {
    return (
      <article
        className={`card card-editing ${typeClass}${statusClass}${selectedClass}`}
      >
        <form className="card-edit" onSubmit={save}>
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            aria-label="Название пункта"
            maxLength={MAX_TITLE_LENGTH}
            autoFocus
          />
          <DurationPicker type={item.type} value={duration} onChange={setDuration} />
          <div className="card-foot">
            <Button type="submit" disabled={!title.trim()}>
              Сохранить
            </Button>
            <Button type="button" variant="outline" onClick={() => setEditing(false)}>
              Отмена
            </Button>
          </div>
        </form>
      </article>
    )
  }

  return (
    <article
      className={`card ${typeClass}${statusClass}${isNext ? ' card-next' : ''}${selectedClass}`}
      data-selected={selected ? 'true' : 'false'}
      onClick={selectCard}
      onFocusCapture={selectCard}
    >
      <div className="card-head">
        <div className="card-badges">
          <Badge variant={typeVariant}>{TYPE_LABELS[item.type]}</Badge>
          {isDone && (
            <span
              className="card-status-icon card-status-done"
              role="img"
              aria-label="Выполнено"
            >
              <Check aria-hidden="true" />
            </span>
          )}
          {isSkipped && (
            <span
              className="card-status-icon card-status-skipped"
              role="img"
              aria-label="Пропущено"
            >
              <SkipForward aria-hidden="true" />
            </span>
          )}
        </div>
        <div
          className="card-menu"
          ref={menuRef}
          data-open={menuOpen ? 'true' : 'false'}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="card-menu-trigger"
            onClick={() => setMenuOpen((open) => !open)}
            title="Меню"
            aria-label="Меню действий"
            aria-expanded={menuOpen}
            aria-controls={menuId}
          >
            <Ellipsis />
          </Button>
          <div
            className="card-menu-popover"
            id={menuId}
            role="group"
            aria-label="Действия с пунктом"
          >
            <div className="card-menu-actions">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => runMenuAction(beginEdit)}
                title="Изменить"
                aria-label="Изменить"
              >
                <Pencil />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => runMenuAction(() => onMove(item.id, -1))}
                disabled={index === 0}
                title="Выше"
                aria-label="Выше"
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => runMenuAction(() => onMove(item.id, 1))}
                disabled={index === total - 1}
                title="Ниже"
                aria-label="Ниже"
              >
                <ArrowDown />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-danger hover:bg-skipped-soft hover:text-danger"
                onClick={() => runMenuAction(remove)}
                title="Удалить"
                aria-label="Удалить"
              >
                <Trash2 />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <h2 className="card-title">{item.title}</h2>
      <p className="card-meta">
        {formatDuration(item.durationMin)}
        {item.spentSec > 0 &&
          ` · отработано ${formatSecondsAsDuration(item.spentSec)}`}
      </p>

      {selected && (
        <div className="card-foot">
          <Button type="button" onClick={() => onStart(item)}>
            {startLabel}
          </Button>
        </div>
      )}
    </article>
  )
}
