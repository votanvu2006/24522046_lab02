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
    this.expireReservations()

    return { ...this.inventory }
  }

  getReservation(id: string): Reservation | undefined {
    this.expireReservations()

    const reservation = this.reservations.get(id)

    return reservation ? { ...reservation } : undefined
  }

  getReservations(): Reservation[] {
    this.expireReservations()

    return Array.from(
      this.reservations.values(),
      (reservation) => ({ ...reservation }),
    )
  }

  expireReservations(): number {
    return this.expireAt(this.readTime())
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

    const currentTime = this.readTime()

    // Release expired stock before checking the caller's version.
    this.expireAt(currentTime)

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

    // No asynchronous boundary between validation and commit.
    this.reservations.set(id, reservation)

    this.inventory = {
      ...this.inventory,
      available: this.inventory.available - request.quantity,
      reserved: this.inventory.reserved + request.quantity,
      version: this.inventory.version + 1,
    }

    return this.success(reservation)
  }

  checkout(reservationId: string): InventoryResult {
    this.expireAt(this.readTime())

    const reservation = this.reservations.get(reservationId)

    if (!reservation) {
      return failure(
        'RESERVATION_NOT_FOUND',
        'The reservation does not exist.',
      )
    }

    if (reservation.status === 'expired') {
      return failure(
        'RESERVATION_EXPIRED',
        'The reservation has expired. Reserve stock again.',
      )
    }

    if (reservation.status !== 'reserved') {
      return failure(
        'INVALID_TRANSITION',
        'Only an active reservation can be checked out.',
      )
    }

    const completed: Reservation = {
      ...reservation,
      status: 'checked-out',
    }

    this.reservations.set(reservationId, completed)

    this.inventory = {
      ...this.inventory,
      reserved: this.inventory.reserved - reservation.quantity,
      sold: this.inventory.sold + reservation.quantity,
      version: this.inventory.version + 1,
    }

    return this.success(completed)
  }

  cancel(reservationId: string): InventoryResult {
    this.expireAt(this.readTime())

    const reservation = this.reservations.get(reservationId)

    if (!reservation) {
      return failure(
        'RESERVATION_NOT_FOUND',
        'The reservation does not exist.',
      )
    }

    if (reservation.status === 'expired') {
      return failure(
        'RESERVATION_EXPIRED',
        'The reservation has already expired.',
      )
    }

    if (reservation.status !== 'reserved') {
      return failure(
        'INVALID_TRANSITION',
        'Only an active reservation can be cancelled.',
      )
    }

    const cancelled: Reservation = {
      ...reservation,
      status: 'cancelled',
    }

    this.reservations.set(reservationId, cancelled)

    this.inventory = {
      ...this.inventory,
      available: this.inventory.available + reservation.quantity,
      reserved: this.inventory.reserved - reservation.quantity,
      version: this.inventory.version + 1,
    }

    return this.success(cancelled)
  }

  private readTime(): number {
    const currentTime = this.now()

    if (!Number.isSafeInteger(currentTime)) {
      throw new RangeError(
        'The clock must return a safe integer timestamp.',
      )
    }

    return currentTime
  }

  private expireAt(currentTime: number): number {
    let expiredCount = 0

    for (const [id, reservation] of this.reservations) {
      if (
        reservation.status !== 'reserved' ||
        currentTime < reservation.expiresAt
      ) {
        continue
      }

      this.reservations.set(id, {
        ...reservation,
        status: 'expired',
      })

      this.inventory = {
        ...this.inventory,
        available: this.inventory.available + reservation.quantity,
        reserved: this.inventory.reserved - reservation.quantity,
        version: this.inventory.version + 1,
      }

      expiredCount += 1
    }

    return expiredCount
  }

  private success(reservation: Reservation): InventoryResult {
    return {
      ok: true,
      reservation: { ...reservation },
      inventory: { ...this.inventory },
    }
  }
}