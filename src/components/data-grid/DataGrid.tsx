import { useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { DataGridProps } from './data-grid-contract'
import './DataGrid.css'

type SortDirection = 'ascending' | 'descending'

interface SortState<T> {
  key: keyof T
  direction: SortDirection
}

const PAGE_SIZE = 5

const collator = new Intl.Collator('en', {
  numeric: true,
  sensitivity: 'base',
})

function compareValues(left: unknown, right: unknown): number {
  if (left == null && right == null) return 0
  if (left == null) return 1
  if (right == null) return -1

  if (typeof left === 'number' && typeof right === 'number') {
    return left - right
  }

  return collator.compare(String(left), String(right))
}

export function DataGrid<T>({
  data,
  columns,
  ariaLabel,
  onRowSelect,
}: DataGridProps<T>) {
  const filterId = useId()
  const instructionsId = useId()

  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortState<T> | null>(null)
  const [page, setPage] = useState(1)
  const [activeCell, setActiveCell] = useState({
    row: 0,
    column: 0,
  })
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [selectionMessage, setSelectionMessage] = useState('')

  const normalizedQuery = query.trim().toLocaleLowerCase('en')

  // Keep the original position while filtering and sorting.
  // This identifies records within the current fixed demonstration dataset.
  const filteredRows = data
    .map((item, sourceIndex) => ({
      item,
      sourceIndex,
    }))
    .filter(({ item }) =>
      columns.some((column) =>
        String(item[column.accessorKey] ?? '')
          .toLocaleLowerCase('en')
          .includes(normalizedQuery),
      ),
    )

  // Sort a copy so the input data is never mutated.
  const sortedRows = [...filteredRows]

  if (sort) {
    const { key, direction } = sort

    sortedRows.sort((left, right) => {
      const result = compareValues(left.item[key], right.item[key])

      return direction === 'ascending' ? result : -result
    })
  }

  const totalRows = sortedRows.length
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const startIndex = (currentPage - 1) * PAGE_SIZE

  const visibleRows = sortedRows.slice(
    startIndex,
    startIndex + PAGE_SIZE,
  )

  const firstRow = totalRows === 0 ? 0 : startIndex + 1
  const lastRow = Math.min(startIndex + PAGE_SIZE, totalRows)

  const activeRow = Math.min(activeCell.row, visibleRows.length)
  const activeColumn = Math.min(
    activeCell.column,
    Math.max(0, columns.length - 1),
  )

  function cellTabIndex(row: number, column: number): 0 | -1 {
    return row === activeRow && column === activeColumn ? 0 : -1
  }

  function handleSort(key: keyof T) {
    setSort((previous) => ({
      key,
      direction:
        previous?.key === key && previous.direction === 'ascending'
          ? 'descending'
          : 'ascending',
    }))

    setPage(1)
  }

  function selectRow(
    item: T,
    sourceIndex: number,
    toggle: boolean,
  ) {
    const shouldDeselect = toggle && selectedIndex === sourceIndex

    setSelectedIndex(shouldDeselect ? null : sourceIndex)

    const label = columns
      .map((column) => String(item[column.accessorKey] ?? ''))
      .join(', ')

    setSelectionMessage(
      shouldDeselect
        ? `Deselected: ${label}.`
        : `Selected: ${label}.`,
    )

    if (!shouldDeselect) {
      onRowSelect?.(item)
    }
  }

  function handleGridKeyDown(
    event: KeyboardEvent<HTMLTableElement>,
  ) {
    if (!(event.target instanceof HTMLElement)) return

    const current = event.target.closest<HTMLElement>(
      '[data-grid-row]',
    )

    if (!current || !event.currentTarget.contains(current)) return
    if (event.altKey || event.metaKey || event.shiftKey) return

    const row = Number(current.dataset.gridRow)
    const column = Number(current.dataset.gridColumn)
    const lastGridRow = visibleRows.length
    const lastGridColumn = columns.length - 1

    let nextRow = row
    let nextColumn = column

    switch (event.key) {
      case 'ArrowUp':
        nextRow = Math.max(0, row - 1)
        break

      case 'ArrowDown':
        nextRow = Math.min(lastGridRow, row + 1)
        break

      case 'ArrowLeft':
        nextColumn = Math.max(0, column - 1)
        break

      case 'ArrowRight':
        nextColumn = Math.min(lastGridColumn, column + 1)
        break

      case 'Home':
        nextColumn = 0

        if (event.ctrlKey) {
          nextRow = 0
        }

        break

      case 'End':
        nextColumn = lastGridColumn

        if (event.ctrlKey) {
          nextRow = lastGridRow
        }

        break

      case 'Enter':
      case ' ': {
        // Let header buttons retain native Enter/Space activation.
        if (row === 0 || event.ctrlKey) return

        const record = visibleRows[row - 1]

        if (!record) return

        event.preventDefault()

        selectRow(
          record.item,
          record.sourceIndex,
          event.key === ' ',
        )

        return
      }

      default:
        return
    }

    event.preventDefault()

    const target =
      event.currentTarget.querySelector<HTMLElement>(
        `[data-grid-row="${nextRow}"][data-grid-column="${nextColumn}"]`,
      )

    target?.focus()
  }

  return (
    <div className="data-grid-panel">
      <div className="data-grid-toolbar">
        <label htmlFor={filterId}>
          Filter records
        </label>

        <input
          id={filterId}
          type="search"
          value={query}
          placeholder="Search any column"
          onChange={(event) => {
            setQuery(event.target.value)
            setPage(1)
          }}
        />
      </div>

      <p className="data-grid-summary" role="status">
        Showing {firstRow}–{lastRow} of {totalRows} records.
      </p>

      <p
        id={instructionsId}
        className="data-grid-instructions"
      >
        Use arrow keys to move between cells. Press Enter to select
        a row, or Space to select or deselect it. Header buttons
        sort columns.
      </p>

      <p className="sr-only" role="status">
        {selectionMessage}
      </p>

      <div className="data-grid-container">
        <table
          className="data-grid"
          role="grid"
          aria-label={ariaLabel}
          aria-describedby={instructionsId}
          onKeyDown={handleGridKeyDown}
          onFocusCapture={(event) => {
            if (!(event.target instanceof HTMLElement)) return

            const cell = event.target.closest<HTMLElement>(
              '[data-grid-row]',
            )

            if (!cell) return

            setActiveCell({
              row: Number(cell.dataset.gridRow),
              column: Number(cell.dataset.gridColumn),
            })
          }}
        >
          <caption>{ariaLabel}</caption>

          <thead role="rowgroup">
            <tr role="row">
              {columns.map((column, columnIndex) => {
                const direction =
                  sort?.key === column.accessorKey
                    ? sort.direction
                    : undefined

                return (
                  <th
                    key={String(column.accessorKey)}
                    scope="col"
                    role="columnheader"
                    aria-sort={direction}
                    tabIndex={
                      column.sortable
                        ? undefined
                        : cellTabIndex(0, columnIndex)
                    }
                    data-grid-row={
                      column.sortable ? undefined : 0
                    }
                    data-grid-column={
                      column.sortable
                        ? undefined
                        : columnIndex
                    }
                  >
                    {column.sortable ? (
                      <button
                        className="data-grid-sort"
                        type="button"
                        tabIndex={cellTabIndex(0, columnIndex)}
                        data-grid-row={0}
                        data-grid-column={columnIndex}
                        onClick={() =>
                          handleSort(column.accessorKey)
                        }
                      >
                        {column.header}

                        <span aria-hidden="true">
                          {direction === 'ascending'
                            ? ' ↑'
                            : direction === 'descending'
                              ? ' ↓'
                              : ' ↕'}
                        </span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>

          <tbody role="rowgroup">
            {visibleRows.length === 0 ? (
              <tr role="row">
                <td
                  role="gridcell"
                  colSpan={columns.length}
                >
                  No records match your search. Try another keyword.
                </td>
              </tr>
            ) : (
              visibleRows.map(
                ({ item, sourceIndex }, rowIndex) => (
                  <tr
                    key={sourceIndex}
                    role="row"
                    aria-selected={
                      selectedIndex === sourceIndex
                    }
                  >
                    {columns.map(
                      (column, columnIndex) => (
                        <td
                          key={String(column.accessorKey)}
                          role="gridcell"
                          tabIndex={cellTabIndex(
                            rowIndex + 1,
                            columnIndex,
                          )}
                          data-grid-row={rowIndex + 1}
                          data-grid-column={columnIndex}
                          onClick={(event) => {
                            event.currentTarget.focus()
                            selectRow(
                              item,
                              sourceIndex,
                              true,
                            )
                          }}
                        >
                          {String(
                            item[column.accessorKey] ?? '',
                          )}
                        </td>
                      ),
                    )}
                  </tr>
                ),
              )
            )}
          </tbody>
        </table>
      </div>

      <nav
        className="data-grid-pagination"
        aria-label={`${ariaLabel} pagination`}
      >
        <button
          type="button"
          disabled={currentPage === 1}
          onClick={() => setPage(currentPage - 1)}
        >
          Previous
        </button>

        <span>
          Page {currentPage} of {totalPages}
        </span>

        <button
          type="button"
          disabled={currentPage === totalPages}
          onClick={() => setPage(currentPage + 1)}
        >
          Next
        </button>
      </nav>
    </div>
  )
}