import {
  ACTIVITY_TYPE,
  ORDER_STATUS,
  STATUS_TRANSITIONS,
  STOCK_LOG_TYPE,
} from "../config/constants.js";
import { db } from "../store/db.js";
import { BusinessError, ValidationError } from "../utils/errors.js";
import { formatCurrency } from "../utils/format.js";
import { uid } from "../utils/id.js";
import { getStockStatus, STOCK_STATUS } from "../utils/stock.js";
import { checkWholeNumber, hasErrors } from "../utils/validators.js";
import { activityService } from "./activityService.js";
import { inventoryService } from "./inventoryService.js";

const MAX_LINE_QTY = 100_000;
const MAX_LINES = 50;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ORDER_SORT_OPTIONS = Object.freeze([
  {
    value: "newest",
    label: "Newest first",
    compare: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  },
  {
    value: "oldest",
    label: "Oldest first",
    compare: (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
  },
  {
    value: "total-desc",
    label: "Total: High to Low",
    compare: (a, b) => b.total - a.total,
  },
  {
    value: "total-asc",
    label: "Total: Low to High",
    compare: (a, b) => a.total - b.total,
  },
]);

/* ---------- helpers ---------- */

function validateOrderInput(input) {
  const errors = {};

  const customerName = String(input.customerName ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (!customerName) errors.customerName = "Customer name is required.";
  else if (customerName.length < 2)
    errors.customerName = "Customer name must be at least 2 characters.";
  else if (customerName.length > 100)
    errors.customerName = "Customer name cannot exceed 100 characters.";

  const customerEmail = String(input.customerEmail ?? "").trim();
  if (
    customerEmail &&
    (customerEmail.length > 120 || !EMAIL_PATTERN.test(customerEmail))
  ) {
    errors.customerEmail = "Enter a valid email address or leave it empty.";
  }

  // Same product ekadhik line-e thakle qty merge hoy, jate stock check ek-bar-e hoy
  const lines = new Map();
  const rawItems = Array.isArray(input.items) ? input.items : [];

  if (rawItems.length === 0) {
    errors.items = "Add at least one product to the order.";
  } else {
    for (const [index, item] of rawItems.entries()) {
      const label = `Item ${index + 1}`;
      if (!item || !item.productId) {
        errors.items = `${label}: select a product.`;
        break;
      }
      const qty = checkWholeNumber(item.qty, `${label} quantity`, MAX_LINE_QTY);
      if (qty.error) {
        errors.items = qty.error;
        break;
      }
      if (qty.value < 1) {
        errors.items = `${label} quantity must be at least 1.`;
        break;
      }
      lines.set(item.productId, (lines.get(item.productId) ?? 0) + qty.value);
    }
    if (!errors.items && lines.size > MAX_LINES)
      errors.items = `An order can have at most ${MAX_LINES} different products.`;
  }

  return { errors, values: { customerName, customerEmail, lines } };
}

function nextOrderNumber(orders) {
  const highest = orders.reduce((max, o) => {
    const n = Number(String(o.orderNumber).replace("ORD-", ""));
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  return `ORD-${String(highest + 1).padStart(4, "0")}`;
}

const calcTotal = (items) =>
  Math.round(items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0) * 100) /
  100;
const countUnits = (items) => items.reduce((sum, i) => sum + i.qty, 0);

function stockAlerts(products) {
  return products
    .map((p) => ({ name: p.name, stock: p.stock, status: getStockStatus(p) }))
    .filter(
      (a) => a.status === STOCK_STATUS.LOW || a.status === STOCK_STATUS.OUT,
    );
}

// Stock apply hoye gelo kintu order save fail korle stock ferot dey
function rollbackStock(entries) {
  try {
    inventoryService.applyMovements(
      entries.map((e) => {
        const delta = e.before - e.after;
        return {
          productId: e.productId,
          delta,
          type: delta > 0 ? STOCK_LOG_TYPE.CANCEL : STOCK_LOG_TYPE.ORDER,
          reason: "Rolled back: order could not be saved",
          ref: e.ref,
        };
      }),
    );
  } catch (err) {
    console.error("[orders] stock rollback failed", err);
  }
}

function locate(orderId) {
  const orders = db.orders.all();
  const index = orders.findIndex((o) => o.id === orderId);
  if (index === -1) throw new BusinessError("Order not found.");
  return { orders, index, order: orders[index] };
}

function statusChangeError(order, next) {
  const allowed = STATUS_TRANSITIONS[order.status] ?? [];
  if (order.status === next)
    return `Order ${order.orderNumber} is already ${next}.`;
  if (order.status === ORDER_STATUS.CANCELLED)
    return `Order ${order.orderNumber} is cancelled and can no longer be changed.`;
  if (order.status === ORDER_STATUS.COMPLETED) {
    return `Order ${order.orderNumber} is completed and cannot be moved back to ${next}.`;
  }
  return `Order ${order.orderNumber} cannot move from ${order.status} to ${next}. Allowed next step: ${allowed.join(" or ")}.`;
}

/* ---------- public API ---------- */

function getById(id) {
  return db.orders.all().find((o) => o.id === id) ?? null;
}

function count() {
  return db.orders.all().length;
}

function list({ search = "", status = "all", sort = "newest" } = {}) {
  const query = search.trim().toLowerCase();
  const { compare } =
    ORDER_SORT_OPTIONS.find((o) => o.value === sort) ?? ORDER_SORT_OPTIONS[0];

  return db.orders
    .all()
    .filter((o) => status === "all" || o.status === status)
    .filter(
      (o) =>
        !query ||
        o.orderNumber.toLowerCase().includes(query) ||
        o.customerName.toLowerCase().includes(query) ||
        (o.customerEmail ?? "").toLowerCase().includes(query),
    )
    .sort(compare);
}

// UI-r jonno: status dropdown-e kon kon option dekhabe ("cancelled" alada button-e)
function getNextStatuses(status) {
  return (STATUS_TRANSITIONS[status] ?? []).filter(
    (s) => s !== ORDER_STATUS.CANCELLED,
  );
}

function canCancel(order) {
  return (STATUS_TRANSITIONS[order.status] ?? []).includes(
    ORDER_STATUS.CANCELLED,
  );
}

/**
 * Order toiri. Stock check + deduct ek-sathe all-or-nothing:
 * kono ekta product-er stock kom hole kono product-er stock-i komena, order-o toiri hoy na.
 * @returns {{ order: object, lowStockAlerts: {name:string, stock:number, status:string}[] }}
 */
function create(input) {
  const { errors, values } = validateOrderInput(input);
  if (hasErrors(errors)) throw new ValidationError(errors);

  const productsById = new Map(db.products.all().map((p) => [p.id, p]));
  const items = [];
  for (const [productId, qty] of values.lines) {
    const product = productsById.get(productId);
    if (!product)
      throw new BusinessError(
        "A selected product no longer exists. Please refresh and try again.",
      );
    // Price snapshot: pore product-er price change holeo ei order-er total change hobe na
    items.push({
      productId,
      name: product.name,
      sku: product.sku,
      unitPrice: product.price,
      qty,
    });
  }

  const orders = db.orders.all();
  const now = new Date().toISOString();
  const order = {
    id: uid("ord"),
    orderNumber: nextOrderNumber(orders),
    customerName: values.customerName,
    customerEmail: values.customerEmail,
    items,
    total: calcTotal(items),
    status: ORDER_STATUS.PENDING,
    stockRestored: false,
    statusHistory: [{ status: ORDER_STATUS.PENDING, at: now }],
    createdAt: now,
    updatedAt: now,
  };

  // 1) Stock deduct (insufficient hole ekhanei BusinessError, kichu save hoy na)
  const { entries, products: affected } = inventoryService.applyMovements(
    items.map((i) => ({
      productId: i.productId,
      delta: -i.qty,
      type: STOCK_LOG_TYPE.ORDER,
      reason: `Order ${order.orderNumber}`,
      ref: order.id,
    })),
  );

  // 2) Order save. Fail korle stock ferot
  try {
    db.orders.save([...orders, order]);
  } catch (err) {
    rollbackStock(entries);
    throw err;
  }

  activityService.log(
    ACTIVITY_TYPE.ORDER_CREATED,
    `Order created: ${order.orderNumber} for ${order.customerName} (${countUnits(items)} units, ${formatCurrency(order.total)})`,
  );
  return { order, lowStockAlerts: stockAlerts(affected) };
}

/**
 * Status change (cancel chhara). Cancel-er jonno cancel() use koro, karon stock restore dorkar.
 * Allowed transition: constants.js-er STATUS_TRANSITIONS
 */
function updateStatus(orderId, nextStatus) {
  const next = String(nextStatus ?? "");
  if (!Object.values(ORDER_STATUS).includes(next))
    throw new BusinessError("Unknown order status.");
  if (next === ORDER_STATUS.CANCELLED) return cancel(orderId);

  const { orders, index, order } = locate(orderId);
  if (!(STATUS_TRANSITIONS[order.status] ?? []).includes(next)) {
    throw new BusinessError(statusChangeError(order, next));
  }

  const now = new Date().toISOString();
  const updated = {
    ...order,
    status: next,
    updatedAt: now,
    statusHistory: [...(order.statusHistory ?? []), { status: next, at: now }],
  };
  orders[index] = updated;
  db.orders.save(orders);

  activityService.log(
    ACTIVITY_TYPE.ORDER_STATUS_CHANGED,
    `Order status changed: ${order.orderNumber} ${order.status} → ${next}`,
  );
  return { order: updated };
}

/**
 * Order cancel + stock restore. Duibar cancel korleo stock ekbar-i ferot ashe:
 * order fresh DB theke porha hoy, ar cancelled status + stockRestored flag dui-tai check hoy.
 */
function cancel(orderId) {
  const { orders, index, order } = locate(orderId);

  if (order.status === ORDER_STATUS.CANCELLED || order.stockRestored) {
    throw new BusinessError(
      `Order ${order.orderNumber} is already cancelled. Its stock was restored once and will not be restored again.`,
    );
  }
  if (!canCancel(order)) {
    throw new BusinessError(
      `Order ${order.orderNumber} is ${order.status} and can no longer be cancelled.`,
    );
  }

  const { entries } = inventoryService.applyMovements(
    order.items.map((i) => ({
      productId: i.productId,
      delta: i.qty,
      type: STOCK_LOG_TYPE.CANCEL,
      reason: `Order ${order.orderNumber} cancelled`,
      ref: order.id,
    })),
  );

  const now = new Date().toISOString();
  const updated = {
    ...order,
    status: ORDER_STATUS.CANCELLED,
    stockRestored: true,
    updatedAt: now,
    statusHistory: [
      ...(order.statusHistory ?? []),
      { status: ORDER_STATUS.CANCELLED, at: now },
    ],
  };
  orders[index] = updated;
  try {
    db.orders.save(orders);
  } catch (err) {
    rollbackStock(entries);
    throw err;
  }

  const restoredUnits = countUnits(order.items);
  activityService.log(
    ACTIVITY_TYPE.ORDER_CANCELLED,
    `Order cancelled: ${order.orderNumber} (${restoredUnits} units restored to stock)`,
  );
  return { order: updated, restoredUnits };
}

export const orderService = {
  getById,
  count,
  list,
  getNextStatuses,
  canCancel,
  create,
  updateStatus,
  cancel,
};
