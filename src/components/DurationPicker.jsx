import { useEffect, useId, useState } from 'react'
import { MAX_DURATION, MIN_DURATION, presetsFor } from '../constants'
import { clampDuration } from '../storage'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Label } from './ui/label'

export default function DurationPicker({ type, value, onChange }) {
  const presets = presetsFor(type)
  const [text, setText] = useState(String(value))
  const hintId = useId()
  const inputId = useId()

  useEffect(() => {
    setText(String(value))
  }, [value])

  const handleText = (event) => {
    const raw = event.target.value
    if (raw.trim() === '') {
      setText('')
      return
    }
    const parsed = Number(raw)
    if (!Number.isFinite(parsed)) {
      setText(raw)
      return
    }
    const clamped = clampDuration(parsed)
    setText(String(clamped))
    if (clamped !== value) onChange(clamped)
  }

  const commitText = () => {
    if (text.trim() === '') {
      setText(String(value))
      return
    }
    const parsed = Number(text)
    if (!Number.isFinite(parsed)) {
      setText(String(value))
      return
    }
    const clamped = clampDuration(parsed)
    setText(String(clamped))
    if (clamped !== value) onChange(clamped)
  }

  return (
    <div className="duration-picker">
      <div className="chips">
        {presets.map((preset) => (
          <Button
            key={preset}
            type="button"
            variant={preset === value ? 'chip-selected' : 'chip'}
            size="chip"
            aria-pressed={preset === value}
            onClick={() => onChange(preset)}
          >
            {preset} мин
          </Button>
        ))}
      </div>
      <div className="custom-duration">
        <Label htmlFor={inputId}>Своё:</Label>
        <Input
          id={inputId}
          type="number"
          min={MIN_DURATION}
          max={MAX_DURATION}
          value={text}
          onChange={handleText}
          onBlur={commitText}
          inputMode="numeric"
          aria-describedby={hintId}
        />
        <span>мин</span>
      </div>
      <span className="duration-hint" id={hintId}>
        1–180 мин
      </span>
    </div>
  )
}
