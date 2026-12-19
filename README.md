# Lab 02 — Modern React Architecture, Virtual DOM & State Machines

Three interactive homework applications built with React and TypeScript:
an accessible data grid, a FIFO audio preparation engine, and a flash-sale
inventory simulation.

**Student ID:** 24522046
**Name:** Võ Tấn Vũ

## Homework overview

| Homework | Application | Main concepts |
| --- | --- | --- |
| 1 | Enterprise Data Grid | Generic components, accessibility, keyboard navigation |
| 2 | Concurrent FIFO Audio Visualizer Queue Engine | Async coordination, cancellation, Web Audio API, lifecycle cleanup |
| 3 | High-Concurrency Flash-Sale E-Commerce Engine | Deadline-based timing, optimistic version checks, inventory state transitions |

Use the Homework 1, Homework 2, and Homework 3 buttons to switch between
applications.

## Technology stack

| Area | Technologies |
| --- | --- |
| UI | React, TypeScript, CSS |
| Development and build | Vite |
| Code quality | ESLint, TypeScript strict mode |
| Testing | Vitest, React Testing Library, user-event, jest-dom, jsdom |
| Audio and visualization | Web Audio API, AnalyserNode, Canvas, requestAnimationFrame |

The applications run in the browser without a backend or database.

## Requirements

- Node.js 24
- npm 11
- A browser supporting Web Audio API and Canvas

## Installation

```bash
git clone https://github.com/votanvu2006/24522046_lab02.git
cd 24522046_lab02
npm ci
```

## Development

```bash
npm run dev
```

Open the local URL printed in the terminal.

## Production build and preview

```bash
npm run build
npm run preview
```

Open the preview URL printed in the terminal.
The default preview address is usually http://localhost:4173.

The preview command serves the generated production build locally.

## Available commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run lint` | Run ESLint |
| `npm test` | Run all automated tests once |
| `npm run test:watch` | Run tests in watch mode |
| `npm run build` | Check TypeScript and generate the production build |
| `npm run preview` | Serve the production build locally |

## Homework 1 — Enterprise Data Grid

A reusable data grid displaying 12 fictional employee records.

### Features

- Configurable columns through a generic TypeScript contract.
- Numeric and text sorting in ascending or descending order.
- Case-insensitive filtering across configured columns.
- Pagination with five records per page.
- Empty-result feedback and record-count announcements.
- Single-row selection by keyboard or mouse.
- Stable row identifiers through an optional `getRowId` callback.
- A details panel displaying the last selected employee.
- Native table elements with ARIA grid semantics.
- Visible keyboard focus and horizontal table scrolling.

### Keyboard controls

| Key | Action |
| --- | --- |
| Tab / Shift + Tab | Enter or leave the grid |
| Arrow keys | Navigate between cells and column headers |
| Home / End | Move to the first or last column |
| Ctrl + Home / End | Move to the first or last cell of the displayed page |
| Enter on a data cell | Select the row |
| Space on a data cell | Select or deselect the row |
| Enter / Space on a sortable header | Sort the column |

Filtering and sorting return to the first page.
Arrow-key navigation stays within the currently displayed page.

### Component contract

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

Each column must have a unique `accessorKey`.

Supply `getRowId` when input records may be reordered, added, or removed.
Its identifiers must be unique and stable. The employee demonstration
uses `employee.id`.

Without `getRowId`, the component uses the original array index,
which is intended for fixed datasets.

`onRowSelect` receives the selected record. Deselecting does not invoke
this callback, so the details panel intentionally retains the last
selected employee.

### Data flow

1. Associate records with identifiers.
2. Filter across configured columns.
3. Sort a copy of the filtered records.
4. Extract the current page.
5. Render the visible rows.

Sorting does not mutate the input array. Cell values are displayed as text.

### Accessibility validation

The Homework 1 production preview achieved:

| Lighthouse category | Recorded score |
| --- | --- |
| Accessibility | 100/100 |
| Best Practices | 100/100 |

These scores apply to the recorded Homework 1 audit run. They do not
represent a new audit of every page in the completed lab.

The application targets WCAG 2.2 Level AA. Lighthouse alone does not
establish full conformance. Complete manual screen-reader, contrast,
zoom, and responsive-layout verification has not been recorded.

## Homework 2 — FIFO Audio Queue and Frequency Visualizer

An audio preparation queue combined with playback controls and a
Canvas frequency spectrum.

### Features

- Selection of multiple local audio files.
- Up to eight tracks, with a 10 MiB limit per file.
- Sequential FIFO loading and decoding.
- Cancellation of individual preparation tasks or all preparation.
- Recovery after download or decoding failures.
- Manual playback of any ready track.
- Stop, restart, and clear controls.
- Selectable 256 or 512 frequency bins.
- Canvas rendering driven by `requestAnimationFrame`.
- An approximate render-rate counter.
- Cleanup of audio sources, listeners, object URLs, and animation frames.

### Audio workflow

1. Select local audio files.
2. Create temporary object URLs.
3. Enqueue loading and decoding requests.
4. Process each request in FIFO order.
5. Store successfully decoded audio buffers.
6. Select a ready track to play.
7. Read frequency data and draw the spectrum.

The audio graph is:

```text
AudioBufferSourceNode → AnalyserNode → AudioContext destination
```

FIFO ordering applies to preparation. Playback is started manually;
tracks do not automatically play in queue order.

### Frequency configuration

| Frequency bins | FFT size |
| --- | --- |
| 256 | 512 |
| 512 | 1024 |

`frequencyBinCount` is half of `fftSize`.

The visualizer allocates its frequency-data array when the animation
effect starts and reuses it across frames. It does not update React
state on every animation frame.

### Cancellation and lifecycle

`AbortController` cancels loading and rejects cancelled tasks.

`decodeAudioData()` does not accept an AbortSignal. If cancellation
occurs during decoding, the queue discards the result and waits for
decoding to settle before processing the next task.

Playback creates a new source node for each start. Stopping or completing
playback disconnects the source and removes its buffer reference.

Clearing tracks stops playback and releases stored decoded buffers.
Leaving Homework 2 disposes the queue, stops playback, cancels the
visualizer, and closes the audio context.

Returning to Homework 2 starts with an empty track list.

### Verification limits

Automated tests verify queue behavior and cleanup calls using mocked
browser APIs. They do not prove the absence of all runtime memory leaks.

The FPS counter displays observed animation callbacks per second.
A recorded browser performance measurement confirming the 60 fps target
has not yet been provided. Runtime memory profiling also remains
unrecorded.

Use short audio clips for the demonstration. Compressed file size does
not directly represent decoded audio memory usage.

## Homework 3 — Flash-Sale E-Commerce Engine

A Vietnam mega-sale simulation with limited inventory, temporary
reservations, and competing purchase requests.

The demonstration starts with:

| Setting | Value |
| --- | --- |
| Product | Wireless Headphones — Demo Edition |
| Original price | 1,290,000 VND |
| Sale price | 599,000 VND |
| Initial stock | 10 |
| Sale duration | 5 minutes |
| Reservation TTL | Up to 30 seconds |

The product and prices are fictional.
Checkout changes inventory state; no payment is processed.

### Deadline-based countdown

The timer calculates remaining time from a fixed deadline:

```ts
Math.max(0, targetTime - Date.now())
```

Delayed callbacks do not accumulate countdown drift. When rendering
resumes, the timer recalculates from the current clock.

The UI publishes countdown updates at approximately 100 ms intervals.
Inventory validity is checked by the engine rather than inferred from
the displayed countdown.

This approach depends on the system clock. It does not compensate for
clock changes or synchronize with a server.

### Inventory model

The engine maintains:

```text
available + reserved + sold = totalStock
```

Inventory quantities must remain non-negative.

Every stock-changing operation increments the inventory version.
A reservation request supplies `expectedVersion`; stale requests receive
`VERSION_CONFLICT`.

Version validation and stock updates execute synchronously without
an asynchronous boundary between them.

### Reservation state machine

| Current state | Action | Result | Inventory change |
| --- | --- | --- | --- |
| No reservation | Reserve | Reserved | Available decreases; reserved increases |
| Reserved | Checkout before expiry | Checked out | Reserved decreases; sold increases |
| Reserved | Cancel | Cancelled | Reserved decreases; available increases |
| Reserved | Reach expiry | Expired | Reserved decreases; available increases |
| Terminal state | Checkout or cancel | Rejected | No additional stock change |

A reservation expires at the earlier of its TTL deadline and the sale
deadline. It is invalid at the exact expiry timestamp.

Reads and operations process overdue reservations. Checkout therefore
rejects expired holds even if the UI timer has not run.

Returned inventory and reservation objects are copies of internal state.

### Competing request simulation

The interface submits 50 requests for one item each with staggered
simulated arrival times.

| Strategy | Behavior |
| --- | --- |
| Shared snapshot | All requests use the same initial inventory version |
| Fresh snapshot | Each request reads the version when it executes |

With a new sale, 10 available items, and no intervening operations:

| Strategy | Expected successful reservations | Expected failures |
| --- | --- | --- |
| Shared snapshot | 1 | 49 version conflicts |
| Fresh snapshot | 10 | 40 out-of-stock responses |

Fresh-snapshot mode is not an automatic retry mechanism.

Restart the demo sale before comparing strategies under the same initial
conditions. Successful simulated requests create reservations in the
same demo inventory.

Restarting the sale clears the session. Leaving Homework 3 also ends
the current in-memory session; returning creates a new one.

### Concurrency scope

The engine coordinates operations within a single browser instance.
It is not a shared inventory service or a multi-server load benchmark.

A production implementation would require authoritative server time,
server-side validation, shared persistence, and atomic database updates
or transactions.

### AI failure audit

[AI_FAILURE_AUDIT.md](./AI_FAILURE_AUDIT.md) documents three intentionally
faulty AI-generated candidates created for the audit:

1. Countdown based on callback count.
2. An asynchronous gap between stock validation and update.
3. Checkout without a state-transition guard.

Each candidate has an executable reproduction compared with the current
implementation. The document distinguishes audit candidates from
historical application defects.

Homework 3 was implemented through nine focused Conventional Commits.

## Project organization

| Location | Responsibility |
| --- | --- |
| `src/App.tsx` | Homework navigation and application shell |
| `src/components/data-grid/` | Data Grid component, contract, styles, and tests |
| `src/data/employees.ts` | Fictional employee records and column definitions |
| `src/features/audio-queue/` | Audio queue, player, visualizer, interface, and tests |
| `src/features/flash-sale/` | Countdown, inventory engine, simulator, interface, and tests |
| `src/test/setup.ts` | Shared test setup and cleanup |
| `public/favicon.svg` | Application icon |
| `AI_FAILURE_AUDIT.md` | Homework 3 audit evidence |

## Automated validation

Latest recorded local results:

| Check | Result |
| --- | --- |
| Vitest | 61 tests passed across 7 files |
| ESLint | Passed |
| TypeScript and production build | Passed |

### Test coverage by feature

| Test suite | Tests |
| --- | --- |
| Data Grid interactions | 9 |
| Audio queue cancellation and recovery | 8 |
| Audio player lifecycle | 6 |
| Visualizer lifecycle | 3 |
| Anti-drift countdown | 11 |
| Inventory operations | 21 |
| AI failure reproductions | 3 |
| **Total** | **61** |

Run all checks:

```bash
npm test
npm run lint
npm run build
```

Run the isolated audit reproductions:

```bash
npm test -- src/features/flash-sale/ai-failure-audit.test.ts
```

Browser-dependent behavior is mocked in automated tests. Real audio
playback, visual rendering, accessibility, and memory behavior also
require browser verification.

## Pull requests

| PR | Scope |
| --- | --- |
| [#1](https://github.com/votanvu2006/24522046_lab02/pull/1) | Enterprise Data Grid |
| [#2](https://github.com/votanvu2006/24522046_lab02/pull/2) | FIFO audio queue and frequency visualizer |
| [#3](https://github.com/votanvu2006/24522046_lab02/pull/3) | Flash-sale countdown and inventory engine |
