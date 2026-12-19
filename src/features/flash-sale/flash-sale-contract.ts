export interface FlashSaleProduct {
  id: string
  name: string
  originalPriceVnd: number
  salePriceVnd: number
  totalStock: number
}

export interface InventorySnapshot {
  productId: string
  totalStock: number
  available: number
  reserved: number
  sold: number
  version: number
}

export type ReservationStatus =
  | 'reserved'
  | 'checked-out'
  | 'expired'
  | 'cancelled'

export interface Reservation {
  id: string
  productId: string
  customerId: string
  quantity: number
  status: ReservationStatus
  createdAt: number
  expiresAt: number
}

export interface ReserveRequest {
  customerId: string
  quantity: number
  expectedVersion: number
}

export type InventoryErrorCode =
  | 'INVALID_REQUEST'
  | 'VERSION_CONFLICT'
  | 'OUT_OF_STOCK'
  | 'RESERVATION_NOT_FOUND'
  | 'RESERVATION_EXPIRED'
  | 'INVALID_TRANSITION'
  | 'SALE_ENDED'

export interface InventoryFailure {
  ok: false
  code: InventoryErrorCode
  message: string
}

export interface InventorySuccess {
  ok: true
  reservation: Reservation
  inventory: InventorySnapshot
}

export type InventoryResult =
  | InventorySuccess
  | InventoryFailure

export interface InventoryEngineOptions {
  product: FlashSaleProduct
  saleEndsAt: number
  reservationTtlMs: number
  now?: () => number
  createReservationId?: () => string
}