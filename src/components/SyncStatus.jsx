const LABELS = {
  local: 'Локально',
  saving: 'Сохраняем…',
  saved: 'Сохранено',
  error: 'Не сохранено',
}

const TITLES = {
  local: 'План хранится только в этом браузере',
  saving: 'Отправляем изменения на сервер',
  saved: 'План сохранён в аккаунте',
  error: 'Не удалось сохранить. Нажмите, чтобы повторить.',
}

export default function SyncStatus({ state = 'local', onRetry }) {
  const label = LABELS[state] ?? LABELS.local
  const title = TITLES[state] ?? TITLES.local

  const content = (
    <>
      <span className="sync-dot" aria-hidden="true" />
      <span className="sync-label">{label}</span>
    </>
  )

  if (state === 'error') {
    return (
      <div
        className="sync-status"
        data-state="error"
        role="status"
        aria-live="polite"
        title={title}
      >
        <button
          type="button"
          className="sync-status-retry"
          onClick={onRetry}
          aria-label="Повторить сохранение"
          title={title}
        >
          {content}
        </button>
      </div>
    )
  }

  return (
    <div className="sync-status" data-state={state} role="status" aria-live="polite" title={title}>
      {content}
    </div>
  )
}
