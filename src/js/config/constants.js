export const STORAGE_KEYS = Object.freeze({
  products: 'stockflow:products',
  orders: 'stockflow:orders',
  stockLog: 'stockflow:stock-log',
  activity: 'stockflow:activity',
  seeded: 'stockflow:seeded',
  demoOrders: 'stockflow:demo-orders',
  theme: 'stockflow:theme',
});

export const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  PROCESSING: 'processing',
  SHIPPED: 'shipped',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

// Ekhane na thaka transition mane NOT allowed.
// Decision: completed ar cancelled terminal state. README-te eta document korba.
export const STATUS_TRANSITIONS = Object.freeze({
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
});

export const STOCK_LOG_TYPE = Object.freeze({
  INITIAL: 'initial',
  INCREASE: 'increase',
  DECREASE: 'decrease',
  ORDER: 'order',
  CANCEL: 'cancel',
});

export const ACTIVITY_TYPE = Object.freeze({
  SYSTEM: 'system',
  PRODUCT_CREATED: 'product_created',
  PRODUCT_UPDATED: 'product_updated',
  PRODUCT_DELETED: 'product_deleted',
  STOCK_ADJUSTED: 'stock_adjusted',
  ORDER_CREATED: 'order_created',
  ORDER_STATUS_CHANGED: 'order_status_changed',
  ORDER_CANCELLED: 'order_cancelled',
});

export const CATEGORIES = Object.freeze([
  'Electronics',
  'Apparel',
  'Home & Kitchen',
  'Stationery',
  'Sports',
]);