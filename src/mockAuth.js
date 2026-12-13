// Демонстрационный вход. Не аутентификация и не защита данных:
// письма не отправляются, Google не проверяется, сессия лежит открыто в localStorage.

export const DEMO_AUTH_KEY = 'focus-planner.demo-auth.v1'
export const DEMO_CODE = '123456'
export const DEMO_CODE_TTL_MS = 10 * 60 * 1000
export const DEMO_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000

export const DEMO_GOOGLE_ACCOUNTS = [
  {
    id: 'anna',
    name: 'Анна Демидова',
    email: 'anna.demo@example.com',
  },
  {
    id: 'ivan',
    name: 'Иван Петров',
    email: 'ivan.demo@example.com',
  },
]

export const DEMO_ERROR_EMAILS = {
  send: 'fail@demo.local',
  limit: 'limit@demo.local',
  expired: 'expired@demo.local',
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const SEND_DELAY_MS = 700
const VERIFY_DELAY_MS = 500

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase()
}

export function isValidEmail(value) {
  const email = normalizeEmail(value)
  return email.length > 0 && email.length <= 254 && EMAIL_PATTERN.test(email)
}

export function createDemoSession({ email, method, name }) {
  const now = Date.now()
  const safeMethod = method === 'google' ? 'google' : 'code'
  return {
    version: 1,
    email: normalizeEmail(email),
    method: safeMethod,
    name: safeMethod === 'google' && typeof name === 'string' ? name : null,
    signedInAt: new Date(now).toISOString(),
    expiresAt: new Date(now + DEMO_SESSION_TTL_MS).toISOString(),
  }
}

function normalizeSession(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== 1) return null

  const email = normalizeEmail(raw.email)
  if (!isValidEmail(email)) return null

  const method = raw.method === 'google' || raw.method === 'code' ? raw.method : null
  if (!method) return null

  const expiresAtMs = Date.parse(raw.expiresAt)
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) return null

  const signedInAtMs = Date.parse(raw.signedInAt)
  const signedInAt = Number.isFinite(signedInAtMs)
    ? new Date(signedInAtMs).toISOString()
    : new Date(expiresAtMs - DEMO_SESSION_TTL_MS).toISOString()

  return {
    version: 1,
    email,
    method,
    name: method === 'google' && typeof raw.name === 'string' ? raw.name : null,
    signedInAt,
    expiresAt: new Date(expiresAtMs).toISOString(),
  }
}

export function loadDemoSession() {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(DEMO_AUTH_KEY)
    if (!raw) return null
    const session = normalizeSession(JSON.parse(raw))
    if (!session) {
      localStorage.removeItem(DEMO_AUTH_KEY)
      return null
    }
    return session
  } catch {
    try {
      localStorage.removeItem(DEMO_AUTH_KEY)
    } catch {
      // Демо-сессия не критична для работы плана.
    }
    return null
  }
}

export function saveDemoSession(session) {
  try {
    if (typeof localStorage === 'undefined') return false
    localStorage.setItem(DEMO_AUTH_KEY, JSON.stringify(session))
    return true
  } catch {
    return false
  }
}

export function clearDemoSession() {
  try {
    if (typeof localStorage === 'undefined') return false
    localStorage.removeItem(DEMO_AUTH_KEY)
    return true
  } catch {
    return false
  }
}

export async function sendDemoCode(email, { resend = false } = {}) {
  const normalized = normalizeEmail(email)

  if (!isValidEmail(normalized)) {
    return { ok: false, reason: 'invalid-email' }
  }

  await wait(SEND_DELAY_MS)

  if (normalized === DEMO_ERROR_EMAILS.send) {
    return { ok: false, reason: 'send-failed' }
  }

  if (normalized === DEMO_ERROR_EMAILS.limit) {
    return { ok: false, reason: 'rate-limited' }
  }

  const forceExpired = normalized === DEMO_ERROR_EMAILS.expired && !resend
  return {
    ok: true,
    expiresAt: Date.now() + (forceExpired ? -1000 : DEMO_CODE_TTL_MS),
  }
}

export async function verifyDemoCode({ code, expiresAt }) {
  await wait(VERIFY_DELAY_MS)

  const expiresAtMs = Number(expiresAt)
  if (!Number.isFinite(expiresAtMs) || Date.now() > expiresAtMs) {
    return { ok: false, reason: 'expired' }
  }

  if (String(code) !== DEMO_CODE) {
    return { ok: false, reason: 'wrong' }
  }

  return { ok: true }
}
