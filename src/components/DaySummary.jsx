import { STATUS } from '../constants'
import { formatDuration, formatSecondsAsDuration } from '../utils/time'

export default function DaySummary({ items }) {
  const plannedMinutes = items.reduce((sum, item) => sum + item.durationMin, 0)
  const workedSeconds = items.reduce((sum, item) => sum + (item.spentSec || 0), 0)
  const doneCount = items.filter((item) => item.status === STATUS.DONE).length

  return (
    <p className="day-summary">
      Запланировано {formatDuration(plannedMinutes)}
      {' · '}
      Отработано {formatSecondsAsDuration(workedSeconds)}
      {' · '}
      Выполнено {doneCount} из {items.length}
    </p>
  )
}
