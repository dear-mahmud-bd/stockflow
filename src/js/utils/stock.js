export const STOCK_STATUS = Object.freeze({ OK: 'ok', LOW: 'low', OUT: 'out' });

// Rule: stock 0 => out of stock | stock <= threshold => low stock | otherwise ok
export function getStockStatus(product) {
  if (product.stock <= 0) return STOCK_STATUS.OUT;
  if (product.stock <= product.lowStockThreshold) return STOCK_STATUS.LOW;
  return STOCK_STATUS.OK;
}

export const STOCK_STATUS_META = Object.freeze({
  ok: { label: 'In stock', badge: 'success' },
  low: { label: 'Low stock', badge: 'warning' },
  out: { label: 'Out of stock', badge: 'danger' },
});