import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DataGrid } from './DataGrid'
import { employeeColumns, employees } from '../../data/employees'
import type { Employee } from '../../data/employees'

function getEmployeeId(employee: Employee) {
  return employee.id
}

function renderGrid() {
  return render(
    <DataGrid
      data={employees}
      columns={employeeColumns}
      ariaLabel="Employee records"
      getRowId={getEmployeeId}
    />,
  )
}

function getGrid() {
  return screen.getByRole('grid', {
    name: 'Employee records',
  })
}

function getEmployeeRow(name: string) {
  return within(getGrid()).getByRole('row', {
    name: new RegExp(name),
  })
}

describe('DataGrid', () => {
  it('shows five records on the first page', () => {
    renderGrid()

    const rows = within(getGrid()).getAllByRole('row')

    // One header row and five employee rows.
    expect(rows).toHaveLength(6)
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()

    expect(
      screen.getByText('Showing 1–5 of 12 records.'),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'Previous' }),
    ).toBeDisabled()

    expect(
      screen.getByRole('button', { name: 'Next' }),
    ).toBeEnabled()
  })

  it('paginates through all records and disables Next on the last page', async () => {
    const user = userEvent.setup()
    renderGrid()

    const next = screen.getByRole('button', { name: 'Next' })
    const previous = screen.getByRole('button', { name: 'Previous' })

    await user.click(next)

    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    expect(previous).toBeEnabled()
    expect(getEmployeeRow('Ha Vo')).toBeInTheDocument()

    await user.click(next)

    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument()
    expect(within(getGrid()).getAllByRole('row')).toHaveLength(3)
    expect(next).toBeDisabled()

    await user.click(previous)

    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
  })

  it('filters across columns without case sensitivity and resets the page', async () => {
    const user = userEvent.setup()
    renderGrid()

    await user.click(screen.getByRole('button', { name: 'Next' }))

    await user.type(
      screen.getByRole('searchbox', { name: 'Filter records' }),
      'ENGINEERING',
    )

    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument()

    expect(
      screen.getByText('Showing 1–4 of 4 records.'),
    ).toBeInTheDocument()

    expect(within(getGrid()).getAllByRole('row')).toHaveLength(5)
    expect(getEmployeeRow('An Nguyen')).toBeInTheDocument()
    expect(getEmployeeRow('Minh Do')).toBeInTheDocument()

    expect(
      within(getGrid()).queryByText('Binh Tran'),
    ).not.toBeInTheDocument()
  })

  it('shows an empty state and restores records when the filter is cleared', async () => {
    const user = userEvent.setup()
    renderGrid()

    const search = screen.getByRole('searchbox', {
      name: 'Filter records',
    })

    await user.type(search, 'zzzz')

    expect(
      screen.getByText(
        'No records match your search. Try another keyword.',
      ),
    ).toBeInTheDocument()

    expect(
      screen.getByText('Showing 0–0 of 0 records.'),
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: 'Previous' }),
    ).toBeDisabled()

    expect(
      screen.getByRole('button', { name: 'Next' }),
    ).toBeDisabled()

    await user.clear(search)

    expect(
      screen.getByText('Showing 1–5 of 12 records.'),
    ).toBeInTheDocument()
  })

  it('sorts IDs numerically in both directions without mutating input data', async () => {
    const user = userEvent.setup()
    const originalIds = employees.map((employee) => employee.id)

    renderGrid()

    const idButton = within(getGrid()).getByRole('button', {
      name: 'ID',
    })

    const idHeader = within(getGrid()).getByRole('columnheader', {
      name: 'ID',
    })

    await user.click(idButton)

    expect(idHeader).toHaveAttribute('aria-sort', 'ascending')

    let rows = within(getGrid()).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('An Nguyen')

    await user.click(idButton)

    expect(idHeader).toHaveAttribute('aria-sort', 'descending')

    rows = within(getGrid()).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Trang Mai')

    expect(employees.map((employee) => employee.id)).toEqual(originalIds)
  })

  it('navigates with arrow keys and leaves the grid with Tab', async () => {
    const user = userEvent.setup()
    renderGrid()

    await user.tab()

    expect(
      screen.getByRole('searchbox', { name: 'Filter records' }),
    ).toHaveFocus()

    await user.tab()

    expect(
      within(getGrid()).getByRole('button', { name: 'ID' }),
    ).toHaveFocus()

    await user.keyboard('{ArrowDown}{ArrowRight}')

    expect(
      within(getEmployeeRow('An Nguyen')).getByRole('gridcell', {
        name: 'An Nguyen',
      }),
    ).toHaveFocus()

    await user.keyboard('{ArrowUp}')

    expect(
      within(getGrid()).getByRole('button', { name: 'Name' }),
    ).toHaveFocus()

    await user.tab()

    expect(
      screen.getByRole('button', { name: 'Next' }),
    ).toHaveFocus()
  })

  it('supports Home, End, and grid boundary navigation', async () => {
    const user = userEvent.setup()
    renderGrid()

    await user.tab()
    await user.tab()

    await user.keyboard('{ArrowUp}{ArrowLeft}')

    expect(
      within(getGrid()).getByRole('button', { name: 'ID' }),
    ).toHaveFocus()

    await user.keyboard('{ArrowDown}{End}')

    expect(
      within(getEmployeeRow('An Nguyen')).getByRole('gridcell', {
        name: 'Active',
      }),
    ).toHaveFocus()

    await user.keyboard('{Home}')

    expect(
      within(getEmployeeRow('An Nguyen')).getByRole('gridcell', {
        name: '1',
      }),
    ).toHaveFocus()

    await user.keyboard('{Control>}{End}{/Control}')

    expect(
      within(getEmployeeRow('Giang Ho')).getByRole('gridcell', {
        name: 'Active',
      }),
    ).toHaveFocus()

    await user.keyboard('{Control>}{Home}{/Control}')

    expect(
      within(getGrid()).getByRole('button', { name: 'ID' }),
    ).toHaveFocus()
  })

  it('selects with Enter, calls onRowSelect, and toggles selection with Space', async () => {
    const user = userEvent.setup()
    const onRowSelect = vi.fn()

    render(
      <DataGrid
        data={employees}
        columns={employeeColumns}
        ariaLabel="Employee records"
        getRowId={getEmployeeId}
        onRowSelect={onRowSelect}
      />,
    )

    await user.tab()
    await user.tab()
    await user.keyboard('{ArrowDown}{Enter}')

    expect(getEmployeeRow('An Nguyen')).toHaveAttribute(
      'aria-selected',
      'true',
    )

    expect(onRowSelect).toHaveBeenCalledTimes(1)
    expect(onRowSelect).toHaveBeenLastCalledWith(employees[0])

    await user.keyboard(' ')

    expect(getEmployeeRow('An Nguyen')).toHaveAttribute(
      'aria-selected',
      'false',
    )

    // Deselecting does not invoke a selection-only callback.
    expect(onRowSelect).toHaveBeenCalledTimes(1)

    await user.keyboard(' ')

    expect(getEmployeeRow('An Nguyen')).toHaveAttribute(
      'aria-selected',
      'true',
    )

    expect(onRowSelect).toHaveBeenCalledTimes(2)
  })

  it('preserves selected identity when input records are reordered', async () => {
    const user = userEvent.setup()

    const { rerender } = renderGrid()

    await user.click(
      within(getEmployeeRow('An Nguyen')).getByRole('gridcell', {
        name: 'An Nguyen',
      }),
    )

    rerender(
      <DataGrid
        data={[...employees].reverse()}
        columns={employeeColumns}
        ariaLabel="Employee records"
        getRowId={getEmployeeId}
      />,
    )

    await user.type(
      screen.getByRole('searchbox', { name: 'Filter records' }),
      'An Nguyen',
    )

    expect(getEmployeeRow('An Nguyen')).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })
})