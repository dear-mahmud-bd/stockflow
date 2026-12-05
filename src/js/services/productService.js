import { ACTIVITY_TYPE, STOCK_LOG_TYPE } from '../config/constants.js';
import { db } from '../store/db.js';
import { BusinessError, ValidationError } from '../utils/errors.js';
import { formatCurrency } from '../utils/format.js';
import { uid } from '../utils/id.js';
import { hasErrors, validateProduct } from '../utils/validators.js';
import { activityService } from './activityService.js';

export const SORT_OPTIONS = Object.freeze([
  { value: 'name-asc', label: 'Name: A to Z', compare: (a, b) => a.name.localeCompare(b.name) },
  { value: 'name-desc', label: 'Name: Z to A', compare: (a, b) => b.name.localeCompare(a.name) },
  { value: 'price-asc', label: 'Price: Low to High', compare: (a, b) => a.price - b.price },
  { value: 'price-desc', label: 'Price: High to Low', compare: (a, b) => b.price - a.price },
  { value: 'stock-asc', label: 'Stock: Low to High', compare: (a, b) => a.stock - b.stock },
  { value: 'stock-desc', label: 'Stock: High to Low', compare: (a, b) => b.stock - a.stock },
  { value: 'newest', label: 'Newest first', compare: (a, b) => new Date(b.createdAt) - new Date(a.createdAt) },
]);

const TRACKED_FIELDS = Object.freeze({
  name: 'name',
  sku: 'SKU',
  category: 'category',
  price: 'price',
  lowStockThreshold: 'low-stock threshold',
});

const isSkuTaken = (sku, ignoreId = null) =>
  db.products.all().some((p) => p.id !== ignoreId && p.sku.toLowerCase() === sku.toLowerCase());

function describeChanges(before, after) {
  return Object.entries(TRACKED_FIELDS)
    .filter(([key]) => before[key] !== after[key])
    .map(([key, label]) => {
      const fmt = key === 'price' ? formatCurrency : (v) => v;
      return `${label}: ${fmt(before[key])} → ${fmt(after[key])}`;
    });
}

export const productService = {
  count: () => db.products.all().length,

  getById: (id) => db.products.all().find((p) => p.id === id) ?? null,

  list({ search = '', category = 'all', sort = 'name-asc' } = {}) {
    const query = search.trim().toLowerCase();
    const { compare } = SORT_OPTIONS.find((o) => o.value === sort) ?? SORT_OPTIONS[0];

    return db.products
      .all()
      .filter((p) => category === 'all' || p.category === category)
      .filter((p) => !query || p.name.toLowerCase().includes(query) || p.sku.toLowerCase().includes(query))
      .sort(compare);
  },

  create(input) {
    const { errors, values } = validateProduct(input);
    if (!errors.sku && isSkuTaken(values.sku)) errors.sku = 'This SKU is already used by another product.';
    if (hasErrors(errors)) throw new ValidationError(errors);

    const now = new Date().toISOString();
    const product = { id: uid('prd'), ...values, createdAt: now, updatedAt: now };

    const products = db.products.all();
    products.push(product);
    db.products.save(products);

    // Commit 6-e eta inventoryService-e move hobe
    const log = db.stockLog.all();
    log.push({
      id: uid('log'),
      productId: product.id,
      type: STOCK_LOG_TYPE.INITIAL,
      qty: product.stock,
      before: 0,
      after: product.stock,
      reason: 'Initial stock',
      at: now,
    });
    db.stockLog.save(log);

    activityService.log(
      ACTIVITY_TYPE.PRODUCT_CREATED,
      `Product created: ${product.name} (${product.sku}) with ${product.stock} units in stock`,
    );
    return product;
  },

  update(id, input) {
    const products = db.products.all();
    const index = products.findIndex((p) => p.id === id);
    if (index === -1) throw new BusinessError('Product not found. It may have been deleted.');
    const existing = products[index];

    // Stock ekhane change hoy na, shudhu Inventory page diye
    const { errors, values } = validateProduct(input, { includeStock: false });
    if (!errors.sku && isSkuTaken(values.sku, id)) errors.sku = 'This SKU is already used by another product.';
    if (hasErrors(errors)) throw new ValidationError(errors);

    const updated = { ...existing, ...values, updatedAt: new Date().toISOString() };
    const changes = describeChanges(existing, updated);
    if (changes.length === 0) return { product: existing, changes };

    products[index] = updated;
    db.products.save(products);

    activityService.log(ACTIVITY_TYPE.PRODUCT_UPDATED, `Product updated: ${updated.name} (${changes.join(', ')})`);
    return { product: updated, changes };
  },

  remove(id) {
    const products = db.products.all();
    const product = products.find((p) => p.id === id);
    if (!product) throw new BusinessError('Product not found. It may have been deleted.');

    // Order-e thaka product delete korle order history-te dangling reference hobe
    const usedInOrders = db.orders.all().some((o) => o.items.some((item) => item.productId === id));
    if (usedInOrders) {
      throw new BusinessError(
        `"${product.name}" is part of existing orders and cannot be deleted. Set its stock to 0 instead.`,
      );
    }

    db.products.save(products.filter((p) => p.id !== id));
    db.stockLog.save(db.stockLog.all().filter((entry) => entry.productId !== id));

    activityService.log(ACTIVITY_TYPE.PRODUCT_DELETED, `Product deleted: ${product.name} (${product.sku})`);
    return product;
  },
};