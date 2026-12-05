import { analyticsService } from "../services/analyticsService.js";
import { escapeHtml } from "../utils/dom.js";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
} from "../utils/format.js";
import { statusBadge } from "../utils/orderStatus.js";
import { STOCK_STATUS_META } from "../utils/stock.js";

function skeletonHtml() {
  const cards = Array.from(
    { length: 4 },
    () => '<div class="skeleton skeleton--card"></div>',
  ).join("");
  const panels = Array.from(
    { length: 3 },
    () => '<div class="skeleton skeleton--panel"></div>',
  ).join("");
  return `<div class="stats-grid">${cards}</div><div class="dash-grid">${panels}</div>`;
}

function statCardHtml({ label, value, icon, tone, href, hint = "" }) {
  return `
    <a class="stat-card stat-card--action" href="${href}" aria-label="${escapeHtml(label)}: ${escapeHtml(value)}">
      <span class="stat-card__icon stat-card__icon--${tone}"><i class="bi ${icon}"></i></span>
      <span class="stat-card__body">
        <span class="stat-card__label">${escapeHtml(label)}</span>
        <span class="stat-card__value">${escapeHtml(value)}</span>
        ${hint ? `<span class="stat-card__hint">${escapeHtml(hint)}</span>` : ""}
      </span>
    </a>`;
}

function panelHtml({ title, href, linkText, body }) {
  return `
    <section class="panel">
      <header class="panel__header">
        <h2 class="panel__title">${escapeHtml(title)}</h2>
        <a class="panel__link" href="${href}">${escapeHtml(linkText)}</a>
      </header>
      ${body}
    </section>`;
}

const panelEmpty = (icon, text) =>
  `<p class="panel__empty"><i class="bi ${icon}"></i>${escapeHtml(text)}</p>`;

function recentOrdersHtml(orders) {
  if (orders.length === 0)
    return panelEmpty("bi-receipt", "No orders yet. Create one from Orders.");
  return `
    <ul class="list">
      ${orders
        .map(
          (o) => `
        <li class="list__row">
          <div class="list__main">
            <span class="list__title">${escapeHtml(o.orderNumber)} · ${escapeHtml(o.customerName)}</span>
            <span class="list__sub">${escapeHtml(formatDateTime(o.createdAt))}</span>
          </div>
          <div class="list__side">
            <strong>${formatCurrency(o.total)}</strong>
            ${statusBadge(o.status)}
          </div>
        </li>`,
        )
        .join("")}
    </ul>`;
}

function topSellingHtml(rows) {
  if (rows.length === 0)
    return panelEmpty(
      "bi-graph-up",
      "Sales will show up once orders are placed.",
    );
  const max = rows[0].units;
  return `
    <ol class="list">
      ${rows
        .map(
          (r, i) => `
        <li class="list__row">
          <span class="rank">${i + 1}</span>
          <div class="list__main">
            <span class="list__title">${escapeHtml(r.name)}</span>
            <span class="bar" aria-hidden="true"><span class="bar__fill" style="width:${Math.max(4, Math.round((r.units / max) * 100))}%"></span></span>
          </div>
          <div class="list__side">
            <strong>${formatNumber(r.units)} sold</strong>
            <span class="list__sub">${formatCurrency(r.revenue)}</span>
          </div>
        </li>`,
        )
        .join("")}
    </ol>`;
}

function lowStockHtml(products) {
  if (products.length === 0)
    return panelEmpty("bi-check-circle", "All products are well stocked.");
  return `
    <ul class="list">
      ${products
        .slice(0, 6)
        .map((p) => {
          const meta = STOCK_STATUS_META[p.stockStatus];
          return `
        <li class="list__row">
          <div class="list__main">
            <span class="list__title">${escapeHtml(p.name)}</span>
            <span class="list__sub">${escapeHtml(p.sku)} · alert at ${formatNumber(p.lowStockThreshold)}</span>
          </div>
          <div class="list__side">
            <strong>${formatNumber(p.stock)} left</strong>
            <span class="badge badge--${meta.badge}">${escapeHtml(meta.label)}</span>
          </div>
        </li>`;
        })
        .join("")}
    </ul>
    ${products.length > 6 ? `<p class="panel__more">+ ${products.length - 6} more products need attention</p>` : ""}`;
}

export const dashboardView = {
  title: "Dashboard",

  render(outlet) {
    outlet.innerHTML = `<section class="page" id="dashboardPage">${skeletonHtml()}</section>`;
    const root = outlet.querySelector("#dashboardPage");

    // Skeleton ektu dekhanor jonno (localStorage sync, tai fake delay)
    setTimeout(() => {
      if (!root.isConnected) return;

      // Shob number ekhane fresh calculate hoy
      const s = analyticsService.getSummary();
      const attention = s.lowStockCount + s.outOfStockCount;

      root.innerHTML = `
        <div class="stats-grid">
          ${statCardHtml({ label: "Total products", value: formatNumber(s.totalProducts), icon: "bi-box", tone: "primary", href: "#/products" })}
          ${statCardHtml({ label: "Total orders", value: formatNumber(s.totalOrders), icon: "bi-receipt", tone: "info", href: "#/orders", hint: s.cancelledOrders ? `${s.cancelledOrders} cancelled` : "" })}
          ${statCardHtml({ label: "Total revenue", value: formatCurrency(s.totalRevenue), icon: "bi-currency-exchange", tone: "success", href: "#/orders", hint: "Excludes cancelled orders" })}
          ${statCardHtml({ label: "Low-stock products", value: formatNumber(attention), icon: "bi-exclamation-triangle", tone: attention ? "warning" : "success", href: "#/inventory", hint: s.outOfStockCount ? `${s.outOfStockCount} out of stock` : "" })}
        </div>

        <div class="dash-grid">
          ${panelHtml({ title: "Recent orders", href: "#/orders", linkText: "View all", body: recentOrdersHtml(analyticsService.getRecentOrders(5)) })}
          ${panelHtml({ title: "Top-selling products", href: "#/products", linkText: "Products", body: topSellingHtml(analyticsService.getTopSelling(5)) })}
          ${panelHtml({ title: "Low-stock alerts", href: "#/inventory", linkText: "Manage stock", body: lowStockHtml(analyticsService.getLowStockProducts()) })}
        </div>`;
    }, 350);
  },
};
