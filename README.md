# Lab 02 — Homework 1: Enterprise Data Grid

An interactive employee data grid built with React and TypeScript.

## Technology stack

- React
- TypeScript
- Vite
- ESLint
- Vitest
- React Testing Library

## Requirements

- Node.js 24
- npm 11

## Installation

```bash
npm ci
```

## Run locally

```bash
npm run dev
```

Open the local URL printed in the terminal.

## Production preview

```bash
npm run build
npm run preview
```

Open the preview URL printed in the terminal.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run lint` | Run ESLint |
| `npm test` | Run automated tests once |
| `npm run test:watch` | Run tests in watch mode |
| `npm run build` | Check TypeScript and build the application |
| `npm run preview` | Serve the production build locally |

## Features

- Generic DataGrid component configured through data and columns.
- Numeric and text sorting in ascending and descending order.
- Case-insensitive filtering across configured columns.
- Pagination with five records per page.
- Empty-result feedback and record counts.
- Single-row selection using the keyboard or mouse.
- Optional stable row identifiers through getRowId.
- Selection callback with a last-selected employee details panel.
- Native table elements with ARIA grid semantics.
- Keyboard navigation and visible focus indicators.
- Horizontal scrolling for the table on narrow screens.

## Keyboard controls

| Key | Action |
| --- | --- |
| Tab / Shift + Tab | Enter or leave the grid |
| Arrow keys | Move between cells and column headers |
| Home / End | Move to the first or last column |
| Ctrl + Home / End | Move to the first or last cell of the current page |
| Enter on a data cell | Select the row |
| Space on a data cell | Select or deselect the row |
| Enter / Space on a sortable header | Sort the column |

Filtering and sorting return the table to the first page.
Arrow-key navigation operates within the currently displayed page.

## Component contract

```ts
export interface ColumnDef<T> {
  header: string
  accessorKey: keyof T
  sortable?: boolean
}

export interface DataGridProps<T> {
  data: T[]
  columns: ColumnDef<T>[]
  onRowSelect?: (item: T) => void
  ariaLabel: string
  getRowId?: (item: T) => string | number
}
```

Each configured column must have a unique accessorKey.

Provide getRowId when records can be reordered, added, or removed.
Each returned identifier must be unique and stable.

Without getRowId, the component falls back to the original array index,
which is intended for fixed datasets.

onRowSelect receives the selected record. Deselecting a row does not
invoke this callback. The details panel therefore displays the last
selected employee.

Cell values are displayed as text. The demonstration uses fictional
employee records and does not connect to a backend.

## Data processing

The component processes records in this order:

1. Associate each record with its identifier.
2. Filter records across configured columns.
3. Sort a copy of the filtered records.
4. Extract the current page.
5. Render the visible rows.

Sorting does not mutate the input array.

## Validation results

| Check | Result |
| --- | --- |
| Automated tests | 9 passed |
| ESLint | Passed |
| TypeScript and production build | Passed |
| Lighthouse Accessibility | 100/100 |
| Lighthouse Best Practices | 100/100 |

Lighthouse results were obtained from the production preview at
http://localhost:4173. Scores describe that audit run and may vary
with the browser, environment, and application version.

The automated tests cover pagination, filtering, empty results,
numeric sorting, input immutability, keyboard navigation, selection,
callbacks, and stable selection after input reordering.

## Accessibility verification status

The application targets WCAG 2.2 Level AA.

The Lighthouse score does not establish full WCAG conformance.
Manual screen reader testing, responsive layout checks, zoom checks,
and complete contrast verification have not yet been recorded.
