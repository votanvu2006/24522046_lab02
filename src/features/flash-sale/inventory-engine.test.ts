import { describe, expect, it } from 'vitest'
import { InventoryEngine } from './inventory-engine'
import type {
  InventoryResult,
  InventorySnapshot,
} from './flash-sale-contract'
import { flashSaleProduct } from './flash-sale-data'

function createHarness(
  stock = 10,
  saleDurationMs = 60_000,
  reservationTtlMs = 10_000,
) {
  let time = 1_000_000
  let nextId = 0

  const engine = new InventoryEngine({
    product: {
      ...flashSaleProduct,
      totalStock: stock,
    },
    saleEndsAt: time + saleDurationMs,
    reservationTtlMs,
    now: () => time,
    createReservationId: () => {
      nextId += 1
      return `reservation-${nextId}`
    },
  })

  return {
    engine,
    advance(milliseconds: number) {
      time += milliseconds
    },
  }
}

function reservationId(result: InventoryResult): string {
  if (!result.ok) {
    throw new Error(`Expected success, received ${result.code}.`)
  }

  return result.reservation.id
}

function expectValidStock(snapshot: InventorySnapshot) {
  expect(snapshot.available).toBeGreaterThanOrEqual(0)
  expect(snapshot.reserved).toBeGreaterThanOrEqual(0)
  expect(snapshot.sold).toBeGreaterThanOrEqual(0)

  expect(
    snapshot.available + snapshot.reserved + snapshot.sold,
  ).toBe(snapshot.totalStock)
}

describe('InventoryEngine', () => {
  it('initializes stock and reserves a requested quantity', () => {
    const { engine } = createHarness()

    expect(engine.getSnapshot()).toMatchObject({
      totalStock: 10,
      available: 10,
      reserved: 0,
      sold: 0,
      version: 0,
    })

    const result = engine.reserve({
      customerId: 'customer-a',
      quantity: 2,
      expectedVersion: 0,
    })

    expect(result).toMatchObject({
      ok: true,
      reservation: {
        customerId: 'customer-a',
        quantity: 2,
        status: 'reserved',
      },
      inventory: {
        available: 8,
        reserved: 2,
        sold: 0,
        version: 1,
      },
    })

    expectValidStock(engine.getSnapshot())
  })

  it('allows only one competing request to commit against the same version', async () => {
    const { engine } = createHarness()
    const version = engine.getSnapshot().version

    // Submit separate microtasks that all use the same snapshot.
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        Promise.resolve().then(() =>
          engine.reserve({
            customerId: `customer-${index}`,
            quantity: 1,
            expectedVersion: version,
          }),
        ),
      ),
    )

    expect(results.filter((result) => result.ok)).toHaveLength(1)

    expect(
      results.filter(
        (result) =>
          !result.ok && result.code === 'VERSION_CONFLICT',
      ),
    ).toHaveLength(19)

    expect(engine.getSnapshot()).toMatchObject({
      available: 9,
      reserved: 1,
      version: 1,
    })

    expectValidStock(engine.getSnapshot())
  })

  it('permits a retry after reading the latest version', () => {
    const { engine } = createHarness()

    engine.reserve({
      customerId: 'customer-a',
      quantity: 1,
      expectedVersion: 0,
    })

    expect(
      engine.reserve({
        customerId: 'customer-b',
        quantity: 1,
        expectedVersion: 0,
      }),
    ).toMatchObject({
      ok: false,
      code: 'VERSION_CONFLICT',
    })

    const snapshot = engine.getSnapshot()

    expect(
      engine.reserve({
        customerId: 'customer-b',
        quantity: 1,
        expectedVersion: snapshot.version,
      }),
    ).toMatchObject({
      ok: true,
      inventory: {
        available: 8,
        reserved: 2,
      },
    })
  })

  it('rejects quantities above available stock without changing it', () => {
    const { engine } = createHarness(2)
    const before = engine.getSnapshot()

    expect(
      engine.reserve({
        customerId: 'customer-a',
        quantity: 3,
        expectedVersion: before.version,
      }),
    ).toMatchObject({
      ok: false,
      code: 'OUT_OF_STOCK',
    })

    expect(engine.getSnapshot()).toEqual(before)
  })

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid quantity %s without changing stock',
    (quantity) => {
      const { engine } = createHarness()
      const before = engine.getSnapshot()

      expect(
        engine.reserve({
          customerId: 'customer-a',
          quantity,
          expectedVersion: 0,
        }),
      ).toMatchObject({
        ok: false,
        code: 'INVALID_REQUEST',
      })

      expect(engine.getSnapshot()).toEqual(before)
    },
  )

  it('rejects empty customers and invalid versions', () => {
    const { engine } = createHarness()

    expect(
      engine.reserve({
        customerId: '   ',
        quantity: 1,
        expectedVersion: 0,
      }),
    ).toMatchObject({
      ok: false,
      code: 'INVALID_REQUEST',
    })

    for (const expectedVersion of [-1, 0.5, Number.NaN]) {
      expect(
        engine.reserve({
          customerId: 'customer-a',
          quantity: 1,
          expectedVersion,
        }),
      ).toMatchObject({
        ok: false,
        code: 'INVALID_REQUEST',
      })
    }

    expect(engine.getSnapshot().version).toBe(0)
  })

  it('checks out a reservation only once', () => {
    const { engine } = createHarness()

    const id = reservationId(
      engine.reserve({
        customerId: 'customer-a',
        quantity: 2,
        expectedVersion: 0,
      }),
    )

    expect(engine.checkout(id)).toMatchObject({
      ok: true,
      reservation: {
        status: 'checked-out',
      },
      inventory: {
        available: 8,
        reserved: 0,
        sold: 2,
        version: 2,
      },
    })

    const completed = engine.getSnapshot()

    expect(engine.checkout(id)).toMatchObject({
      ok: false,
      code: 'INVALID_TRANSITION',
    })

    expect(engine.cancel(id)).toMatchObject({
      ok: false,
      code: 'INVALID_TRANSITION',
    })

    expect(engine.getSnapshot()).toEqual(completed)
    expectValidStock(completed)
  })

  it('cancels a reservation and releases its stock only once', () => {
    const { engine } = createHarness()

    const id = reservationId(
      engine.reserve({
        customerId: 'customer-a',
        quantity: 3,
        expectedVersion: 0,
      }),
    )

    expect(engine.cancel(id)).toMatchObject({
      ok: true,
      reservation: {
        status: 'cancelled',
      },
      inventory: {
        available: 10,
        reserved: 0,
        sold: 0,
      },
    })

    const cancelled = engine.getSnapshot()

    expect(engine.cancel(id)).toMatchObject({
      ok: false,
      code: 'INVALID_TRANSITION',
    })

    expect(engine.checkout(id)).toMatchObject({
      ok: false,
      code: 'INVALID_TRANSITION',
    })

    expect(engine.getSnapshot()).toEqual(cancelled)
    expectValidStock(cancelled)
  })

  it('expires at the exact deadline and does not release stock twice', () => {
    const { engine, advance } = createHarness()

    const id = reservationId(
      engine.reserve({
        customerId: 'customer-a',
        quantity: 2,
        expectedVersion: 0,
      }),
    )

    advance(9_999)

    expect(engine.getReservation(id)?.status).toBe('reserved')

    advance(1)

    expect(engine.expireReservations()).toBe(1)
    expect(engine.expireReservations()).toBe(0)
    expect(engine.getReservation(id)?.status).toBe('expired')

    expect(engine.getSnapshot()).toMatchObject({
      available: 10,
      reserved: 0,
      sold: 0,
      version: 2,
    })

    expectValidStock(engine.getSnapshot())
  })

  it('rejects expired checkout without relying on a UI timer', () => {
    const { engine, advance } = createHarness()

    const id = reservationId(
      engine.reserve({
        customerId: 'customer-a',
        quantity: 2,
        expectedVersion: 0,
      }),
    )

    advance(20_000)

    // No getter or expiry sweep is called before checkout.
    expect(engine.checkout(id)).toMatchObject({
      ok: false,
      code: 'RESERVATION_EXPIRED',
    })

    expect(engine.cancel(id)).toMatchObject({
      ok: false,
      code: 'RESERVATION_EXPIRED',
    })

    expect(engine.getSnapshot()).toMatchObject({
      available: 10,
      reserved: 0,
      sold: 0,
    })
  })

  it('changes the version when expiry releases stock', () => {
    const { engine, advance } = createHarness()

    engine.reserve({
      customerId: 'customer-a',
      quantity: 1,
      expectedVersion: 0,
    })

    const staleVersion = engine.getSnapshot().version

    advance(10_000)

    expect(
      engine.reserve({
        customerId: 'customer-b',
        quantity: 1,
        expectedVersion: staleVersion,
      }),
    ).toMatchObject({
      ok: false,
      code: 'VERSION_CONFLICT',
    })

    const freshSnapshot = engine.getSnapshot()

    expect(
      engine.reserve({
        customerId: 'customer-b',
        quantity: 1,
        expectedVersion: freshSnapshot.version,
      }),
    ).toMatchObject({
      ok: true,
    })

    expectValidStock(engine.getSnapshot())
  })

  it('caps reservation expiry at sale end and rejects new reservations afterward', () => {
    const { engine, advance } = createHarness(
      10,
      5_000,
      30_000,
    )

    const result = engine.reserve({
      customerId: 'customer-a',
      quantity: 1,
      expectedVersion: 0,
    })

    const id = reservationId(result)

    expect(engine.getReservation(id)).toMatchObject({
      createdAt: 1_000_000,
      expiresAt: 1_005_000,
    })

    advance(5_000)

    expect(engine.checkout(id)).toMatchObject({
      ok: false,
      code: 'RESERVATION_EXPIRED',
    })

    expect(
      engine.reserve({
        customerId: 'customer-b',
        quantity: 1,
        expectedVersion: engine.getSnapshot().version,
      }),
    ).toMatchObject({
      ok: false,
      code: 'SALE_ENDED',
    })

    expectValidStock(engine.getSnapshot())
  })

  it('returns a clear failure for unknown reservations', () => {
    const { engine } = createHarness()
    const before = engine.getSnapshot()

    expect(engine.checkout('missing')).toMatchObject({
      ok: false,
      code: 'RESERVATION_NOT_FOUND',
    })

    expect(engine.cancel('missing')).toMatchObject({
      ok: false,
      code: 'RESERVATION_NOT_FOUND',
    })

    expect(engine.getSnapshot()).toEqual(before)
  })

  it('protects internal state from mutations to returned objects', () => {
    const { engine } = createHarness()

    const result = engine.reserve({
      customerId: 'customer-a',
      quantity: 2,
      expectedVersion: 0,
    })

    const id = reservationId(result)

    if (!result.ok) {
      throw new Error('Expected a successful reservation.')
    }

    result.inventory.available = 999
    result.reservation.quantity = 999

    const snapshot = engine.getSnapshot()
    snapshot.available = 888

    const reservation = engine.getReservation(id)

    if (!reservation) {
      throw new Error('Expected a stored reservation.')
    }

    reservation.status = 'cancelled'

    const list = engine.getReservations()
    list.length = 0

    expect(engine.getSnapshot().available).toBe(8)

    expect(engine.getReservation(id)).toMatchObject({
      quantity: 2,
      status: 'reserved',
    })

    expect(engine.getReservations()).toHaveLength(1)
  })

  it('rejects duplicate reservation IDs without consuming stock', () => {
    const engine = new InventoryEngine({
      product: flashSaleProduct,
      saleEndsAt: 1_060_000,
      reservationTtlMs: 10_000,
      now: () => 1_000_000,
      createReservationId: () => 'duplicate-id',
    })

    engine.reserve({
      customerId: 'customer-a',
      quantity: 1,
      expectedVersion: 0,
    })

    const before = engine.getSnapshot()

    expect(
      engine.reserve({
        customerId: 'customer-b',
        quantity: 1,
        expectedVersion: before.version,
      }),
    ).toMatchObject({
      ok: false,
      code: 'INVALID_REQUEST',
    })

    expect(engine.getSnapshot()).toEqual(before)
  })

  it('preserves stock across competing checkout and cancellation', async () => {
    const { engine } = createHarness()

    const id = reservationId(
      engine.reserve({
        customerId: 'customer-a',
        quantity: 2,
        expectedVersion: 0,
      }),
    )

    const results = await Promise.all([
      Promise.resolve().then(() => engine.checkout(id)),
      Promise.resolve().then(() => engine.cancel(id)),
      Promise.resolve().then(() => engine.checkout(id)),
    ])

    expect(results.filter((result) => result.ok)).toHaveLength(1)

    expect(engine.getSnapshot()).toMatchObject({
      available: 8,
      reserved: 0,
      sold: 2,
    })

    expectValidStock(engine.getSnapshot())
  })

  it('never oversells when requests read fresh versions', async () => {
    const { engine } = createHarness(3)

    const results = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        Promise.resolve().then(() =>
          engine.reserve({
            customerId: `customer-${index}`,
            quantity: 1,
            expectedVersion: engine.getSnapshot().version,
          }),
        ),
      ),
    )

    expect(results.filter((result) => result.ok)).toHaveLength(3)

    expect(
      results.filter(
        (result) => !result.ok && result.code === 'OUT_OF_STOCK',
      ),
    ).toHaveLength(17)

    expect(engine.getSnapshot()).toMatchObject({
      available: 0,
      reserved: 3,
      sold: 0,
    })

    expectValidStock(engine.getSnapshot())
  })
})