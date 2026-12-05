import { initShell } from "./components/shell.js";
import { startRouter } from "./router.js";
import { seedIfEmpty } from "./store/seed.js";
import { dashboardView } from "./views/dashboardView.js";
import { productsView } from "./views/productsView.js";
import { inventoryView } from "./views/inventoryView.js";
import { ordersView } from "./views/ordersView.js";
import { activityView } from "./views/activityView.js";
import { seedDemoOrdersIfEmpty } from "./services/demoOrders.js";
import { initTheme } from "./components/theme.js";

const routes = {
  "#/dashboard": dashboardView,
  "#/products": productsView,
  "#/inventory": inventoryView,
  "#/orders": ordersView,
  "#/activity": activityView,
};

seedIfEmpty();
seedDemoOrdersIfEmpty();
initShell();
initTheme(document.getElementById("topbarActions"));
startRouter({
  routes,
  outlet: document.getElementById("app"),
  titleEl: document.getElementById("pageTitle"),
});
