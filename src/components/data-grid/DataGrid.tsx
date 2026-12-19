import { useId, useState } from 'react'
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
}: DataGridProps<T>) {
  const filterId = useId()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortState<T> | null>(null)
  const [page, setPage] = useState(1)

  const normalizedQuery = query.trim().toLocaleLowerCase('en')

  // Preserve each record's original position while sorting and filtering.
  const filteredRows = data
    .map((item, sourceIndex) => ({ item, sourceIndex }))
    .filter(({ item }) =>
      columns.some((column) =>
        String(item[column.accessorKey] ?? '')
          .toLocaleLowerCase('en')
          .includes(normalizedQuery),
      ),
    )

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
  const visibleRows = sortedRows.slice(startIndex, startIndex + PAGE_SIZE)

  const firstRow = totalRows === 0 ? 0 : startIndex + 1
  const lastRow = Math.min(startIndex + PAGE_SIZE, totalRows)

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

  return (
    <div className="data-grid-panel">
      <div className="data-grid-toolbar">
        <label htmlFor={filterId}>Filter employee records</label>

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

      <div className="data-grid-container">
        <table className="data-grid">
          <caption>{ariaLabel}</caption>

          <thead>
            <tr>
              {columns.map((column) => {
                const direction =
                  sort?.key === column.accessorKey
                    ? sort.direction
                    : undefined

                return (
                  <th
                    key={String(column.accessorKey)}
                    scope="col"
                    aria-sort={column.sortable ? direction ?? 'none' : undefined}
                  >
                    {column.sortable ? (
                      <button
                        className="data-grid-sort"
                        type="button"
                        onClick={() => handleSort(column.accessorKey)}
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

          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  No records match your search. Try another keyword.
                </td>
              </tr>
            ) : (
              visibleRows.map(({ item, sourceIndex }) => (
                <tr key={sourceIndex}>
                  {columns.map((column) => (
                    <td key={String(column.accessorKey)}>
                      {String(item[column.accessorKey] ?? '')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <nav className="data-grid-pagination" aria-label="Data table pagination">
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