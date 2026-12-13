import { useState } from 'react'
import { ITEM_TYPES, MAX_TITLE_LENGTH, defaultDuration, presetsFor } from '../constants'
import DurationPicker from './DurationPicker.jsx'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group'

export default function AddItemForm({ onAdd }) {
  const [type, setType] = useState(ITEM_TYPES.TASK)
  const [title, setTitle] = useState('')
  const [duration, setDuration] = useState(defaultDuration(ITEM_TYPES.TASK))

  const switchType = (nextType) => {
    if (nextType === type) return
    setType(nextType)
    setDuration((current) => {
      const wasDefault = current === defaultDuration(type)
      const wasPreset = presetsFor(type).includes(current)
      return wasDefault || wasPreset ? defaultDuration(nextType) : current
    })
  }

  const submit = (event) => {
    event.preventDefault()
    const trimmed = title.trim()
    if (!trimmed) return
    onAdd({ type, title: trimmed, durationMin: duration })
    setTitle('')
    setDuration(defaultDuration(type))
  }

  return (
    <form className="add-form" onSubmit={submit}>
      <h2 className="add-form-title">Добавить пункт</h2>

      <ToggleGroup
        type="single"
        value={type}
        onValueChange={(nextType) => {
          if (nextType) switchType(nextType)
        }}
        className="type-switch"
        aria-label="Тип пункта"
      >
        <ToggleGroupItem value={ITEM_TYPES.TASK}>Сессия</ToggleGroupItem>
        <ToggleGroupItem value={ITEM_TYPES.BREAK}>Перерыв</ToggleGroupItem>
      </ToggleGroup>

      <Input
        id="add-item-title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={type === ITEM_TYPES.BREAK ? 'Например: перерыв на чай' : 'Например: глава 3'}
        aria-label="Название пункта"
        autoComplete="off"
        maxLength={MAX_TITLE_LENGTH}
      />

      <DurationPicker type={type} value={duration} onChange={setDuration} />

      <Button type="submit" disabled={!title.trim()}>
        Добавить
      </Button>
    </form>
  )
}
