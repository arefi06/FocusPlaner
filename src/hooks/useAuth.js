import { useCallback, useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { authErrorMessage } from '../auth/errors'

const normalizeEmail = (value) => String(value ?? '').trim().toLowerCase()

function mapUser(user) {
  if (!user) return null
  const metadata = user.user_metadata ?? {}
  return {
    id: user.id,
    email: user.email ?? '',
    name: metadata.full_name ?? metadata.name ?? null,
    method: user.app_metadata?.provider ?? 'email',
  }
}

export function useAuth() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return undefined
    }

    let alive = true

    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!alive) return
        if (sessionError) setError(authErrorMessage(sessionError))
        setUser(mapUser(data?.session?.user))
        setLoading(false)
      })
      .catch((sessionError) => {
        if (!alive) return
        setError(authErrorMessage(sessionError))
        setLoading(false)
      })

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!alive) return
        setUser(mapUser(session?.user))
        setLoading(false)
      },
    )

    return () => {
      alive = false
      subscription?.subscription?.unsubscribe()
    }
  }, [])

  const sendLink = useCallback(async (email) => {
    if (!supabase) {
      return { ok: false, error: 'Supabase не настроен: добавьте ключи в .env.local.' }
    }

    const normalized = normalizeEmail(email)
    const redirectTo =
      typeof window !== 'undefined' ? window.location.origin : undefined

    try {
      const { error: sendError } = await supabase.auth.signInWithOtp({
        email: normalized,
        options: {
          shouldCreateUser: true,
          ...(redirectTo ? { emailRedirectTo: redirectTo } : {}),
        },
      })

      if (sendError) return { ok: false, error: authErrorMessage(sendError), raw: sendError }
      return { ok: true }
    } catch (sendError) {
      return { ok: false, error: authErrorMessage(sendError), raw: sendError }
    }
  }, [])

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      return { ok: false, error: 'Supabase не настроен: добавьте ключи в .env.local.' }
    }

    const redirectTo =
      typeof window !== 'undefined' ? window.location.origin : undefined

    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          ...(redirectTo ? { redirectTo } : {}),
          queryParams: { prompt: 'select_account' },
        },
      })

      if (oauthError) {
        return { ok: false, error: authErrorMessage(oauthError), raw: oauthError }
      }
      return { ok: true }
    } catch (oauthError) {
      return { ok: false, error: authErrorMessage(oauthError), raw: oauthError }
    }
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return { ok: true }

    try {
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) {
        await supabase.auth.signOut({ scope: 'local' })
      }
      setUser(null)
      return signOutError
        ? { ok: false, error: authErrorMessage(signOutError) }
        : { ok: true }
    } catch (signOutError) {
      await supabase.auth.signOut({ scope: 'local' })
      setUser(null)
      return { ok: false, error: authErrorMessage(signOutError) }
    }
  }, [])

  return {
    user,
    loading,
    error,
    configured: isSupabaseConfigured,
    sendLink,
    signInWithGoogle,
    signOut,
  }
}
