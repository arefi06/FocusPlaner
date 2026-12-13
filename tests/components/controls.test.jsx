import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AccountMenu from '../../src/components/AccountMenu.jsx'
import MergePlanDialog from '../../src/components/MergePlanDialog.jsx'
import SyncStatus from '../../src/components/SyncStatus.jsx'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('R26. Индикатор, меню аккаунта и диалог слияния', () => {
  it('SyncStatus показывает четыре состояния и повторяет ошибку по клику', () => {
    const { unmount } = render(<SyncStatus state="local" />)
    expect(screen.getByText('Локально')).toBeInTheDocument()
    unmount()

    const saving = render(<SyncStatus state="saving" />)
    expect(screen.getByText('Сохраняем…')).toBeInTheDocument()
    saving.unmount()

    const saved = render(<SyncStatus state="saved" />)
    expect(screen.getByText('Сохранено')).toBeInTheDocument()
    saved.unmount()

    const onRetry = vi.fn()
    render(<SyncStatus state="error" onRetry={onRetry} />)
    expect(screen.getByText('Не сохранено')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Не сохранено')
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite')
    fireEvent.click(screen.getByRole('button', { name: 'Повторить сохранение' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('AccountMenu показывает email и способ входа, закрывается Escape и выходит', () => {
    const onSignOut = vi.fn()
    render(
      <AccountMenu
        user={{ email: 'anna@example.com', name: 'Анна', method: 'google' }}
        onSignOut={onSignOut}
      />,
    )

    const trigger = screen.getByRole('button', { name: /Аккаунт/ })
    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('anna@example.com')).toBeInTheDocument()
    expect(screen.getByText('Google')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(document.activeElement).toBe(trigger)

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('menuitem', { name: /Выйти/ }))
    expect(confirm).toHaveBeenCalled()
    expect(onSignOut).toHaveBeenCalledTimes(1)
  })

  it('MergePlanDialog показывает счётчики, по умолчанию оставляет облако и подтверждает перенос', () => {
    const onChoose = vi.fn()
    const merge = {
      day: '2026-12-13',
      guestDays: {
        '2026-12-13': { items: [{}, {}] },
      },
      remoteDays: {
        '2026-12-13': { items: [{}] },
        '2026-12-12': { items: [{}, {}] },
      },
    }

    render(<MergePlanDialog merge={merge} busy={false} onChoose={onChoose} />)

    expect(
      screen.getByText(/В аккаунте: 2 дн., 3 п. · На устройстве: 1 дн., 2 п./),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Оставить план в аккаунте' }),
    ).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onChoose).toHaveBeenCalledWith('cloud')

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fireEvent.click(
      screen.getByRole('button', { name: 'Перенести план с устройства' }),
    )
    expect(confirm).toHaveBeenCalled()
    expect(onChoose).not.toHaveBeenCalledWith('local')

    confirm.mockReturnValue(true)
    fireEvent.click(
      screen.getByRole('button', { name: 'Перенести план с устройства' }),
    )
    expect(onChoose).toHaveBeenCalledWith('local')
  })

  it('MergePlanDialog блокирует кнопки во время работы и показывает ошибку', () => {
    render(
      <MergePlanDialog
        merge={{ day: '2026-12-13', guestDays: {}, remoteDays: {} }}
        busy
        error="Не удалось"
        onChoose={vi.fn()}
      />,
    )

    expect(
      screen.getByRole('button', { name: 'Оставить план в аккаунте' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Перенести план с устройства' }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Объединить по дням' })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось')
  })
})
