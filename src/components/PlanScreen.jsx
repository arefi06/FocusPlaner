import { LogIn } from 'lucide-react'
import DaySummary from './DaySummary.jsx'
import AddItemForm from './AddItemForm.jsx'
import PlanItemCard from './PlanItemCard.jsx'
import AccountMenu from './AccountMenu.jsx'
import SyncStatus from './SyncStatus.jsx'
import { formatDayTitle } from '../utils/time'

export default function PlanScreen({
  items,
  nextItemId,
  selectedId,
  onSelect,
  onAdd,
  onUpdate,
  onRemove,
  onMove,
  onStart,
  authUser,
  onOpenAuth,
  onSignOut,
  syncState,
  onRetrySync,
}) {
  return (
    <main className="app app-plan screen-enter">
      <header className="app-topbar">
        <span className="app-brand">Focus Planner</span>
        <div className="app-topbar-actions">
          <SyncStatus state={syncState} onRetry={onRetrySync} />
          {authUser ? (
            <AccountMenu user={authUser} onSignOut={onSignOut} />
          ) : (
            <button
              type="button"
              className="auth-entry"
              data-auth-trigger
              title="Войти"
              onClick={onOpenAuth}
            >
              <LogIn aria-hidden="true" />
              <span>Войти</span>
            </button>
          )}
        </div>
      </header>

      <div className="plan-layout">
        <div className="plan-aside">
          <div className="app-heading">
            <h1>План на сегодня</h1>
            <p className="app-date">{formatDayTitle()}</p>
          </div>

          <AddItemForm onAdd={onAdd} />
        </div>

        <div className="plan-main">
          {items.length > 0 && <DaySummary items={items} />}

          {items.length > 0 && (
            <ul className="plan-list">
              {items.map((item, index) => (
                <li key={item.id}>
                  <PlanItemCard
                    item={item}
                    index={index}
                    total={items.length}
                    isNext={item.id === nextItemId}
                    selected={item.id === selectedId}
                    onSelect={onSelect}
                    onStart={onStart}
                    onUpdate={onUpdate}
                    onRemove={onRemove}
                    onMove={onMove}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  )
}
