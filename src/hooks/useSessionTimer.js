import { useEffect, useRef, useState } from 'react'

export function useSessionTimer(totalSec, initialRemainingSec, onFinish) {
  const safeInitial = Math.max(0, Math.min(totalSec, Math.round(initialRemainingSec)))
  const [remaining, setRemaining] = useState(safeInitial)
  const [running, setRunning] = useState(false)
  const [started, setStarted] = useState(false)
  const [finished, setFinished] = useState(false)
  const endsAtRef = useRef(null)
  const remainingRef = useRef(safeInitial)
  const initialRemainingRef = useRef(safeInitial)
  const finishedRef = useRef(false)
  const finishRef = useRef(onFinish)
  finishRef.current = onFinish

  function currentRemaining() {
    if (endsAtRef.current === null) return remainingRef.current
    return Math.max(0, Math.ceil((endsAtRef.current - Date.now()) / 1000))
  }

  function sync() {
    const left = currentRemaining()
    remainingRef.current = left
    setRemaining(left)
    return left
  }

  function start() {
    if (remainingRef.current <= 0) return false
    endsAtRef.current = Date.now() + remainingRef.current * 1000
    setRunning(true)
    setStarted(true)
    return true
  }

  function pause() {
    const left = sync()
    endsAtRef.current = null
    setRunning(false)
    return left
  }

  function toggle() {
    if (running) pause()
    else start()
  }

  function elapsed() {
    return Math.max(0, Math.min(totalSec, totalSec - currentRemaining()))
  }

  function consumed() {
    const left = currentRemaining()
    return Math.max(
      0,
      Math.min(initialRemainingRef.current, initialRemainingRef.current - left),
    )
  }

  useEffect(() => {
    if (!running) return undefined
    const tick = () => {
      const left = sync()
      if (left <= 0) {
        endsAtRef.current = null
        if (finishedRef.current) return
        finishedRef.current = true
        setRunning(false)
        setFinished(true)
        finishRef.current?.(consumed())
      }
    }
    tick()
    const intervalId = setInterval(tick, 200)
    return () => clearInterval(intervalId)
  }, [running])

  return {
    remaining,
    running,
    started,
    finished,
    start,
    pause,
    toggle,
    elapsed,
    consumed,
  }
}
