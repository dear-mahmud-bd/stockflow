import { ORDER_STATUS } from "../config/constants.js";
import { clearErrors, reportError, showErrors } from "../components/form.js";
import { confirmDialog } from "../components/confirm.js";
import { openModal } from "../components/modal.js";
import { toast } from "../components/toast.js";
import { orderService, ORDER_SORT_OPTIONS } from "../services/orderService.js";
import { productService } from "../services/productService.js";
import { debounce, escapeHtml, stateHtml } from "../utils/dom.js";
import { ValidationError } from "../utils/errors.js";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
} from "../utils/format.js";
import { statusBadge, statusLabel } from "../utils/orderStatus.js";
import { csvFilename, downloadCsv, toCsv } from "../utils/csv.js";

const NEW_ORDER_BUTTON = `<button type="button" class="btn btn--primary" data-action="new"><i class="bi bi-plus-lg"></i> New order</button>`;
const EXPORT_BUTTON = `<button type="button" class="btn btn--secondary" data-action="export"><i class="bi bi-download"></i> Export CSV</button>`;

const ORDER_CSV_COLUMNS = [
  { label: "Order", value: (o) => o.orderNumber },
  { label: "Customer", value: (o) => o.customerName },
  { label: "Email", value: (o) => o.customerEmail },
  { label: "Status", value: (o) => statusLabel(o.status) },
  {
    label: "Items",
    value: (o) => o.items.map((i) => `${i.name} x${i.qty}`).join("; "),
  },
  { label: "Units", value: (o) => countUnits(o.items) },
  { label: "Total", value: (o) => o.total },
  { label: "Placed at", value: (o) => o.createdAt },
];

const countUnits = (items) => items.reduce((sum, i) => sum + i.qty, 0);

function skeletonHtml() {
  return Array.from(
    { length: 6 },
    () => '<div class="skeleton skeleton--row"></div>',
  ).join("");
}

/* ---------- list ---------- */

function rowHtml(o) {
  const units = countUnits(o.items);
  return `
    <tr>
      <td data-label="Order"><span class="cell-title">${escapeHtml(o.orderNumber)}</span></td>
      <td data-label="Customer">
        ${escapeHtml(o.customerName)}
        ${o.customerEmail ? `<span class="cell-sub">${escapeHtml(o.customerEmail)}</span>` : ""}
      </td>
      <td data-label="Items" class="num">${formatNumber(units)} ${units === 1 ? "unit" : "units"}</td>
      <td data-label="Total" class="num">${formatCurrency(o.total)}</td>
      <td data-label="Status">${statusBadge(o.status)}</td>
      <td data-label="Date">${escapeHtml(formatDateTime(o.createdAt))}</td>
      <td class="actions-cell">
        <button type="button" class="icon-btn icon-btn--sm" data-action="view" data-id="${escapeHtml(o.id)}" aria-label="View order ${escapeHtml(o.orderNumber)}" title="View details">
          <i class="bi bi-eye"></i>
        </button>
      </td>
    </tr>`;
}

function tableHtml(orders) {
  return `
    <div class="table-wrap">
      <table class="table table--responsive">
        <thead>
          <tr>
            <th>Order</th><th>Customer</th><th class="num">Items</th>
            <th class="num">Total</th><th>Status</th><th>Date</th>
            <th><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>${orders.map(rowHtml).join("")}</tbody>
      </table>
    </div>`;
}

/* ---------- create order form ---------- */

function fieldHtml({ name, label, control, hint = "", full = false }) {
  return `
    <div class="field${full ? " field--full" : ""}" data-field="${name}">
      <label class="field__label" for="of-${name}">${label}</label>
      ${control}
      ${hint ? `<p class="field__hint">${hint}</p>` : ""}
      <p class="field__error" id="of-${name}-error" role="alert"></p>
    </div>`;
}

function productOptionsHtml(products) {
  return [
    '<option value="">Select product</option>',
    ...products.map((p) => {
      const out = p.stock <= 0;
      const text = `${p.name} — ${p.sku} (${out ? "out of stock" : `${formatNumber(p.stock)} in stock`})`;
      return `<option value="${escapeHtml(p.id)}"${out ? " disabled" : ""}>${escapeHtml(text)}</option>`;
    }),
  ].join("");
}

function lineRowHtml(optionsHtml) {
  return `
    <div class="line-row" data-line>
      <div class="line-row__product">
        <select class="select" name="productId" aria-label="Product">${optionsHtml}</select>
        <span class="line-row__hint" data-hint></span>
      </div>
      <input class="input" name="qty" type="number" inputmode="numeric" min="1" step="1" value="1" aria-label="Quantity" />
      <span class="line-row__total" data-line-total>—</span>
      <button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-action="remove-line" aria-label="Remove item" title="Remove item">
        <i class="bi bi-x-lg"></i>
      </button>
    </div>`;
}

function orderFormHtml(products) {
  const required = '<span class="req" aria-hidden="true">*</span>';
  const options = productOptionsHtml(products);
  return `
    <form id="orderForm" class="form" novalidate>
      ${fieldHtml({
        name: "customerName",
        label: `Customer name ${required}`,
        control: `<input class="input" id="of-customerName" name="customerName" type="text" maxlength="100" autocomplete="off" aria-describedby="of-customerName-error" data-autofocus />`,
      })}
      ${fieldHtml({
        name: "customerEmail",
        label: "Customer email",
        hint: "Optional.",
        control: `<input class="input" id="of-customerEmail" name="customerEmail" type="email" maxlength="120" autocomplete="off" aria-describedby="of-customerEmail-error" />`,
      })}

      <div class="field field--full" data-field="items">
        <span class="field__label">Items ${required}</span>
        <div class="order-lines" id="orderLines" data-options="${escapeHtml(options)}">
          ${lineRowHtml(options)}
        </div>
        <button type="button" class="btn btn--secondary btn--sm" data-action="add-line">
          <i class="bi bi-plus-lg"></i> Add item
        </button>
        <p class="field__error" id="of-items-error" role="alert"></p>
      </div>

      <div class="order-total field--full">
        <span>Order total</span>
        <strong id="orderTotal">${formatCurrency(0)}</strong>
      </div>
    </form>`;
}

/* ---------- details ---------- */

function itemsTableHtml(order) {
  const rows = order.items
    .map(
      (i) => `
      <tr>
        <td data-label="Product"><span class="cell-title">${escapeHtml(i.name)}</span></td>
        <td data-label="SKU"><code class="sku">${escapeHtml(i.sku)}</code></td>
        <td data-label="Unit price" class="num">${formatCurrency(i.unitPrice)}</td>
        <td data-label="Qty" class="num">${formatNumber(i.qty)}</td>
        <td data-label="Subtotal" class="num">${formatCurrency(Math.round(i.unitPrice * i.qty * 100) / 100)}</td>
      </tr>`,
    )
    .join("");
  return `
    <div class="table-wrap">
      <table class="table table--responsive">
        <thead>
          <tr><th>Product</th><th>SKU</th><th class="num">Unit price</th><th class="num">Qty</th><th class="num">Subtotal</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function timelineHtml(order) {
  const history = order.statusHistory ?? [
    { status: order.status, at: order.updatedAt },
  ];
  return `
    <ol class="timeline">
      ${history
        .map(
          (h) => `
        <li class="timeline__item">
          ${statusBadge(h.status)}
          <span class="timeline__time">${escapeHtml(formatDateTime(h.at))}</span>
        </li>`,
        )
        .join("")}
    </ol>`;
}

function actionsHtml(order) {
  const next = orderService.getNextStatuses(order.status);
  const canCancel = orderService.canCancel(order);

  if (next.length === 0 && !canCancel) {
    const text =
      order.status === ORDER_STATUS.CANCELLED
        ? "This order is cancelled. Its stock was restored and it can no longer be changed."
        : "This order is completed. It cannot be moved back to Pending or cancelled.";
    return `<p class="order-note"><i class="bi bi-lock"></i> ${escapeHtml(text)}</p>`;
  }

  const advance = next
    .map(
      (s) => `
      <button type="button" class="btn btn--primary" data-action="advance" data-status="${s}">
        <i class="bi bi-arrow-right-circle"></i> Mark as ${escapeHtml(statusLabel(s))}
      </button>`,
    )
    .join("");
  const cancel = canCancel
    ? `<button type="button" class="btn btn--danger" data-action="cancel"><i class="bi bi-x-circle"></i> Cancel order</button>`
    : "";
  return `<div class="order-actions">${advance}${cancel}</div>`;
}

function detailsHtml(order) {
  return `
    <div class="order-detail">
      <dl class="detail-grid">
        <div><dt>Status</dt><dd>${statusBadge(order.status)}</dd></div>
        <div><dt>Customer</dt><dd>${escapeHtml(order.customerName)}</dd></div>
        <div><dt>Email</dt><dd>${order.customerEmail ? escapeHtml(order.customerEmail) : "—"}</dd></div>
        <div><dt>Placed</dt><dd>${escapeHtml(formatDateTime(order.createdAt))}</dd></div>
      </dl>

      <h3 class="detail-heading">Items</h3>
      ${itemsTableHtml(order)}
      <div class="order-total"><span>Order total</span><strong>${formatCurrency(order.total)}</strong></div>

      <h3 class="detail-heading">Status history</h3>
      ${timelineHtml(order)}

      ${actionsHtml(order)}
    </div>`;
}

/* ---------- view ---------- */

export const ordersView = {
  title: "Orders",

  render(outlet) {
    const state = { search: "", status: "all", sort: "newest" };

    outlet.innerHTML = `
      <section class="page" id="ordersPage">
        <div class="page-header">
          <p class="page-header__sub">Create orders, track their status and cancel when needed.</p>
          <div class="page-header__actions">${EXPORT_BUTTON}${NEW_ORDER_BUTTON}</div>
        </div>

        <div class="toolbar">
          <div class="search-field">
            <i class="bi bi-search"></i>
            <input type="search" id="orderSearch" class="input" placeholder="Search by order no., name or email" aria-label="Search orders" autocomplete="off" />
          </div>
          <select id="statusFilter" class="select" aria-label="Filter by status">
            <option value="all">All statuses</option>
            ${Object.values(ORDER_STATUS)
              .map(
                (s) =>
                  `<option value="${s}">${escapeHtml(statusLabel(s))}</option>`,
              )
              .join("")}
          </select>
          <select id="orderSort" class="select" aria-label="Sort orders">
            ${ORDER_SORT_OPTIONS.map((o) => `<option value="${o.value}">${escapeHtml(o.label)}</option>`).join("")}
          </select>
        </div>

        <p class="result-count" id="resultCount" aria-live="polite"></p>
        <div id="orderResults"></div>
      </section>`;

    const root = outlet.querySelector("#ordersPage");
    const results = root.querySelector("#orderResults");
    const countEl = root.querySelector("#resultCount");
    const searchInput = root.querySelector("#orderSearch");
    const statusSelect = root.querySelector("#statusFilter");
    const sortSelect = root.querySelector("#orderSort");

    function renderResults() {
      const total = orderService.count();
      const orders = orderService.list(state);
      countEl.textContent = total
        ? `Showing ${orders.length} of ${total} orders`
        : "";

      if (total === 0) {
        results.innerHTML = stateHtml({
          icon: "bi-receipt",
          title: "No orders yet",
          text: "Create your first order. Stock is reduced automatically.",
          actionHtml: NEW_ORDER_BUTTON,
        });
        return;
      }
      if (orders.length === 0) {
        results.innerHTML = stateHtml({
          icon: "bi-search",
          title: "No matching orders",
          text: "Try a different search term or clear the filters.",
          actionHtml:
            '<button type="button" class="btn btn--secondary" data-action="clear">Clear filters</button>',
        });
        return;
      }
      results.innerHTML = tableHtml(orders);
    }

    function exportCsv() {
      const orders = orderService.list(state);
      if (orders.length === 0) {
        toast.info("No orders to export.");
        return;
      }
      downloadCsv(csvFilename("orders"), toCsv(orders, ORDER_CSV_COLUMNS));
      toast.success(`Exported ${orders.length} orders.`);
    }

    function resetFilters() {
      Object.assign(state, { search: "", status: "all", sort: "newest" });
      searchInput.value = "";
      statusSelect.value = "all";
      sortSelect.value = "newest";
      renderResults();
    }

    /* ----- create ----- */

    function openCreateForm() {
      const products = productService.list({ sort: "name-asc" });
      if (products.length === 0) {
        toast.warning("Add a product first. Orders need products to sell.");
        return;
      }
      if (products.every((p) => p.stock <= 0)) {
        toast.warning("Every product is out of stock. Restock from Inventory.");
        return;
      }

      const modal = openModal({
        title: "New order",
        size: "lg",
        content: orderFormHtml(products),
        footer: `
          <button type="button" class="btn btn--secondary" data-close>Cancel</button>
          <button type="submit" class="btn btn--primary" form="orderForm" id="of-submit">Create order</button>`,
      });

      const form = modal.el.querySelector("#orderForm");
      const submitBtn = modal.el.querySelector("#of-submit");
      const linesEl = modal.el.querySelector("#orderLines");
      const totalEl = modal.el.querySelector("#orderTotal");
      const productsById = new Map(products.map((p) => [p.id, p]));
      modal.el
        .querySelector("[data-close]")
        .addEventListener("click", () => modal.close());

      // Preview shudhu UI-r jonno. Asol check ar price snapshot orderService.create() e hoy.
      function refreshLines() {
        let total = 0;
        linesEl.querySelectorAll("[data-line]").forEach((row) => {
          const product = productsById.get(row.querySelector("select").value);
          const qty = Number(row.querySelector("input").value);
          const hint = row.querySelector("[data-hint]");
          const lineTotal = row.querySelector("[data-line-total]");

          if (!product) {
            hint.textContent = "";
            hint.classList.remove("line-row__hint--error");
            lineTotal.textContent = "—";
            return;
          }
          const valid = Number.isInteger(qty) && qty >= 1;
          const subtotal = valid ? product.price * qty : 0;
          total += subtotal;
          lineTotal.textContent = valid ? formatCurrency(subtotal) : "—";

          const over = valid && qty > product.stock;
          hint.textContent = over
            ? `Only ${formatNumber(product.stock)} available`
            : `${formatNumber(product.stock)} available · ${formatCurrency(product.price)} each`;
          hint.classList.toggle("line-row__hint--error", over);
        });
        totalEl.textContent = formatCurrency(Math.round(total * 100) / 100);
      }

      function readLines() {
        return [...linesEl.querySelectorAll("[data-line]")].map((row) => ({
          productId: row.querySelector("select").value,
          qty: row.querySelector("input").value,
        }));
      }

      form.addEventListener("input", refreshLines);
      form.addEventListener("change", refreshLines);
      form.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn) return;
        if (btn.dataset.action === "add-line") {
          linesEl.insertAdjacentHTML(
            "beforeend",
            lineRowHtml(linesEl.dataset.options),
          );
          linesEl.lastElementChild.querySelector("select").focus();
        } else if (btn.dataset.action === "remove-line") {
          // Kom-pokkhe ekta line thakbe
          if (linesEl.querySelectorAll("[data-line]").length > 1) {
            btn.closest("[data-line]").remove();
            refreshLines();
          }
        }
      });

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        clearErrors(form);
        submitBtn.disabled = true;
        try {
          const data = Object.fromEntries(new FormData(form));
          const { order, lowStockAlerts } = orderService.create({
            customerName: data.customerName,
            customerEmail: data.customerEmail,
            items: readLines(),
          });
          modal.close();
          toast.success(`Order ${order.orderNumber} created. Stock updated.`);
          if (lowStockAlerts.length > 0) {
            toast.warning(
              `Low stock: ${lowStockAlerts.map((a) => `${a.name} (${a.stock} left)`).join(", ")}`,
            );
          }
          resetFilters();
        } catch (err) {
          if (err instanceof ValidationError) showErrors(form, err.errors);
          else reportError(err); // insufficient stock BusinessError ekhane toast hoy
          refreshLines();
        } finally {
          submitBtn.disabled = false;
        }
      });

      refreshLines();
    }

    /* ----- details ----- */

    function openDetails(id) {
      const order = orderService.getById(id);
      if (!order) {
        toast.error("Order not found.");
        renderResults();
        return;
      }

      const modal = openModal({
        title: `Order ${order.orderNumber}`,
        size: "lg",
        content: detailsHtml(order),
        footer: `<button type="button" class="btn btn--secondary" data-close>Close</button>`,
      });
      modal.el
        .querySelector("[data-close]")
        .addEventListener("click", () => modal.close());

      const refresh = () => {
        const fresh = orderService.getById(id);
        if (fresh) modal.body.innerHTML = detailsHtml(fresh);
        renderResults();
      };

      async function advance(current, next) {
        if (next === ORDER_STATUS.COMPLETED) {
          const ok = await confirmDialog({
            title: "Mark as completed?",
            message: `Order ${current.orderNumber} will be completed.\nA completed order cannot be changed or cancelled afterwards.`,
            confirmText: "Mark completed",
            variant: "primary",
          });
          if (!ok) return;
        }
        try {
          orderService.updateStatus(current.id, next);
          toast.success(
            `${current.orderNumber} is now ${statusLabel(next).toLowerCase()}.`,
          );
        } catch (err) {
          reportError(err);
        }
        refresh();
      }

      async function cancelOrder(current) {
        const ok = await confirmDialog({
          title: "Cancel this order?",
          message: `Order ${current.orderNumber} will be cancelled and ${formatNumber(countUnits(current.items))} units will be returned to stock.\nThis cannot be undone.`,
          confirmText: "Cancel order",
        });
        if (!ok) return;
        try {
          const { restoredUnits } = orderService.cancel(current.id);
          toast.success(
            `${current.orderNumber} cancelled. ${formatNumber(restoredUnits)} units restored to stock.`,
          );
        } catch (err) {
          reportError(err);
        }
        refresh();
      }

      let busy = false; // confirm dialog khola thakle double click guard
      modal.body.addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-action]");
        if (!btn || busy) return;
        busy = true;
        try {
          const current = orderService.getById(id);
          if (!current) return;
          if (btn.dataset.action === "advance")
            await advance(current, btn.dataset.status);
          else if (btn.dataset.action === "cancel") await cancelOrder(current);
        } finally {
          busy = false;
        }
      });
    }

    /* ----- page events ----- */

    root.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const { action, id } = btn.dataset;
      if (action === "new") openCreateForm();
      else if (action === "export") exportCsv();
      else if (action === "view") openDetails(id);
      else if (action === "clear") resetFilters();
    });

    searchInput.addEventListener(
      "input",
      debounce(() => {
        state.search = searchInput.value;
        renderResults();
      }, 200),
    );
    statusSelect.addEventListener("change", () => {
      state.status = statusSelect.value;
      renderResults();
    });
    sortSelect.addEventListener("change", () => {
      state.sort = sortSelect.value;
      renderResults();
    });

    results.innerHTML = skeletonHtml();
    setTimeout(() => {
      if (results.isConnected) renderResults();
    }, 350);
  },
};
