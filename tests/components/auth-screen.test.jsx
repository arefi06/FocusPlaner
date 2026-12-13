import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AuthScreen from '../../src/components/AuthScreen.jsx'

function makeAuth(overrides = {}) {
  return {
    configured: true,
    sendLink: vi.fn().mockResolvedValue({ ok: true }),
    signInWithGoogle: vi.fn().mockResolvedValue({ ok: true }),
    ...overrides,
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('R22. Экран входа: почта, отправка и повтор', () => {
  it('пустой и неверный email не отправляются', () => {
    const auth = makeAuth()
    render(<AuthScreen auth={auth} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }))
    expect(screen.getByText('Введите почту.')).toBeInTheDocument()
    expect(auth.sendLink).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Почта'), {
      target: { value: 'bad' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }))
    expect(screen.getByText('Проверьте адрес почты.')).toBeInTheDocument()
    expect(auth.sendLink).not.toHaveBeenCalled()
  })

  it('валидный email нормализуется, показывает шаг «Проверьте почту» и resend через 60 с', async () => {
    vi.useFakeTimers()
    const auth = makeAuth()
    render(<AuthScreen auth={auth} onClose={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Почта'), {
      target: { value: ' A@B.CO ' },
    })

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }))
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(auth.sendLink).toHaveBeenCalledWith('a@b.co')
    expect(screen.getByText('Проверьте почту')).toBeInTheDocument()
    expect(screen.getByText('a@b.co')).toBeInTheDocument()

    const resend = screen.getByRole('button', { name: /Отправить ещё раз/ })
    expect(resend).toBeDisabled()
    expect(resend).toHaveTextContent('Отправить ещё раз через 1:00')

    for (let second = 0; second < 60; second += 1) {
      act(() => {
        vi.advanceTimersByTime(1_000)
      })
    }

    expect(resend).toBeEnabled()
    expect(resend).toHaveTextContent('Отправить ещё раз')

    await act(async () => {
      fireEvent.click(resend)
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(auth.sendLink).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Ссылка отправлена ещё раз.')).toBeInTheDocument()
  })

  it('ошибка отправки показывается баннером', async () => {
    const auth = makeAuth({
      sendLink: vi.fn().mockResolvedValue({ ok: false, error: 'Нет связи' }),
    })
    render(<AuthScreen auth={auth} onClose={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Почта'), {
      target: { value: 'a@b.co' },
    })

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }))
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.getByRole('alert')).toHaveTextContent('Нет связи')
    expect(screen.getByRole('button', { name: 'Продолжить' })).toBeEnabled()
  })

  it('Google показывает ошибку OAuth и блокируется без конфигурации', async () => {
    const auth = makeAuth({
      signInWithGoogle: vi
        .fn()
        .mockResolvedValue({ ok: false, error: 'Вход отменён. Попробуйте ещё раз.' }),
    })
    const { unmount } = render(<AuthScreen auth={auth} onClose={vi.fn()} />)

    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: 'Продолжить с Google' }),
      )
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Вход отменён. Попробуйте ещё раз.',
    )
    unmount()

    const disabledAuth = makeAuth({ configured: false })
    render(<AuthScreen auth={disabledAuth} onClose={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Supabase не настроен')
    expect(
      screen.getByRole('button', { name: 'Продолжить с Google' }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Продолжить' })).toBeDisabled()
  })
})
