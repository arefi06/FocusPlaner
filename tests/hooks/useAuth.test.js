import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithOtp: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
  unsubscribe: vi.fn(),
  callback: null,
}))

vi.mock('../../src/lib/supabase.js', () => ({
  isSupabaseConfigured: true,
  authLinkError: null,
  supabase: {
    auth: {
      getSession: auth.getSession,
      onAuthStateChange: auth.onAuthStateChange,
      signInWithOtp: auth.signInWithOtp,
      signInWithOAuth: auth.signInWithOAuth,
      signOut: auth.signOut,
    },
  },
}))

const { useAuth } = await import('../../src/hooks/useAuth.js')

const USER = {
  id: 'user-1',
  email: 'anna@example.com',
  user_metadata: { full_name: 'Анна' },
  app_metadata: { provider: 'google' },
}

beforeEach(() => {
  auth.callback = null
  auth.getSession.mockReset().mockResolvedValue({
    data: { session: { user: USER } },
    error: null,
  })
  auth.onAuthStateChange.mockReset().mockImplementation((callback) => {
    auth.callback = callback
    return { data: { subscription: { unsubscribe: auth.unsubscribe } } }
  })
  auth.signInWithOtp.mockReset().mockResolvedValue({ error: null })
  auth.signInWithOAuth.mockReset().mockResolvedValue({ error: null })
  auth.signOut.mockReset().mockResolvedValue({ error: null })
  auth.unsubscribe.mockReset()
})

describe('R20. useAuth восстанавливает сессию и следит за входом', () => {
  it('getSession → user с email, именем и способом Google; подписка снимается', async () => {
    const { result, unmount } = renderHook(() => useAuth())

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.user).toEqual({
      id: 'user-1',
      email: 'anna@example.com',
      name: 'Анна',
      method: 'google',
    })
    expect(auth.getSession).toHaveBeenCalledTimes(1)

    unmount()
    expect(auth.unsubscribe).toHaveBeenCalledTimes(1)
  })

  it('onAuthStateChange обновляет пользователя при входе и выходе', async () => {
    const { result } = renderHook(() => useAuth())
    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    act(() => {
      auth.callback('SIGNED_OUT', null)
    })
    expect(result.current.user).toBeNull()

    act(() => {
      auth.callback('SIGNED_IN', { user: USER })
    })
    expect(result.current.user.email).toBe('anna@example.com')
  })

  it('ошибка getSession переводится на русский и снимает loading', async () => {
    auth.getSession.mockRejectedValueOnce(new Error('Failed to fetch'))

    const { result } = renderHook(() => useAuth())
    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.user).toBeNull()
    expect(result.current.error).toBe(
      'Нет связи с сервером. Проверьте сеть и попробуйте снова.',
    )
  })
})

describe('R21. sendLink, Google и signOut передают правильные параметры', () => {
  it('sendLink нормализует email и передаёт redirectTo', async () => {
    const { result } = renderHook(() => useAuth())
    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    let sent
    await act(async () => {
      sent = await result.current.sendLink('  A@B.C ')
    })

    expect(sent).toEqual({ ok: true })
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'a@b.c',
      options: {
        shouldCreateUser: true,
        emailRedirectTo: new URL('/', window.location.origin).href,
      },
    })
  })

  it('ошибка отправки письма возвращается русским текстом', async () => {
    auth.signInWithOtp.mockResolvedValueOnce({
      error: { code: 'over_email_send_rate_limit' },
    })
    const { result } = renderHook(() => useAuth())
    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    let sent
    await act(async () => {
      sent = await result.current.sendLink('a@b.c')
    })

    expect(sent.ok).toBe(false)
    expect(sent.error).toBe(
      'Слишком много писем. Попробуйте позже или запросите новую ссылку.',
    )
  })

  it('Google передаёт provider, redirectTo и prompt', async () => {
    const { result } = renderHook(() => useAuth())
    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    let sent
    await act(async () => {
      sent = await result.current.signInWithGoogle()
    })

    expect(sent).toEqual({ ok: true })
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: new URL('/', window.location.origin).href,
        queryParams: { prompt: 'select_account' },
      },
    })
  })

  it('signOut при ошибке пробует локальный выход и очищает user', async () => {
    auth.signOut
      .mockResolvedValueOnce({ error: { message: 'network failed' } })
      .mockResolvedValueOnce({ error: null })
    const { result } = renderHook(() => useAuth())
    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    let resultValue
    await act(async () => {
      resultValue = await result.current.signOut()
    })

    expect(auth.signOut).toHaveBeenCalledTimes(2)
    expect(auth.signOut.mock.calls[1][0]).toEqual({ scope: 'local' })
    expect(resultValue).toEqual({
      ok: false,
      error: 'Нет связи с сервером. Проверьте сеть и попробуйте снова.',
    })
    expect(result.current.user).toBeNull()
  })
})
