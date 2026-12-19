import { useEffect, useRef, useState } from 'react'
import type { InventoryEngine } from './inventory-engine'
import type { InventoryResult } from './flash-sale-contract'

type SimulationMode = 'shared' | 'fresh'

interface PurchaseSimulatorProps {
  engine: InventoryEngine
  onInventoryChange: () => void
}

interface SimulationSummary {
  mode: SimulationMode
  attempted: number
  succeeded: number
  conflicts: number
  outOfStock: number
  otherFailures: number
}

function waitForArrival(
  delayMs: number,
  signal: AbortSignal,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false)
      return
    }

    const timeoutId = window.setTimeout(() => {
      signal.removeEventListener('abort', handleAbort)
      resolve(true)
    }, delayMs)

    function handleAbort() {
      window.clearTimeout(timeoutId)
      signal.removeEventListener('abort', handleAbort)
      resolve(false)
    }

    signal.addEventListener('abort', handleAbort, {
      once: true,
    })
  })
}

export function PurchaseSimulator({
  engine,
  onInventoryChange,
}: PurchaseSimulatorProps) {
  const activeRun = useRef<AbortController | null>(null)

  const [running, setRunning] = useState(false)
  const [summary, setSummary] =
    useState<SimulationSummary | null>(null)
  const [message, setMessage] = useState(
    'Run a simulation to compare inventory version strategies.',
  )

  useEffect(() => {
    return () => {
      activeRun.current?.abort()
      activeRun.current = null
    }
  }, [])

  async function runSimulation(mode: SimulationMode) {
    // Use a ref as well as UI state to prevent overlapping runs.
    if (activeRun.current) return

    const controller = new AbortController()
    activeRun.current = controller

    setRunning(true)
    setSummary(null)
    setMessage('Submitting 50 simulated purchase requests…')

    try {
      const initialVersion = engine.getSnapshot().version
      const runId = crypto.randomUUID()
      const requestCount = 50

      const results = await Promise.all(
        Array.from(
          { length: requestCount },
          async (_, index): Promise<InventoryResult | null> => {
            // Reproducible staggered arrivals, not a network benchmark.
            const arrived = await waitForArrival(
              100 + (index % 10) * 30,
              controller.signal,
            )

            if (!arrived || controller.signal.aborted) {
              return null
            }

            const expectedVersion =
              mode === 'shared'
                ? initialVersion
                : engine.getSnapshot().version

            return engine.reserve({
              customerId: `sim-${runId.slice(0, 8)}-${index + 1}`,
              quantity: 1,
              expectedVersion,
            })
          },
        ),
      )

      if (
        controller.signal.aborted ||
        activeRun.current !== controller
      ) {
        return
      }

      const completed = results.filter(
        (result): result is InventoryResult => result !== null,
      )

      const nextSummary: SimulationSummary = {
        mode,
        attempted: completed.length,
        succeeded: 0,
        conflicts: 0,
        outOfStock: 0,
        otherFailures: 0,
      }

      for (const result of completed) {
        if (result.ok) {
          nextSummary.succeeded += 1
        } else if (result.code === 'VERSION_CONFLICT') {
          nextSummary.conflicts += 1
        } else if (result.code === 'OUT_OF_STOCK') {
          nextSummary.outOfStock += 1
        } else {
          nextSummary.otherFailures += 1
        }
      }

      setSummary(nextSummary)
      onInventoryChange()

      setMessage(
        `Simulation finished: ${nextSummary.succeeded} successful reservations out of ${nextSummary.attempted} requests.`,
      )
    } catch (error: unknown) {
      if (
        !controller.signal.aborted &&
        activeRun.current === controller
      ) {
        onInventoryChange()

        setMessage(
          error instanceof Error
            ? error.message
            : 'The simulation failed.',
        )
      }
    } finally {
      if (activeRun.current === controller) {
        activeRun.current = null
        setRunning(false)
      }
    }
  }

  return (
    <section
      className="purchase-simulator"
      aria-labelledby="simulator-title"
    >
      <h3 id="simulator-title">Competing purchase requests</h3>

      <p>
        Submit 50 requests for one item each. Each successful request
        creates a real reservation in this demo inventory.
      </p>

      <div className="simulation-actions">
        <button
          type="button"
          disabled={running}
          onClick={() => {
            void runSimulation('shared')
          }}
        >
          Run 50 requests · shared snapshot
        </button>

        <button
          type="button"
          disabled={running}
          onClick={() => {
            void runSimulation('fresh')
          }}
        >
          Run 50 requests · fresh snapshot
        </button>
      </div>

      <p role="status">{message}</p>

      {summary && (
        <dl className="simulation-results">
          <div>
            <dt>Strategy</dt>
            <dd>
              {summary.mode === 'shared'
                ? 'Shared snapshot'
                : 'Fresh snapshot'}
            </dd>
          </div>

          <div>
            <dt>Requests</dt>
            <dd>{summary.attempted}</dd>
          </div>

          <div>
            <dt>Reserved successfully</dt>
            <dd>{summary.succeeded}</dd>
          </div>

          <div>
            <dt>Version conflicts</dt>
            <dd>{summary.conflicts}</dd>
          </div>

          <div>
            <dt>Out of stock</dt>
            <dd>{summary.outOfStock}</dd>
          </div>

          <div>
            <dt>Other failures</dt>
            <dd>{summary.otherFailures}</dd>
          </div>
        </dl>
      )}

      <p className="sale-scope">
        Restart the demo sale before comparing strategies under the
        same initial stock. Fresh-snapshot requests read the latest
        version at execution time; this is not an automatic retry.
      </p>
    </section>
  )
}