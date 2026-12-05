import { ACTIVITY_TYPE, STOCK_LOG_TYPE } from "../config/constants.js";
import { db } from "../store/db.js";
import { BusinessError, ValidationError } from "../utils/errors.js";
import { uid } from "../utils/id.js";
import { getStockStatus, STOCK_STATUS } from "../utils/stock.js";
import { checkWholeNumber, hasErrors } from "../utils/validators.js";
import { activityService } from "./activityService.js";

export const MAX_STOCK = 1_000_000;
export const MAX_REASON_LENGTH = 200;

const MOVEMENT_TYPES = new Set([
  STOCK_LOG_TYPE.INCREASE,
  STOCK_LOG_TYPE.DECREASE,
  STOCK_LOG_TYPE.ORDER,
  STOCK_LOG_TYPE.CANCEL,
]);

const findProduct = (id) => db.products.all().find((p) => p.id === id) ?? null;

/**
 * Stock change korar EKMATRO path. Order service-o eta-i use korbe.
 * Age shob movement validate hoy, kono ekta fail korle kichui save hoy na (all-or-nothing).
 *
 * @param {{ productId: string, delta: number, type: string, reason?: string, ref?: string }[]} movements
 *   delta positive = stock barbe, negative = stock kombe
 * @returns {{ entries: object[], products: object[] }}
 */
function applyMovements(movements) {
  if (!Array.isArray(movements) || movements.length === 0) {
    throw new BusinessError("There are no stock changes to apply.");
  }

  const products = db.products.all();
  const byId = new Map(products.map((p) => [p.id, p]));
  const running = new Map(); // ek product-er ekadhik movement thakle running stock
  const shortages = [];
  const entries = [];
  const at = new Date().toISOString();

  for (const m of movements) {
    const product = byId.get(m.productId);
    if (!product)
      throw new BusinessError("A product in this operation no longer exists.");
    if (
      !MOVEMENT_TYPES.has(m.type) ||
      !Number.isInteger(m.delta) ||
      m.delta === 0
    ) {
      throw new BusinessError("Invalid stock change.");
    }

    const before = running.get(product.id) ?? product.stock;
    const after = before + m.delta;

    if (after < 0) {
      shortages.push(
        `"${product.name}" (requested ${-m.delta}, available ${before})`,
      );
      continue;
    }
    if (after > MAX_STOCK) {
      throw new BusinessError(
        `Stock for "${product.name}" cannot exceed ${MAX_STOCK.toLocaleString("en-US")}.`,
      );
    }

    running.set(product.id, after);
    entries.push({
      id: uid("log"),
      productId: product.id,
      type: m.type,
      qty: Math.abs(m.delta),
      before,
      after,
      reason: m.reason ?? "",
      ref: m.ref ?? null,
      at,
    });
  }

  if (shortages.length > 0) {
    throw new BusinessError(`Insufficient stock for ${shortages.join(", ")}.`);
  }

  const updated = products.map((p) =>
    running.has(p.id) ? { ...p, stock: running.get(p.id), updatedAt: at } : p,
  );
  db.products.save(updated);
  try {
    db.stockLog.save([...db.stockLog.all(), ...entries]);
  } catch (err) {
    db.products.save(products); // log save fail hole product stock rollback
    throw err;
  }

  return { entries, products: updated.filter((p) => running.has(p.id)) };
}

function recordInitialStock(product) {
  const entry = {
    id: uid("log"),
    productId: product.id,
    type: STOCK_LOG_TYPE.INITIAL,
    qty: product.stock,
    before: 0,
    after: product.stock,
    reason: "Initial stock",
    ref: null,
    at: product.createdAt,
  };
  db.stockLog.save([...db.stockLog.all(), entry]);
  return entry;
}

function adjust(input) {
  const product = findProduct(input.productId);
  if (!product)
    throw new BusinessError("Product not found. It may have been deleted.");

  const errors = {};

  const type = String(input.type ?? "");
  if (type !== STOCK_LOG_TYPE.INCREASE && type !== STOCK_LOG_TYPE.DECREASE) {
    errors.type = "Choose increase or decrease.";
  }

  const qty = checkWholeNumber(input.qty, "Quantity", MAX_STOCK);
  if (qty.error) errors.qty = qty.error;
  else if (qty.value < 1) errors.qty = "Quantity must be at least 1.";

  const reason = String(input.reason ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (reason.length > MAX_REASON_LENGTH)
    errors.reason = `Reason cannot exceed ${MAX_REASON_LENGTH} characters.`;

  if (!errors.type && !errors.qty) {
    if (type === STOCK_LOG_TYPE.DECREASE && qty.value > product.stock) {
      errors.qty = `Only ${product.stock} units in stock. Stock cannot go below 0.`;
    } else if (
      type === STOCK_LOG_TYPE.INCREASE &&
      product.stock + qty.value > MAX_STOCK
    ) {
      errors.qty = `Stock cannot exceed ${MAX_STOCK.toLocaleString("en-US")} units.`;
    }
  }
  if (hasErrors(errors)) throw new ValidationError(errors);

  const isIncrease = type === STOCK_LOG_TYPE.INCREASE;
  const delta = isIncrease ? qty.value : -qty.value;

  const result = applyMovements([
    {
      productId: product.id,
      delta,
      type,
      reason:
        reason ||
        (isIncrease ? "Manual stock increase" : "Manual stock decrease"),
    },
  ]);
  const entry = result.entries[0];

  activityService.log(
    ACTIVITY_TYPE.STOCK_ADJUSTED,
    `Stock ${isIncrease ? "increased" : "decreased"}: ${product.name} ${entry.before} → ${entry.after} (${delta > 0 ? "+" : ""}${delta})${reason ? ` - ${reason}` : ""}`,
  );
  return { entry, product: result.products[0] };
}

function setThreshold(productId, rawValue) {
  const product = findProduct(productId);
  if (!product)
    throw new BusinessError("Product not found. It may have been deleted.");

  const result = checkWholeNumber(rawValue, "Low-stock threshold", MAX_STOCK);
  if (result.error)
    throw new ValidationError({ lowStockThreshold: result.error });
  if (result.value === product.lowStockThreshold)
    return { product, changed: false };

  const updated = {
    ...product,
    lowStockThreshold: result.value,
    updatedAt: new Date().toISOString(),
  };
  db.products.save(
    db.products.all().map((p) => (p.id === productId ? updated : p)),
  );

  activityService.log(
    ACTIVITY_TYPE.PRODUCT_UPDATED,
    `Low-stock threshold updated: ${product.name} ${product.lowStockThreshold} → ${updated.lowStockThreshold}`,
  );
  return { product: updated, changed: true };
}

function getSummary() {
  const products = db.products.all();
  return products.reduce(
    (acc, p) => {
      acc.totalUnits += p.stock;
      const status = getStockStatus(p);
      if (status === STOCK_STATUS.LOW) acc.low += 1;
      if (status === STOCK_STATUS.OUT) acc.out += 1;
      return acc;
    },
    { totalProducts: products.length, totalUnits: 0, low: 0, out: 0 },
  );
}

function filterByStatus(products, status = "all") {
  return status === "all"
    ? products
    : products.filter((p) => getStockStatus(p) === status);
}

// Newest first. Product delete hole tar log-o delete hoy, tai fallback shudhu safety-r jonno
function getHistory({ productId = "all", limit = 200 } = {}) {
  const productsById = new Map(db.products.all().map((p) => [p.id, p]));
  const matching = db.stockLog
    .all()
    .filter((e) => productId === "all" || e.productId === productId);

  const entries = matching
    .slice()
    .reverse()
    .slice(0, limit)
    .map((e) => {
      const p = productsById.get(e.productId);
      return {
        ...e,
        productName: p?.name ?? "Deleted product",
        sku: p?.sku ?? "",
      };
    });
  return { entries, total: matching.length };
}

export const inventoryService = {
  applyMovements,
  recordInitialStock,
  adjust,
  setThreshold,
  getSummary,
  filterByStatus,
  getHistory,
};
