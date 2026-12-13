import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PlanItemCard from '../../src/components/PlanItemCard.jsx'

const item = (overrides = {}) => ({
  id: 'item-1',
  type: 'task',
  title: 'Задача',
  durationMin: 25,
  status: 'todo',
  spentSec: 0,
  order: 0,
  ...overrides,
})

function renderCard(overrides = {}, props = {}) {
  const handlers = {
    onSelect: vi.fn(),
    onStart: vi.fn(),
    onUpdate: vi.fn(),
    onRemove: vi.fn(),
    onMove: vi.fn(),
  }
  const card = item(overrides)
  render(
    <PlanItemCard
      item={card}
      index={props.index ?? 0}
      total={props.total ?? 1}
      isNext={props.isNext ?? false}
      selected={props.selected ?? true}
      {...handlers}
    />,
  )
  return { card, ...handlers }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('R25. Карточка: подписи, иконки и меню', () => {
  it('подпись кнопки зависит от статуса и отработанного времени', () => {
    render(
      <PlanItemCard
        item={item()}
        index={0}
        total={1}
        isNext={false}
        selected
        onSelect={vi.fn()}
        onStart={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
        onMove={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Старт' })).toBeInTheDocument()
    cleanup()

    render(
      <PlanItemCard
        item={item({ status: 'in_progress', spentSec: 60 })}
        index={0}
        total={1}
        isNext={false}
        selected
        onSelect={vi.fn()}
        onStart={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
        onMove={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Продолжить' })).toBeInTheDocument()
    cleanup()

    render(
      <PlanItemCard
        item={item({ status: 'done', spentSec: 1500 })}
        index={0}
        total={1}
        isNext={false}
        selected
        onSelect={vi.fn()}
        onStart={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
        onMove={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument()
  })

  it('иконки выполнено/пропущено есть, у частично выполненного нет', () => {
    render(
      <PlanItemCard
        item={item({ status: 'done' })}
        index={0}
        total={1}
        isNext={false}
        selected={false}
        onSelect={vi.fn()}
        onStart={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
        onMove={vi.fn()}
      />,
    )
    expect(screen.getByRole('img', { name: 'Выполнено' })).toBeInTheDocument()
    cleanup()

    render(
      <PlanItemCard
        item={item({ status: 'skipped' })}
        index={0}
        total={1}
        isNext={false}
        selected={false}
        onSelect={vi.fn()}
        onStart={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
        onMove={vi.fn()}
      />,
    )
    expect(screen.getByRole('img', { name: 'Пропущено' })).toBeInTheDocument()
    cleanup()

    render(
      <PlanItemCard
        item={item({ status: 'partial', spentSec: 60 })}
        index={0}
        total={1}
        isNext={false}
        selected={false}
        onSelect={vi.fn()}
        onStart={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
        onMove={vi.fn()}
      />,
    )
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('выбранная карточка показывает «Старт», невыбранная — нет', () => {
    render(
      <PlanItemCard
        item={item()}
        index={0}
        total={1}
        isNext={false}
        selected
        onSelect={vi.fn()}
        onStart={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
        onMove={vi.fn()}
      />,
    )
    expect(screen.getByRole('button', { name: 'Старт' })).toBeInTheDocument()
    cleanup()

    render(
      <PlanItemCard
        item={item()}
        index={0}
        total={1}
        isNext={false}
        selected={false}
        onSelect={vi.fn()}
        onStart={vi.fn()}
        onUpdate={vi.fn()}
        onRemove={vi.fn()}
        onMove={vi.fn()}
      />,
    )
    expect(
      screen.queryByRole('button', { name: 'Старт' }),
    ).not.toBeInTheDocument()
  })

  it('меню закрывается Escape и кликом вне, фокус возвращается на триггер', () => {
    renderCard()

    const trigger = screen.getByRole('button', { name: 'Меню действий' })
    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')

    fireEvent.pointerDown(document.body)
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(document.activeElement).toBe(trigger)
  })

  it('«Выше» и «Ниже» недоступны на границах, удаление спрашивает подтверждение', () => {
    const { onRemove, onMove } = renderCard({}, { index: 0, total: 1 })

    fireEvent.click(screen.getByRole('button', { name: 'Меню действий' }))
    expect(screen.getByRole('button', { name: 'Выше' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Ниже' })).toBeDisabled()

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))
    expect(confirm).toHaveBeenCalled()
    expect(onRemove).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Меню действий' }))
    fireEvent.click(screen.getByRole('button', { name: 'Удалить' }))
    expect(onRemove).toHaveBeenCalledWith('item-1')
    expect(onMove).not.toHaveBeenCalled()
  })
})
