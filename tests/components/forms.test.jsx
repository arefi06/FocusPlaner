import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import AddItemForm from '../../src/components/AddItemForm.jsx'
import DaySummary from '../../src/components/DaySummary.jsx'
import DurationPicker from '../../src/components/DurationPicker.jsx'
import PlanScreen from '../../src/components/PlanScreen.jsx'

const noop = () => {}

describe('R23. Форма добавления и выбор длительности', () => {
  it('пустое имя блокирует добавление, после добавления поля сбрасываются', () => {
    const onAdd = vi.fn()
    render(<AddItemForm onAdd={onAdd} />)

    const submit = screen.getByRole('button', { name: 'Добавить' })
    expect(submit).toBeDisabled()

    const title = screen.getByLabelText('Название пункта')
    fireEvent.change(title, { target: { value: 'Задача' } })
    expect(submit).toBeEnabled()

    fireEvent.click(screen.getByRole('radio', { name: 'Перерыв' }))
    const duration = screen.getByLabelText('Своё:')
    expect(duration).toHaveValue(10)

    fireEvent.change(title, { target: { value: 'Чай' } })
    fireEvent.click(submit)

    expect(onAdd).toHaveBeenCalledWith({
      type: 'break',
      title: 'Чай',
      durationMin: 10,
    })
    expect(title).toHaveValue('')
    expect(duration).toHaveValue(10)
  })

  it('смена типа подставляет 45/10, а нестандартное значение сохраняет', () => {
    render(<AddItemForm onAdd={noop} />)

    const duration = screen.getByLabelText('Своё:')
    expect(duration).toHaveValue(45)

    fireEvent.click(screen.getByRole('radio', { name: 'Перерыв' }))
    expect(duration).toHaveValue(10)

    fireEvent.change(duration, { target: { value: '30' } })
    fireEvent.click(screen.getByRole('radio', { name: 'Сессия' }))
    expect(duration).toHaveValue(30)
  })

  it('DurationPicker ограничивает 0 и 181 и восстанавливает пустое поле', () => {
    const onChange = vi.fn()
    render(<DurationPicker type="task" value={45} onChange={onChange} />)

    const duration = screen.getByLabelText('Своё:')

    fireEvent.change(duration, { target: { value: '0' } })
    expect(duration).toHaveValue(1)
    expect(onChange).toHaveBeenCalledWith(1)

    fireEvent.change(duration, { target: { value: '181' } })
    expect(duration).toHaveValue(180)
    expect(onChange).toHaveBeenCalledWith(180)

    fireEvent.change(duration, { target: { value: '' } })
    fireEvent.blur(duration)
    expect(duration).toHaveValue(45)
  })
})

describe('R24. Сводка и пустой план', () => {
  it('считает запланированное, отработанное и выполненные пункты', () => {
    const items = [
      { title: 'A', durationMin: 25, spentSec: 1500, status: 'done' },
      { title: 'B', durationMin: 50, spentSec: 3000, status: 'done' },
      { title: 'C', durationMin: 10, spentSec: 600, status: 'partial' },
      { title: 'D', durationMin: 45, spentSec: 600, status: 'skipped' },
      { title: 'E', durationMin: 45, spentSec: 0, status: 'todo' },
    ]

    render(<DaySummary items={items} />)

    expect(screen.getByText(/Запланировано/)).toHaveTextContent(
      'Запланировано 2 ч 55 мин · Отработано 1 ч 35 мин · Выполнено 2 из 5',
    )
  })

  it('при пустом плане оставляет заголовок и форму без сводки и пустого состояния', () => {
    render(
      <PlanScreen
        items={[]}
        nextItemId={null}
        selectedId={null}
        onSelect={noop}
        onAdd={noop}
        onUpdate={noop}
        onRemove={noop}
        onMove={noop}
        onStart={noop}
        authUser={null}
        onOpenAuth={noop}
        onSignOut={noop}
        syncState="local"
        onRetrySync={noop}
      />,
    )

    expect(screen.getByText('План на сегодня')).toBeInTheDocument()
    expect(screen.getByText('Добавить пункт')).toBeInTheDocument()
    expect(screen.queryByText(/Запланировано/)).not.toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(screen.queryByText(/Плана пока нет/)).not.toBeInTheDocument()
  })
})
