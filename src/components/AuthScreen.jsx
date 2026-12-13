import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, FlaskConical } from 'lucide-react'
import {
  DEMO_CODE,
  DEMO_GOOGLE_ACCOUNTS,
  isValidEmail,
  normalizeEmail,
  sendDemoCode,
  verifyDemoCode,
} from '../mockAuth'
import { Button } from './ui/button'
import { Input } from './ui/input'
import CodeInput from './CodeInput.jsx'

const EMPTY_CODE = ['', '', '', '', '', '']
const RESEND_SECONDS = 60
const GOOGLE_DELAY_MS = 700

const SEND_ERROR = 'Не удалось отправить код. Попробуйте ещё раз.'
const LIMIT_ERROR = 'Слишком много попыток. Попробуйте позже.'

function attemptLabel(count) {
  if (count === 1) return 'попытка'
  if (count >= 2 && count <= 4) return 'попытки'
  return 'попыток'
}

export default function AuthScreen({ onClose, onSignedIn }) {
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState(EMPTY_CODE)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(null)
  const [attemptsLeft, setAttemptsLeft] = useState(3)
  const [locked, setLocked] = useState(false)
  const [resendIn, setResendIn] = useState(0)
  const [codeExpiresAt, setCodeExpiresAt] = useState(null)
  const [codeSentNote, setCodeSentNote] = useState('')
  const [googleAccountId, setGoogleAccountId] = useState(null)
  const [codeResetKey, setCodeResetKey] = useState(0)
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

  const resetCodeState = () => {
    setCode([...EMPTY_CODE])
    setAttemptsLeft(3)
    setLocked(false)
    setResendIn(0)
    setCodeExpiresAt(null)
    setCodeSentNote('')
  }

  const requestCode = async ({ resend = false } = {}) => {
    if (busyRef.current) return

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
    setCodeSentNote('')

    const result = await sendDemoCode(normalized, { resend })
    if (!aliveRef.current) return

    busyRef.current = false

    if (!result.ok) {
      setStatus('idle')
      setError({
        kind: result.reason === 'rate-limited' ? 'limit' : 'send',
        message: result.reason === 'rate-limited' ? LIMIT_ERROR : SEND_ERROR,
      })
      return
    }

    const expiredNow = result.expiresAt <= Date.now()
    setCode([...EMPTY_CODE])
    setAttemptsLeft(3)
    setLocked(false)
    setCodeExpiresAt(result.expiresAt)
    setResendIn(expiredNow ? 0 : RESEND_SECONDS)
    setStatus('idle')
    setStep('code')
    setCodeResetKey((value) => value + 1)
    setCodeSentNote(resend && !expiredNow ? 'Код отправлен ещё раз (демо).' : '')
    setError(
      expiredNow
        ? { kind: 'expired', message: 'Срок действия кода истёк. Запросите новый.' }
        : null,
    )
  }

  const submitEmail = (event) => {
    event.preventDefault()
    requestCode()
  }

  const submitCode = async (event) => {
    event.preventDefault()
    const codeValue = code.join('')
    if (busyRef.current || locked || codeValue.length !== 6) return

    busyRef.current = true
    setStatus('verifying')
    setError(null)

    const result = await verifyDemoCode({
      code: codeValue,
      expiresAt: codeExpiresAt,
    })
    if (!aliveRef.current) return

    busyRef.current = false

    if (!result.ok) {
      setStatus('idle')
      if (result.reason === 'expired') {
        setResendIn(0)
        setError({
          kind: 'expired',
          message: 'Срок действия кода истёк. Запросите новый.',
        })
        return
      }

      const left = Math.max(0, attemptsLeft - 1)
      setAttemptsLeft(left)
      if (left === 0) {
        setLocked(true)
        setResendIn(0)
        setError({
          kind: 'locked',
          message: 'Слишком много неверных попыток. Запросите новый код.',
        })
      } else {
        setError({
          kind: 'wrong',
          message: `Код не подошёл. Осталось ${left} ${attemptLabel(left)}.`,
        })
      }
      return
    }

    setStatus('idle')
    onSignedIn({ email: normalizeEmail(email), method: 'code', name: null })
  }

  const backToEmail = () => {
    setStep('email')
    resetCodeState()
    setError(null)
    setStatus('idle')
  }

  const openGoogle = () => {
    setStep('google')
    setError(null)
    setStatus('idle')
    setGoogleAccountId(null)
  }

  const cancelGoogle = () => {
    setStep('email')
    setError(null)
    setStatus('idle')
    setGoogleAccountId(null)
  }

  const chooseGoogleAccount = async (account) => {
    if (busyRef.current) return
    busyRef.current = true
    setGoogleAccountId(account.id)
    setStatus('google')
    setError(null)

    await new Promise((resolve) => window.setTimeout(resolve, GOOGLE_DELAY_MS))
    if (!aliveRef.current) return

    busyRef.current = false
    setStatus('idle')
    onSignedIn({ email: account.email, method: 'google', name: account.name })
  }

  const handleBack = () => {
    if (step === 'email') requestClose()
    else if (step === 'code') backToEmail()
    else cancelGoogle()
  }

  const backLabel =
    step === 'email' ? 'К плану' : step === 'code' ? 'Изменить почту' : 'Назад'

  const codeValue = code.join('')
  const codeComplete = codeValue.length === 6
  const codeError =
    error && ['wrong', 'expired', 'locked'].includes(error.kind) ? error : null
  const bannerError =
    error && (error.kind === 'send' || error.kind === 'limit') ? error : null
  const emailError = error?.kind === 'email' ? error : null
  const resendDisabled = status === 'sending' || (resendIn > 0 && !locked)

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
          <div className="auth-demo" role="note">
            <FlaskConical aria-hidden="true" />
            <p>
              <strong>Демо-режим.</strong> Письма не отправляются, Google не
              проверяется, данные не защищены.
            </p>
          </div>

          {step === 'email' && (
            <>
              <h1 className="auth-title" id="auth-title">
                Войти в Focus Planner
              </h1>
              <p className="auth-subtitle">
                План останется на этом устройстве.
              </p>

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
                        error?.kind === 'limit'
                      ) {
                        setError(null)
                      }
                    }}
                    placeholder="anna.demo@example.com"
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

                <Button type="submit" className="auth-primary">
                  {status === 'sending' ? 'Отправляем…' : 'Продолжить'}
                </Button>
              </form>

              <div className="auth-divider" aria-hidden="true">
                или
              </div>

              <Button
                type="button"
                variant="outline"
                className="auth-secondary"
                onClick={openGoogle}
                disabled={status === 'sending'}
              >
                Войти с Google
              </Button>

              <p className="auth-footnote">
                Используйте вымышленные данные. Это демонстрационный вход.
              </p>
            </>
          )}

          {step === 'code' && (
            <>
              <h1 className="auth-title" id="auth-title">
                Введите код
              </h1>
              <p className="auth-subtitle auth-email-line">
                Демо-код для <strong>{email}</strong>
              </p>

              <form className="auth-form" onSubmit={submitCode} noValidate>
                <div className="code-wrap">
                  <CodeInput
                    key={codeResetKey}
                    value={code}
                    onChange={(next) => {
                      setCode(next)
                      if (error?.kind === 'wrong' || error?.kind === 'code') {
                        setError(null)
                      }
                    }}
                    disabled={status !== 'idle' || locked}
                    invalid={Boolean(codeError)}
                    autoFocus
                    describedBy={codeError ? 'auth-code-error' : undefined}
                  />
                  <div className="auth-demo-code">
                    <span>Демо-код</span>
                    <strong>{DEMO_CODE}</strong>
                  </div>
                  {codeError && (
                    <p className="auth-error" id="auth-code-error" role="alert">
                      {codeError.message}
                    </p>
                  )}
                  {codeSentNote && (
                    <p className="auth-code-note" role="status">
                      {codeSentNote}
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
                    !codeComplete || status !== 'idle' || locked
                  }
                >
                  {status === 'verifying' ? 'Проверяем…' : 'Подтвердить'}
                </Button>

                <Button
                  type="button"
                  variant="link"
                  size="link"
                  className="auth-resend"
                  onClick={() => requestCode({ resend: true })}
                  disabled={resendDisabled}
                >
                  {status === 'sending'
                    ? 'Отправляем…'
                    : resendIn > 0
                      ? `Отправить ещё раз через ${Math.floor(resendIn / 60)}:${String(
                          resendIn % 60,
                        ).padStart(2, '0')}`
                      : 'Отправить ещё раз'}
                </Button>

                <p className="auth-footnote">
                  Код действует 10 минут. Письмо не отправляется.
                </p>
              </form>
            </>
          )}

          {step === 'google' && (
            <>
              <h1 className="auth-title" id="auth-title">
                Демо-Google
              </h1>
              <p className="auth-subtitle">
                Аккаунт не проверяется. Выберите вымышленный аккаунт.
              </p>

              <div className="auth-google-list" role="group" aria-label="Демо-аккаунты Google">
                {DEMO_GOOGLE_ACCOUNTS.map((account, index) => (
                  <button
                    key={account.id}
                    type="button"
                    className="auth-google-account"
                    onClick={() => chooseGoogleAccount(account)}
                    disabled={status === 'google'}
                    autoFocus={index === 0}
                  >
                    <span className="auth-google-name">
                      {status === 'google' && googleAccountId === account.id
                        ? 'Входим…'
                        : account.name}
                    </span>
                    <span className="auth-google-email">{account.email}</span>
                  </button>
                ))}
              </div>

              <Button
                type="button"
                variant="ghost"
                className="auth-google-cancel"
                onClick={cancelGoogle}
                disabled={status === 'google'}
              >
                Отмена
              </Button>

              <p className="auth-footnote">
                Настоящий Google не открывается, сеть не используется.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
