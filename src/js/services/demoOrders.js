import { STORAGE_KEYS } from "../config/constants.js";
import { db } from "../store/db.js";
import { storage } from "../store/storage.js";
import { orderService } from "./orderService.js";

// Fictional demo data. Order service diye toiri hoy, tai stock, log ar activity shob consistent thake.
// lines: [SKU, qty]
const DEMO_ORDERS = [
  {
    name: "Rahim Uddin",
    email: "rahim@example.com",
    lines: [
      ["ELE-WM-001", 2],
      ["ELE-HB-003", 1],
    ],
    path: ["processing", "shipped", "completed"],
  },
  {
    name: "Nusrat Jahan",
    email: "nusrat@example.com",
    lines: [
      ["APP-TS-001", 3],
      ["APP-SH-003", 1],
    ],
    path: ["processing", "shipped"],
  },
  {
    name: "Tanvir Ahmed",
    email: "tanvir@example.com",
    lines: [
      ["HOM-LP-002", 1],
      ["HOM-MG-001", 2],
    ],
    path: ["processing"],
  },
  {
    name: "Farhana Akter",
    email: "farhana@example.com",
    lines: [
      ["STA-NB-001", 5],
      ["STA-PN-002", 3],
    ],
    path: [],
  },
  {
    name: "Mehedi Hasan",
    email: "mehedi@example.com",
    lines: [["ELE-KB-002", 1]],
    path: ["processing", "shipped", "completed"],
  },
  {
    name: "Kamal Hossain",
    email: "kamal@example.com",
    lines: [
      ["SPO-YM-001", 1],
      ["APP-JK-002", 1],
    ],
    path: [],
    cancel: true,
  },
];

export function seedDemoOrdersIfEmpty() {
  if (storage.get(STORAGE_KEYS.demoOrders, false)) return;
  storage.set(STORAGE_KEYS.demoOrders, true); // age flag, jate fail hole bar bar try na kore
  if (db.orders.all().length > 0) return;

  const bySku = new Map(db.products.all().map((p) => [p.sku, p]));

  for (const demo of DEMO_ORDERS) {
    try {
      const items = demo.lines
        .filter(([sku]) => bySku.has(sku))
        .map(([sku, qty]) => ({ productId: bySku.get(sku).id, qty }));
      if (items.length === 0) continue;

      const { order } = orderService.create({
        customerName: demo.name,
        customerEmail: demo.email,
        items,
      });
      demo.path.forEach((status) =>
        orderService.updateStatus(order.id, status),
      );
      if (demo.cancel) orderService.cancel(order.id);
    } catch (err) {
      console.warn("[demo] order skipped:", err.message);
    }
  }
}
