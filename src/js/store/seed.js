import { ACTIVITY_TYPE, STOCK_LOG_TYPE, STORAGE_KEYS } from '../config/constants.js';
import { storage } from './storage.js';
import { uid } from '../utils/id.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (n) => new Date(Date.now() - n * DAY_MS).toISOString();

// [name, sku, category, price, stock, lowStockThreshold]
const PRODUCT_ROWS = [
  ['Wireless Mouse', 'ELE-WM-001', 'Electronics', 1250, 42, 10],
  ['Mechanical Keyboard', 'ELE-KB-002', 'Electronics', 4800, 8, 10], // low stock
  ['USB-C Hub', 'ELE-HB-003', 'Electronics', 2100, 25, 8],
  ['Bluetooth Speaker', 'ELE-SP-004', 'Electronics', 3500, 0, 5], // out of stock
  ['Cotton T-Shirt', 'APP-TS-001', 'Apparel', 650, 120, 20],
  ['Denim Jacket', 'APP-JK-002', 'Apparel', 3200, 6, 8], // low stock
  ['Running Shoes', 'APP-SH-003', 'Apparel', 4200, 18, 5],
  ['Ceramic Mug', 'HOM-MG-001', 'Home & Kitchen', 350, 64, 15],
  ['Table Lamp', 'HOM-LP-002', 'Home & Kitchen', 1800, 14, 5],
  ['Notebook A5', 'STA-NB-001', 'Stationery', 180, 200, 30],
  ['Gel Pen Pack', 'STA-PN-002', 'Stationery', 120, 9, 25], // low stock
  ['Yoga Mat', 'SPO-YM-001', 'Sports', 1500, 30, 10],
];

export function seedIfEmpty() {
  if (storage.get(STORAGE_KEYS.seeded, false)) return;

  const createdAt = daysAgo(30);

  const products = PRODUCT_ROWS.map(([name, sku, category, price, stock, lowStockThreshold]) => ({
    id: uid('prd'),
    name,
    sku,
    category,
    price,
    stock,
    lowStockThreshold,
    createdAt,
    updatedAt: createdAt,
  }));

  const stockLog = products.map((p) => ({
    id: uid('log'),
    productId: p.id,
    type: STOCK_LOG_TYPE.INITIAL,
    qty: p.stock,
    before: 0,
    after: p.stock,
    reason: 'Initial stock',
    at: createdAt,
  }));

  const activity = [
    {
      id: uid('act'),
      type: ACTIVITY_TYPE.SYSTEM,
      description: `Demo data loaded (${products.length} products)`,
      at: createdAt,
    },
  ];

  storage.set(STORAGE_KEYS.products, products);
  storage.set(STORAGE_KEYS.orders, []);
  storage.set(STORAGE_KEYS.stockLog, stockLog);
  storage.set(STORAGE_KEYS.activity, activity);
  storage.set(STORAGE_KEYS.seeded, true);
}