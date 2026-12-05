import { ORDER_STATUS } from "../config/constants.js";
import { db } from "../store/db.js";
import { getStockStatus, STOCK_STATUS } from "../utils/stock.js";

const round2 = (n) => Math.round(n * 100) / 100;
const isActive = (order) => order.status !== ORDER_STATUS.CANCELLED;

/**
 * Kono kichu stored nei: dashboard-er shob number ekhane runtime-e
 * products ar orders theke calculate hoy.
 * Revenue ar top-selling-e cancelled order bad jay.
 */
function getSummary() {
  const products = db.products.all();
  const orders = db.orders.all();
  const active = orders.filter(isActive);
  const stockStatuses = products.map(getStockStatus);

  return {
    totalProducts: products.length,
    totalOrders: orders.length,
    cancelledOrders: orders.length - active.length,
    totalRevenue: round2(active.reduce((sum, o) => sum + o.total, 0)),
    lowStockCount: stockStatuses.filter((s) => s === STOCK_STATUS.LOW).length,
    outOfStockCount: stockStatuses.filter((s) => s === STOCK_STATUS.OUT).length,
  };
}

function getRecentOrders(limit = 5) {
  return db.orders
    .all()
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, limit);
}

/**
 * productId diye group kora. Order item-er snapshot name use hoy,
 * tai product rename/delete holeo ok. Tie hole revenue beshi age.
 */
function getTopSelling(limit = 5) {
  const totals = new Map();
  for (const order of db.orders.all().filter(isActive)) {
    for (const item of order.items) {
      const row = totals.get(item.productId) ?? {
        productId: item.productId,
        name: item.name,
        sku: item.sku,
        units: 0,
        revenue: 0,
      };
      row.units += item.qty;
      row.revenue = round2(row.revenue + item.unitPrice * item.qty);
      totals.set(item.productId, row);
    }
  }
  return [...totals.values()]
    .sort((a, b) => b.units - a.units || b.revenue - a.revenue)
    .slice(0, limit);
}

// Out of stock age, tarpor jar stock sobcheye kom
function getLowStockProducts() {
  return db.products
    .all()
    .map((p) => ({ ...p, stockStatus: getStockStatus(p) }))
    .filter((p) => p.stockStatus !== STOCK_STATUS.OK)
    .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name));
}

export const analyticsService = {
  getSummary,
  getRecentOrders,
  getTopSelling,
  getLowStockProducts,
};
