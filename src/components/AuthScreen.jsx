import { useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import GoogleIcon from './GoogleIcon'

const RESEND_SECONDS = 60
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase()
}

function isValidEmail(value) {
  const email = normalizeEmail(value)
  return email.length > 0 && email.length <= 254 && EMAIL_PATTERN.test(email)
}

export default function AuthScreen({ auth, initialError = null, onClose }) {
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState('idle')
  const [googleBusy, setGoogleBusy] = useState(false)
  const [error, setError] = useState(
    initialError ? { kind: 'link', message: initialError } : null,
  )
  const [resendIn, setResendIn] = useState(0)
  const [sentNote, setSentNote] = useState('')
  const [closing, setClosing] = useState(false)

  const aliveRef = useRef(true)
  const busyRef = useRef(false)
  const openerRef = useRef(null)
  const closingRef = useRef(false)
  const closeTimerRef = useRef(null)

  const requestClose = () => {
    if (closingRef.current) return
    closingRef.current = true

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClose()
      return
    }

    setClosing(true)
    closeTimerRef.current = window.setTimeout(() => {
      if (aliveRef.current) onClose()
    }, 160)
  }

  useEffect(() => {
    aliveRef.current = true
    openerRef.current = document.activeElement
    return () => {
      aliveRef.current = false
      window.clearTimeout(closeTimerRef.current)
      const trigger = document.querySelector('[data-auth-trigger]')
      const target = trigger ?? openerRef.current
      if (target instanceof HTMLElement) target.focus()
    }
  }, [])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') requestClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  })

  useEffect(() => {
    if (resendIn <= 0) return undefined
    const timerId = window.setTimeout(
      () => setResendIn((seconds) => Math.max(0, seconds - 1)),
      1000,
    )
    return () => window.clearTimeout(timerId)
  }, [resendIn])

  const requestLink = async ({ resend = false } = {}) => {
    if (busyRef.current || googleBusy) return

    const normalized = normalizeEmail(email)
    if (!resend) {
      if (!normalized) {
        setError({ kind: 'email', message: 'Введите почту.' })
        return
      }
      if (!isValidEmail(normalized)) {
        setError({ kind: 'email', message: 'Проверьте адрес почты.' })
        return
      }
    }

    busyRef.current = true
    setEmail(normalized)
    setStatus('sending')
    setError(null)
    setSentNote('')

    const result = await auth.sendLink(normalized)
    if (!aliveRef.current) return

    busyRef.current = false

    if (!result.ok) {
      setStatus('idle')
      setError({ kind: 'send', message: result.error })
      return
    }

    setStatus('idle')
    setStep('sent')
    setResendIn(RESEND_SECONDS)
    setSentNote(resend ? 'Ссылка отправлена ещё раз.' : '')
  }

  const signInWithGoogle = async () => {
    if (googleBusy || busyRef.current || !auth.configured) return

    setGoogleBusy(true)
    setError(null)
    setSentNote('')

    const result = await auth.signInWithGoogle()
    if (!aliveRef.current) return

    setGoogleBusy(false)
    if (!result.ok) setError({ kind: 'oauth', message: result.error })
  }

  const submitEmail = (event) => {
    event.preventDefault()
    requestLink()
  }

  const backToEmail = () => {
    setStep('email')
    setError(null)
    setSentNote('')
    setResendIn(0)
    setStatus('idle')
  }

  const handleBack = () => {
    if (step === 'email') requestClose()
    else backToEmail()
  }

  const backLabel = step === 'email' ? 'К плану' : 'Изменить почту'
  const bannerError =
    error && ['send', 'link'].includes(error.kind) ? error : null
  const emailError = error?.kind === 'email' ? error : null
  const oauthError = error?.kind === 'oauth' ? error : null
  const resendDisabled = status === 'sending' || resendIn > 0

  return (
    <div className={`auth-screen${closing ? ' is-closing' : ''}`}>
      <div className="auth-shell">
        <Button
          type="button"
          variant="link"
          size="link"
          className="session-back"
          onClick={handleBack}
        >
          <ArrowLeft />
          {backLabel}
        </Button>

        <section
          className="auth-card"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-title"
        >
          {!auth.configured && (
            <div className="auth-banner" role="alert">
              Supabase не настроен: добавьте `VITE_SUPABASE_URL` и
              `VITE_SUPABASE_PUBLISHABLE_KEY` в `.env.local` и перезапустите Vite.
            </div>
          )}

          {step === 'email' && (
            <>
              <h1 className="auth-title" id="auth-title">
                Войти в Focus Planner
              </h1>
              <p className="auth-subtitle">
                План будет синхронизироваться между устройствами.
              </p>

              <div className="auth-sso">
                <Button
                  type="button"
                  variant="outline"
                  className="auth-google"
                  onClick={signInWithGoogle}
                  disabled={
                    googleBusy || status === 'sending' || !auth.configured
                  }
                  aria-busy={googleBusy || undefined}
                >
                  <GoogleIcon />
                  {googleBusy ? 'Переходим в Google…' : 'Продолжить с Google'}
                </Button>
              </div>

              {oauthError && (
                <div className="auth-banner auth-sso-error" role="alert">
                  {oauthError.message}
                </div>
              )}

              <div className="auth-divider" aria-hidden="true">
                или
              </div>

              <form className="auth-form" onSubmit={submitEmail} noValidate>
                <div className="auth-field">
                  <label className="auth-label" htmlFor="auth-email">
                    Почта
                  </label>
                  <Input
                    id="auth-email"
                    className="auth-input"
                    type="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value)
                      if (
                        error?.kind === 'email' ||
                        error?.kind === 'send' ||
                        error?.kind === 'link'
                      ) {
                        setError(null)
                      }
                    }}
                    placeholder="you@example.com"
                    autoComplete="email"
                    inputMode="email"
                    spellCheck={false}
                    maxLength={254}
                    aria-invalid={emailError ? true : undefined}
                    aria-describedby={emailError ? 'auth-email-error' : undefined}
                    autoFocus
                  />
                  {emailError && (
                    <p className="auth-error" id="auth-email-error" role="alert">
                      {emailError.message}
                    </p>
                  )}
                </div>

                {bannerError && (
                  <div className="auth-banner" role="alert">
                    {bannerError.message}
                  </div>
                )}

                <Button
                  type="submit"
                  className="auth-primary"
                  disabled={
                    status === 'sending' || googleBusy || !auth.configured
                  }
                >
                  {status === 'sending' ? 'Отправляем…' : 'Продолжить'}
                </Button>
              </form>

              <p className="auth-footnote">
                Пришлём ссылку для входа. Пароль не нужен.
              </p>
            </>
          )}

          {step === 'sent' && (
            <>
              <h1 className="auth-title" id="auth-title">
                Проверьте почту
              </h1>
              <p className="auth-subtitle auth-email-line">
                Ссылка для входа отправлена на <strong>{email}</strong>
              </p>

              <div className="auth-sent">
                <p className="auth-sent-text">
                  Откройте письмо и перейдите по ссылке — вход произойдёт
                  автоматически.
                </p>

                {bannerError && (
                  <div className="auth-banner" role="alert">
                    {bannerError.message}
                  </div>
                )}

                {sentNote && (
                  <p className="auth-note" role="status">
                    {sentNote}
                  </p>
                )}

                <Button
                  type="button"
                  variant="link"
                  size="link"
                  className="auth-resend"
                  onClick={() => requestLink({ resend: true })}
                  disabled={resendDisabled}
                  autoFocus
                >
                  {status === 'sending'
                    ? 'Отправляем…'
                    : resendIn > 0
                      ? `Отправить ещё раз через ${Math.floor(resendIn / 60)}:${String(
                          resendIn % 60,
                        ).padStart(2, '0')}`
                      : 'Отправить ещё раз'}
                </Button>
              </div>

              <p className="auth-footnote">
                Ссылка одноразовая. Если письма нет, проверьте «Спам».
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
