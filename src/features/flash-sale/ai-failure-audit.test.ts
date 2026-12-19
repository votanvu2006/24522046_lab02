import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { createAntiDriftTimer } from './anti-drift-timer'
import { InventoryEngine } from './inventory-engine'
import { flashSaleProduct } from './flash-sale-data'

function createEngine(stock: number) {
  let id = 0

  return new InventoryEngine({
    product: {
      ...flashSaleProduct,
      totalStock: stock,
    },
    saleEndsAt: 1_060_000,
    reservationTtlMs: 30_000,
    now: () => 1_000_000,
    createReservationId: () => {
      id += 1
      return `audit-${id}`
    },
  })
}

describe('AI failure audit reproductions', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('demonstrates callback-count drift versus a deadline-based timer', () => {
    // Intentionally faulty AI-generated candidate:
    // assume every callback means exactly one second elapsed.
    let candidateRemaining = 5_000

    function candidateTick() {
      candidateRemaining = Math.max(
        0,
        candidateRemaining - 1_000,
      )
    }

    let now = 1_000_000
    let scheduledFrame: FrameRequestCallback | undefined

    vi.spyOn(Date, 'now').mockImplementation(() => now)

    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((callback: FrameRequestCallback) => {
        scheduledFrame = callback
        return 1
      }),
    )

    vi.stubGlobal('cancelAnimationFrame', vi.fn())

    const onTick = vi.fn()
    const stop = createAntiDriftTimer(5_000, onTick)

    // Three real seconds pass, but only one callback is delivered.
    now += 3_000
    candidateTick()

    const callback = scheduledFrame

    if (!callback) {
      throw new Error('Expected a scheduled timer callback.')
    }

    callback(performance.now())

    expect(candidateRemaining).toBe(4_000)
    expect(onTick).toHaveBeenLastCalledWith(2_000)

    stop()
  })

  it('demonstrates overselling when an await separates stock check and update', async () => {
    // Intentionally faulty AI-generated candidate:
    // check stock, yield, then commit without revalidation.
    let candidateAvailable = 1

    async function candidateReserve(): Promise<boolean> {
      if (candidateAvailable < 1) return false

      await Promise.resolve()

      candidateAvailable -= 1
      return true
    }

    const candidateResults = await Promise.all([
      candidateReserve(),
      candidateReserve(),
    ])

    expect(candidateResults).toEqual([true, true])
    expect(candidateAvailable).toBe(-1)

    // Corrected implementation: version check and commit are synchronous.
    const engine = createEngine(1)
    const version = engine.getSnapshot().version

    const correctedResults = await Promise.all([
      Promise.resolve().then(() =>
        engine.reserve({
          customerId: 'customer-a',
          quantity: 1,
          expectedVersion: version,
        }),
      ),
      Promise.resolve().then(() =>
        engine.reserve({
          customerId: 'customer-b',
          quantity: 1,
          expectedVersion: version,
        }),
      ),
    ])

    expect(
      correctedResults.filter((result) => result.ok),
    ).toHaveLength(1)

    expect(
      correctedResults.filter(
        (result) =>
          !result.ok && result.code === 'VERSION_CONFLICT',
      ),
    ).toHaveLength(1)

    expect(engine.getSnapshot()).toMatchObject({
      available: 0,
      reserved: 1,
      sold: 0,
    })
  })

  it('demonstrates duplicate checkout without a state-transition guard', () => {
    // Intentionally faulty AI-generated candidate:
    // apply checkout arithmetic without checking reservation status.
    const candidateStock = {
      available: 8,
      reserved: 2,
      sold: 0,
    }

    function candidateCheckout() {
      candidateStock.reserved -= 2
      candidateStock.sold += 2
    }

    candidateCheckout()
    candidateCheckout()

    expect(candidateStock.reserved).toBe(-2)
    expect(candidateStock.sold).toBe(4)

    // Corrected implementation rejects the second transition.
    const engine = createEngine(10)

    const reservation = engine.reserve({
      customerId: 'customer-a',
      quantity: 2,
      expectedVersion: 0,
    })

    if (!reservation.ok) {
      throw new Error('Expected a successful reservation.')
    }

    expect(
      engine.checkout(reservation.reservation.id),
    ).toMatchObject({
      ok: true,
    })

    expect(
      engine.checkout(reservation.reservation.id),
    ).toMatchObject({
      ok: false,
      code: 'INVALID_TRANSITION',
    })

    expect(engine.getSnapshot()).toMatchObject({
      available: 8,
      reserved: 0,
      sold: 2,
    })
  })
})