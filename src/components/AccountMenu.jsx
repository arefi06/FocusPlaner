import { useEffect, useRef, useState } from 'react'
import { LogOut, UserRound } from 'lucide-react'
import { Badge } from './ui/badge'
import { Button } from './ui/button'

export default function AccountMenu({ user, onSignOut }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined

    const closeOnOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }

    document.addEventListener('pointerdown', closeOnOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  const signOut = () => {
    const confirmed = window.confirm(
      'Выйти из аккаунта? План останется в облаке, копия на этом устройстве будет удалена.',
    )
    if (!confirmed) return
    setOpen(false)
    onSignOut()
  }

  return (
    <div className="account-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="auth-entry account-trigger"
        data-auth-trigger
        aria-haspopup="menu"
        aria-expanded={open}
        title="Аккаунт"
        onClick={() => setOpen((value) => !value)}
      >
        <UserRound aria-hidden="true" />
        <span>Аккаунт</span>
      </button>

      <div
        className="account-popover"
        data-state={open ? 'open' : 'closed'}
        role="menu"
        aria-label="Аккаунт"
      >
        <div className="account-head">
          <Badge variant="secondary">Аккаунт</Badge>
          {user.name && <p className="account-name">{user.name}</p>}
          <p className="account-email">{user.email}</p>
          <p className="account-method">
            {user.method === 'google' ? 'Google' : 'Вход по ссылке'}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          className="account-logout"
          role="menuitem"
          onClick={signOut}
        >
          <LogOut aria-hidden="true" />
          Выйти
        </Button>
      </div>
    </div>
  )
}
