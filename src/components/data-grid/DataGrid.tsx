import type { DataGridProps } from './data-grid-contract'
import './DataGrid.css'

export function DataGrid<T>({
  data,
  columns,
  ariaLabel,
}: DataGridProps<T>) {
  return (
    <div className="data-grid-container">
      <table className="data-grid">
        <caption>{ariaLabel}</caption>

        <thead>
          <tr>
            {columns.map((column) => (
              <th key={String(column.accessorKey)} scope="col">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>No records found.</td>
            </tr>
          ) : (
            data.map((item, rowIndex) => (
              <tr key={rowIndex}>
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
  )
}