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
      <button
        type="button"
        className="sync-status"
        data-state="error"
        onClick={onRetry}
        title={title}
        aria-label="Повторить сохранение"
      >
        {content}
      </button>
    )
  }

  return (
    <div className="sync-status" data-state={state} role="status" aria-live="polite" title={title}>
      {content}
    </div>
  )
}
