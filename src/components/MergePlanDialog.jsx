import { useEffect, useRef } from 'react'
import { Button } from './ui/button'
import { countDays, countItems } from '../data/planRepository'

export default function MergePlanDialog({ merge, busy, error, onChoose }) {
  const primaryRef = useRef(null)

  useEffect(() => {
    const previous = document.activeElement
    primaryRef.current?.focus()
    return () => {
      const trigger = document.querySelector('[data-auth-trigger]')
      const target = trigger ?? previous
      if (target instanceof HTMLElement) target.focus()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onChoose('cloud')
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [busy, onChoose])

  if (!merge) return null

  const guestDays = countDays(merge.guestDays)
  const guestItems = countItems(merge.guestDays)
  const remoteDays = countDays(merge.remoteDays)
  const remoteItems = countItems(merge.remoteDays)

  const chooseLocal = () => {
    const confirmed = window.confirm(
      'Перенести план с этого устройства? Дни в аккаунте за те же даты будут заменены. Перед заменой будет создана резервная копия в браузере.',
    )
    if (confirmed) onChoose('local')
  }

  return (
    <div className="merge-screen">
      <section
        className="merge-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="merge-title"
      >
        <h1 className="auth-title" id="merge-title">
          План уже есть в аккаунте
        </h1>
        <p className="auth-subtitle">
          На этом устройстве тоже есть план. Что сделать?
        </p>

        <p className="merge-counts">
          В аккаунте: {remoteDays} дн., {remoteItems} п. · На устройстве: {guestDays} дн.,{' '}
          {guestItems} п.
        </p>

        <div className="merge-actions">
          <Button
            ref={primaryRef}
            type="button"
            className="merge-primary"
            onClick={() => onChoose('cloud')}
            disabled={busy}
          >
            Оставить план в аккаунте
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={chooseLocal}
            disabled={busy}
          >
            Перенести план с устройства
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => onChoose('merge')}
            disabled={busy}
          >
            Объединить по дням
          </Button>
        </div>

        <p className="merge-note">
          Перед переносом будет создана резервная копия в браузере. «Объединить» оставляет
          для каждого дня более позднюю версию.
        </p>

        {error && (
          <div className="auth-banner" role="alert">
            {error}
          </div>
        )}
      </section>
    </div>
  )
}
