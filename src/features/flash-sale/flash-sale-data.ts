import type { FlashSaleProduct } from './flash-sale-contract'

export const flashSaleProduct: FlashSaleProduct = {
  id: 'headphones-001',
  name: 'Wireless Headphones — Demo Edition',
  originalPriceVnd: 1_290_000,
  salePriceVnd: 599_000,
  totalStock: 10,
}

export const SALE_DURATION_MS = 5 * 60 * 1000
export const RESERVATION_TTL_MS = 30 * 1000