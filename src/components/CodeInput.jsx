import { useRef } from 'react'

const LENGTH = 6
const EMPTY = Array.from({ length: LENGTH }, () => '')

export default function CodeInput({
  value = EMPTY,
  onChange,
  disabled = false,
  invalid = false,
  autoFocus = false,
  describedBy,
}) {
  const refs = useRef([])
  const digits = Array.from({ length: LENGTH }, (_, index) => value[index] ?? '')

  const focusCell = (index) => {
    const target = refs.current[Math.max(0, Math.min(LENGTH - 1, index))]
    target?.focus()
    target?.select()
  }

  const applyDigits = (startIndex, text) => {
    const next = [...digits]
    let cursor = startIndex
    for (const char of text) {
      if (cursor >= LENGTH) break
      next[cursor] = char
      cursor += 1
    }
    onChange(next)
    focusCell(cursor)
  }

  const handleChange = (index, event) => {
    const raw = event.target.value.replace(/\D/g, '')
    if (!raw) {
      const next = [...digits]
      next[index] = ''
      onChange(next)
      return
    }
    applyDigits(index, raw.slice(0, LENGTH - index))
  }

  const handleKeyDown = (index, event) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault()
      const next = [...digits]
      next[index - 1] = ''
      onChange(next)
      focusCell(index - 1)
      return
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      focusCell(index - 1)
      return
    }
    if (event.key === 'ArrowRight' && index < LENGTH - 1) {
      event.preventDefault()
      focusCell(index + 1)
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      focusCell(0)
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      focusCell(LENGTH - 1)
    }
  }

  const handlePaste = (index, event) => {
    const text = event.clipboardData.getData('text').replace(/\D/g, '')
    if (!text) return
    event.preventDefault()
    applyDigits(index, text.slice(0, LENGTH - index))
  }

  return (
    <div
      className="code-grid"
      role="group"
      aria-label="Код из шести цифр"
      aria-describedby={describedBy}
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(node) => {
            refs.current[index] = node
          }}
          className="code-cell"
          type="text"
          value={digit}
          onChange={(event) => handleChange(index, event)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          onFocus={(event) => event.target.select()}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={`Цифра ${index + 1} из ${LENGTH}`}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          autoFocus={autoFocus && index === 0}
        />
      ))}
    </div>
  )
}
