import type {
  InventoryEngineOptions,
  InventoryErrorCode,
  InventoryFailure,
  InventoryResult,
  InventorySnapshot,
  Reservation,
  ReserveRequest,
} from './flash-sale-contract'

function failure(
  code: InventoryErrorCode,
  message: string,
): InventoryFailure {
  return {
    ok: false,
    code,
    message,
  }
}

export class InventoryEngine {
  private inventory: InventorySnapshot
  private reservations = new Map<string, Reservation>()

  private readonly saleEndsAt: number
  private readonly reservationTtlMs: number
  private readonly now: () => number
  private readonly createReservationId: () => string

  constructor(options: InventoryEngineOptions) {
    const {
      product,
      saleEndsAt,
      reservationTtlMs,
    } = options

    if (!product.id.trim()) {
      throw new RangeError('A product ID is required.')
    }

    if (
      !Number.isSafeInteger(product.totalStock) ||
      product.totalStock < 0
    ) {
      throw new RangeError(
        'Total stock must be a non-negative safe integer.',
      )
    }

    if (!Number.isSafeInteger(saleEndsAt)) {
      throw new RangeError(
        'The sale deadline must be a safe integer timestamp.',
      )
    }

    if (
      !Number.isSafeInteger(reservationTtlMs) ||
      reservationTtlMs <= 0
    ) {
      throw new RangeError(
        'Reservation TTL must be a positive safe integer.',
      )
    }

    this.inventory = {
      productId: product.id,
      totalStock: product.totalStock,
      available: product.totalStock,
      reserved: 0,
      sold: 0,
      version: 0,
    }

    this.saleEndsAt = saleEndsAt
    this.reservationTtlMs = reservationTtlMs
    this.now = options.now ?? Date.now
    this.createReservationId =
      options.createReservationId ?? (() => crypto.randomUUID())
  }

  getSnapshot(): InventorySnapshot {
    // Return a copy so consumers cannot modify internal stock.
    return { ...this.inventory }
  }

  getReservation(id: string): Reservation | undefined {
    const reservation = this.reservations.get(id)

    return reservation ? { ...reservation } : undefined
  }

  getReservations(): Reservation[] {
    return Array.from(
      this.reservations.values(),
      (reservation) => ({ ...reservation }),
    )
  }

  reserve(request: ReserveRequest): InventoryResult {
    if (
      !request.customerId.trim() ||
      !Number.isSafeInteger(request.quantity) ||
      request.quantity <= 0 ||
      !Number.isSafeInteger(request.expectedVersion) ||
      request.expectedVersion < 0
    ) {
      return failure(
        'INVALID_REQUEST',
        'Provide a customer, positive integer quantity, and valid version.',
      )
    }

    const currentTime = this.now()

    if (!Number.isSafeInteger(currentTime)) {
      throw new RangeError(
        'The clock must return a safe integer timestamp.',
      )
    }

    if (currentTime >= this.saleEndsAt) {
      return failure(
        'SALE_ENDED',
        'The flash sale has ended.',
      )
    }

    if (request.expectedVersion !== this.inventory.version) {
      return failure(
        'VERSION_CONFLICT',
        'Inventory changed. Refresh the snapshot before retrying.',
      )
    }

    if (request.quantity > this.inventory.available) {
      return failure(
        'OUT_OF_STOCK',
        'There is not enough available stock.',
      )
    }

    const id = this.createReservationId()

    if (!id.trim() || this.reservations.has(id)) {
      return failure(
        'INVALID_REQUEST',
        'The reservation ID must be non-empty and unique.',
      )
    }

    const reservation: Reservation = {
      id,
      productId: this.inventory.productId,
      customerId: request.customerId.trim(),
      quantity: request.quantity,
      status: 'reserved',
      createdAt: currentTime,
      expiresAt:
        currentTime +
        Math.min(
          this.reservationTtlMs,
          this.saleEndsAt - currentTime,
        ),
    }

    // No asynchronous boundary between version validation and commit.
    this.reservations.set(id, reservation)

    this.inventory = {
      ...this.inventory,
      available: this.inventory.available - request.quantity,
      reserved: this.inventory.reserved + request.quantity,
      version: this.inventory.version + 1,
    }

    return {
      ok: true,
      reservation: { ...reservation },
      inventory: this.getSnapshot(),
    }
  }
}