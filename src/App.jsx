import { useEffect, useState } from 'react'
import PlanScreen from './components/PlanScreen.jsx'
import SessionScreen from './components/SessionScreen.jsx'
import AuthScreen from './components/AuthScreen.jsx'
import { STATUS } from './constants'
import { useDayPlan } from './hooks/useDayPlan.js'
import { useMockAuth } from './hooks/useMockAuth.js'

const NOTICE_MS = 4000

export default function App() {
  const [session, setSession] = useState(null)
  const [selectedCardId, setSelectedCardId] = useState(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [notice, setNotice] = useState(null)
  const demoAuth = useMockAuth()
  const plan = useDayPlan({ holdDateSwitch: session !== null })

  const sessionIndex = session
    ? plan.items.findIndex((item) => item.id === session.id)
    : -1
  const sessionItem = sessionIndex >= 0 ? plan.items[sessionIndex] : null
  const nextItem =
    sessionIndex >= 0
      ? plan.items
          .slice(sessionIndex + 1)
          .find(
            (item) =>
              item.status !== STATUS.DONE && item.status !== STATUS.SKIPPED,
          ) ?? null
      : null
  const nextPlanItem =
    plan.items.find(
      (item) => item.status !== STATUS.DONE && item.status !== STATUS.SKIPPED,
    ) ?? null

  const selectedId = plan.items.some((item) => item.id === selectedCardId)
    ? selectedCardId
    : plan.items[0]?.id ?? null

  useEffect(() => {
    if (session && !sessionItem) setSession(null)
  }, [session, sessionItem])

  useEffect(() => {
    if (session) setAuthOpen(false)
  }, [session])

  useEffect(() => {
    if (!notice) return undefined
    const timerId = window.setTimeout(() => setNotice(null), NOTICE_MS)
    return () => window.clearTimeout(timerId)
  }, [notice])

  const closeSession = () => {
    if (session) setSelectedCardId(session.id)
    setSession(null)
  }

  const openNextAfter = (itemId) => {
    const startIndex = plan.items.findIndex((item) => item.id === itemId)
    if (startIndex < 0) {
      closeSession()
      return
    }
    for (let index = startIndex + 1; index < plan.items.length; index += 1) {
      const candidate = plan.items[index]
      if (
        candidate.status === STATUS.DONE ||
        candidate.status === STATUS.SKIPPED
      ) {
        continue
      }
      const totalSec = candidate.durationMin * 60
      const baseSpentSec = Math.min(totalSec, Math.max(0, candidate.spentSec))
      if (baseSpentSec >= totalSec) {
        plan.finishItem(candidate.id, totalSec, STATUS.DONE)
        continue
      }
      setSelectedCardId(candidate.id)
      setSession({ id: candidate.id, baseSpentSec, resetSpent: false })
      return
    }
    closeSession()
  }

  const startSession = (item) => {
    const totalSec = item.durationMin * 60
    const isRepeat = item.status === STATUS.DONE || item.status === STATUS.SKIPPED

    if (isRepeat) {
      const confirmed = window.confirm(
        `Повторить «${item.title}»? Отработанное время будет сброшено.`,
      )
      if (!confirmed) return
    }

    const baseSpentSec = isRepeat
      ? 0
      : Math.min(totalSec, Math.max(0, item.spentSec))

    setSelectedCardId(item.id)

    if (!isRepeat && baseSpentSec >= totalSec) {
      plan.finishItem(item.id, totalSec, STATUS.DONE)
      return
    }

    setSession({ id: item.id, baseSpentSec, resetSpent: isRepeat })
  }

  const handleSignedIn = (profile) => {
    const { persisted } = demoAuth.signIn(profile)
    setAuthOpen(false)
    setNotice({
      id: Date.now(),
      text: persisted
        ? 'Вы вошли в демо-аккаунт.'
        : 'Вы вошли, но демо-сессия не сохранится после обновления.',
    })
  }

  const handleSignOut = () => {
    demoAuth.signOut()
    setNotice({
      id: Date.now(),
      text: 'Вы вышли. План остался на устройстве.',
    })
  }

  const toast = notice ? (
    <div className="app-toast" role="status" aria-live="polite">
      {notice.text}
    </div>
  ) : null

  if (!sessionItem) {
    return (
      <>
        <div inert={authOpen ? true : undefined}>
          <PlanScreen
            items={plan.items}
            nextItemId={nextPlanItem?.id ?? null}
            selectedId={selectedId}
            onSelect={setSelectedCardId}
            onAdd={plan.addItem}
            onUpdate={plan.updateItem}
            onRemove={plan.removeItem}
            onMove={plan.moveItem}
            onStart={startSession}
            authUser={demoAuth.user}
            onOpenAuth={() => {
              setNotice(null)
              setAuthOpen(true)
            }}
            onSignOut={handleSignOut}
          />
        </div>
        {authOpen && (
          <AuthScreen
            onClose={() => setAuthOpen(false)}
            onSignedIn={handleSignedIn}
          />
        )}
        {toast}
      </>
    )
  }

  return (
    <>
      <SessionScreen
        key={sessionItem.id}
        item={sessionItem}
        nextItem={nextItem}
        baseSpentSec={session.baseSpentSec}
        onBegin={() =>
          plan.beginItem(sessionItem.id, { resetSpent: session.resetSpent })
        }
        onSyncSpent={plan.setSpent}
        onDone={(spentSec) => {
          plan.finishItem(
            sessionItem.id,
            session.baseSpentSec + spentSec,
            STATUS.DONE,
          )
        }}
        onEarlyFinish={(spentSec) => {
          plan.finishItem(
            sessionItem.id,
            session.baseSpentSec + spentSec,
            STATUS.PARTIAL,
          )
          closeSession()
        }}
        onSkip={(spentSec) => {
          plan.finishItem(
            sessionItem.id,
            session.baseSpentSec + spentSec,
            STATUS.SKIPPED,
          )
          openNextAfter(sessionItem.id)
        }}
        onBackToPlan={(spentSec) => {
          if (spentSec > 0) {
            plan.setSpent(sessionItem.id, session.baseSpentSec + spentSec)
          }
          closeSession()
        }}
        onClose={closeSession}
        onNext={() => {
          if (nextItem) startSession(nextItem)
          else closeSession()
        }}
      />
      {toast}
    </>
  )
}
