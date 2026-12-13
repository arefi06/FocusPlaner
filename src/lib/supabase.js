import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

function readAuthLinkError() {
  if (typeof window === 'undefined') return null

  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const search = new URLSearchParams(window.location.search)
  const error = hash.get('error') ?? search.get('error')
  const code = hash.get('error_code') ?? search.get('error_code')

  if (!error && !code) return null

  const description =
    hash.get('error_description') ?? search.get('error_description')

  window.history.replaceState(null, '', window.location.pathname)
  return { error, code, description }
}

// Ошибку возврата по ссылке читаем до создания клиента, чтобы Supabase
// не пытался повторно разобрать уже недействительный токен.
export const authLinkError = readAuthLinkError()

export const isSupabaseConfigured = Boolean(url && publishableKey)

export const supabase = isSupabaseConfigured
  ? createClient(url, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'implicit',
        storageKey: 'focus-planner.auth.v2',
      },
    })
  : null
