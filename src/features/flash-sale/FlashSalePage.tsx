import { useEffect, useId, useState } from 'react'
import { createAntiDriftTimer } from './anti-drift-timer'
import { InventoryEngine } from './inventory-engine'
import { PurchaseSimulator } from './PurchaseSimulator'
import {
  flashSaleProduct,
  RESERVATION_TTL_MS,
  SALE_DURATION_MS,
} from './flash-sale-data'
import type {
  InventoryResult,
  InventorySnapshot,
  Reservation,
} from './flash-sale-contract'
import './FlashSalePage.css'

interface SaleView {
  inventory: InventorySnapshot
  reservations: Reservation[]
}

interface SaleSession {
  engine: InventoryEngine
  deadline: number
  initialView: SaleView
}

function createSession(): SaleSession {
  const deadline = Date.now() + SALE_DURATION_MS

  const engine = new InventoryEngine({
    product: flashSaleProduct,
    saleEndsAt: deadline,
    reservationTtlMs: RESERVATION_TTL_MS,
  })

  return {
    engine,
    deadline,
    initialView: {
      inventory: engine.getSnapshot(),
      reservations: [],
    },
  }
}

const currency = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
})

const statusLabels: Record<Reservation['status'], string> = {
  reserved: 'Reserved',
  'checked-out': 'Checked out',
  expired: 'Expired',
  cancelled: 'Cancelled',
}

function formatCountdown(milliseconds: number): string {
  const totalSeconds = Math.ceil(
    Math.max(0, milliseconds) / 1000,
  )
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function FlashSalePage() {
  const customerId = useId()
  const quantityId = useId()

  const [session, setSession] = useState(createSession)

  const [view, setView] = useState<SaleView>(
    () => session.initialView,
  )

  const [remainingMs, setRemainingMs] =
    useState(SALE_DURATION_MS)

  const [customer, setCustomer] = useState('customer-001')
  const [quantity, setQuantity] = useState('1')

  const [message, setMessage] = useState(
    'The demo sale is open. Reserve stock before checkout.',
  )

  useEffect(() => {
    let lastBucket = -1
    let lastVersion = -1

    const stop = createAntiDriftTimer(
      Math.max(0, session.deadline - Date.now()),
      (remaining) => {
        // Limit React UI updates to about ten per second.
        const bucket = Math.ceil(remaining / 100)

        if (bucket === lastBucket) return

        lastBucket = bucket
        setRemainingMs(remaining)

        // Reading inventory also expires overdue reservations.
        const inventory = session.engine.getSnapshot()

        if (inventory.version !== lastVersion) {
          lastVersion = inventory.version

          setView({
            inventory,
            reservations: session.engine.getReservations(),
          })
        }
      },
    )

    return stop
  }, [session])

  function refreshView() {
    setView({
      inventory: session.engine.getSnapshot(),
      reservations: session.engine.getReservations(),
    })
  }

  function showResult(
    result: InventoryResult,
    successMessage: string,
  ) {
    refreshView()

    setMessage(
      result.ok
        ? successMessage
        : `${result.code}: ${result.message}`,
    )
  }

  function reserveStock() {
    const result = session.engine.reserve({
      customerId: customer,
      quantity: Number(quantity),
      expectedVersion: view.inventory.version,
    })

    showResult(
      result,
      'Stock reserved. Checkout before the reservation expires.',
    )
  }

  function restartSale() {
    const nextSession = createSession()

    setSession(nextSession)
    setView(nextSession.initialView)
    setRemainingMs(SALE_DURATION_MS)

    setMessage(
      'A new demo sale has started. Previous reservations were cleared.',
    )
  }

  const saleEnded = remainingMs === 0
  const displayedTime = session.deadline - remainingMs

  return (
    <section
      className="overview flash-sale-page"
      aria-labelledby="flash-sale-title"
    >
      <div className="flash-sale-heading">
        <div>
          <h2 id="flash-sale-title">
            Vietnam mega-sale simulation
          </h2>

          <p>
            Reserve limited stock, then checkout before the hold
            expires.
          </p>
        </div>

        <button type="button" onClick={restartSale}>
          Restart demo sale
        </button>
      </div>

      <div className="sale-countdown">
        <span>
          {saleEnded ? 'Sale ended' : 'Sale ends in'}
        </span>

        <strong
          role="timer"
          aria-label="Time remaining in the flash sale"
        >
          {formatCountdown(remainingMs)}
        </strong>
      </div>

      <article
        className="sale-product"
        aria-labelledby="product-title"
      >
        <h3 id="product-title">{flashSaleProduct.name}</h3>

        <p className="sale-price">
          <span className="sr-only">Original price: </span>

          <del>
            {currency.format(flashSaleProduct.originalPriceVnd)}
          </del>

          <span className="sr-only">Sale price: </span>

          <strong>
            {currency.format(flashSaleProduct.salePriceVnd)}
          </strong>
        </p>

        <p>
          Fictional product and prices for this homework
          demonstration.
        </p>

        <dl className="inventory-summary">
          <div>
            <dt>Available</dt>
            <dd>{view.inventory.available}</dd>
          </div>

          <div>
            <dt>Reserved</dt>
            <dd>{view.inventory.reserved}</dd>
          </div>

          <div>
            <dt>Sold</dt>
            <dd>{view.inventory.sold}</dd>
          </div>

          <div>
            <dt>Version</dt>
            <dd>{view.inventory.version}</dd>
          </div>
        </dl>

        <p className="inventory-invariant">
          Stock balance: {view.inventory.available} available +{' '}
          {view.inventory.reserved} reserved +{' '}
          {view.inventory.sold} sold ={' '}
          {view.inventory.totalStock} total
        </p>
      </article>

      <form
        className="reservation-form"
        onSubmit={(event) => {
          event.preventDefault()
          reserveStock()
        }}
      >
        <div>
          <label htmlFor={customerId}>Customer ID</label>

          <input
            id={customerId}
            value={customer}
            required
            maxLength={80}
            onChange={(event) => {
              setCustomer(event.target.value)
            }}
          />
        </div>

        <div>
          <label htmlFor={quantityId}>Quantity</label>

          <input
            id={quantityId}
            type="number"
            min={1}
            max={flashSaleProduct.totalStock}
            step={1}
            required
            value={quantity}
            onChange={(event) => {
              setQuantity(event.target.value)
            }}
          />
        </div>

        <button
          type="submit"
          disabled={
            saleEnded || view.inventory.available === 0
          }
        >
          Reserve stock
        </button>
      </form>

      <p>
        Holds last up to {RESERVATION_TTL_MS / 1000} seconds
        and never extend beyond the end of the sale. Checkout is
        simulated; no payment is processed.
      </p>

      <p className="sale-message" role="status">
        {message}
      </p>

      <PurchaseSimulator
        key={session.deadline}
        engine={session.engine}
        onInventoryChange={refreshView}
      />

      <section aria-labelledby="reservation-title">
        <h3 id="reservation-title">Reservations</h3>

        {view.reservations.length === 0 ? (
          <p>No reservations yet.</p>
        ) : (
          <ol className="reservation-list">
            {view.reservations.map((reservation) => (
              <li
                key={reservation.id}
                className="reservation-card"
              >
                <div className="reservation-details">
                  <strong>
                    {reservation.customerId}
                  </strong>

                  <span>
                    Reservation: {reservation.id}
                  </span>

                  <span>
                    Quantity: {reservation.quantity}
                  </span>

                  <span>
                    Status:{' '}
                    {statusLabels[reservation.status]}
                  </span>

                  {reservation.status === 'reserved' && (
                    <span>
                      Hold remaining:{' '}
                      {formatCountdown(
                        reservation.expiresAt - displayedTime,
                      )}
                    </span>
                  )}
                </div>

                {reservation.status === 'reserved' && (
                  <div className="reservation-actions">
                    <button
                      type="button"
                      aria-label={`Checkout reservation ${reservation.id}`}
                      onClick={() => {
                        showResult(
                          session.engine.checkout(
                            reservation.id,
                          ),
                          'Checkout completed. Reserved stock moved to sold.',
                        )
                      }}
                    >
                      Checkout
                    </button>

                    <button
                      type="button"
                      aria-label={`Cancel reservation ${reservation.id}`}
                      onClick={() => {
                        showResult(
                          session.engine.cancel(
                            reservation.id,
                          ),
                          'Reservation cancelled. Stock returned to available.',
                        )
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <p className="sale-scope">
        This simulation coordinates requests within one browser
        instance. Shared inventory across real customers requires
        server-side concurrency control.
      </p>
    </section>
  )
}