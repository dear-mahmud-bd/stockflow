import { STOCK_LOG_TYPE } from "../config/constants.js";
import { clearErrors, reportError, showErrors } from "../components/form.js";
import { openModal } from "../components/modal.js";
import { toast } from "../components/toast.js";
import {
  inventoryService,
  MAX_REASON_LENGTH,
} from "../services/inventoryService.js";
import { productService, SORT_OPTIONS } from "../services/productService.js";
import { debounce, escapeHtml, stateHtml } from "../utils/dom.js";
import { ValidationError } from "../utils/errors.js";
import { formatDateTime, formatNumber } from "../utils/format.js";
import {
  getStockStatus,
  STOCK_STATUS,
  STOCK_STATUS_META,
} from "../utils/stock.js";

const STOCK_SORTS = SORT_OPTIONS.filter((o) =>
  ["stock-asc", "stock-desc", "name-asc"].includes(o.value),
);

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: STOCK_STATUS.LOW, label: "Low stock" },
  { value: STOCK_STATUS.OUT, label: "Out of stock" },
  { value: STOCK_STATUS.OK, label: "In stock" },
];

const LOG_META = {
  [STOCK_LOG_TYPE.INITIAL]: { label: "Initial stock", badge: "neutral" },
  [STOCK_LOG_TYPE.INCREASE]: { label: "Increase", badge: "success" },
  [STOCK_LOG_TYPE.DECREASE]: { label: "Decrease", badge: "warning" },
  [STOCK_LOG_TYPE.ORDER]: { label: "Order placed", badge: "info" },
  [STOCK_LOG_TYPE.CANCEL]: { label: "Order cancelled", badge: "neutral" },
};

const skeletonHtml = () =>
  Array.from(
    { length: 6 },
    () => '<div class="skeleton skeleton--row"></div>',
  ).join("");

/* ---------- HTML builders ---------- */

function summaryHtml(s) {
  const card = ({ icon, tone, label, value, status }) => {
    const inner = `
      <span class="stat-card__icon stat-card__icon--${tone}"><i class="bi ${icon}"></i></span>
      <span class="stat-card__body">
        <span class="stat-card__label">${label}</span>
        <span class="stat-card__value">${formatNumber(value)}</span>
      </span>`;
    return status
      ? `<button type="button" class="stat-card stat-card--action" data-action="filter-status" data-status="${status}" aria-label="Show ${label.toLowerCase()} products">${inner}</button>`
      : `<div class="stat-card">${inner}</div>`;
  };

  return [
    card({
      icon: "bi-box",
      tone: "primary",
      label: "Total products",
      value: s.totalProducts,
    }),
    card({
      icon: "bi-stack",
      tone: "info",
      label: "Units in stock",
      value: s.totalUnits,
    }),
    card({
      icon: "bi-exclamation-triangle",
      tone: "warning",
      label: "Low stock",
      value: s.low,
      status: STOCK_STATUS.LOW,
    }),
    card({
      icon: "bi-x-octagon",
      tone: "danger",
      label: "Out of stock",
      value: s.out,
      status: STOCK_STATUS.OUT,
    }),
  ].join("");
}

function stockRowHtml(p) {
  const status = getStockStatus(p);
  const meta = STOCK_STATUS_META[status];
  const name = escapeHtml(p.name);
  return `
    <tr>
      <td data-label="Product"><span class="cell-title">${name}</span></td>
      <td data-label="SKU"><code class="sku">${escapeHtml(p.sku)}</code></td>
      <td data-label="Stock" class="num"><span class="stock-num stock-num--${status}">${formatNumber(p.stock)}</span></td>
      <td data-label="Low-stock at" class="num">${formatNumber(p.lowStockThreshold)}</td>
      <td data-label="Status"><span class="badge badge--${meta.badge}">${meta.label}</span></td>
      <td class="actions-cell">
        <button type="button" class="btn btn--secondary btn--sm" data-action="adjust" data-id="${p.id}" aria-label="Adjust stock for ${name}">
          <i class="bi bi-arrow-down-up"></i> Adjust
        </button>
        <button type="button" class="icon-btn icon-btn--sm" data-action="threshold" data-id="${p.id}" aria-label="Set low-stock threshold for ${name}" title="Set threshold">
          <i class="bi bi-sliders"></i>
        </button>
        <button type="button" class="icon-btn icon-btn--sm" data-action="history" data-id="${p.id}" aria-label="View stock history for ${name}" title="Stock history">
          <i class="bi bi-clock-history"></i>
        </button>
      </td>
    </tr>`;
}

function stockTableHtml(products) {
  return `
    <div class="table-wrap">
      <table class="table table--responsive">
        <thead>
          <tr>
            <th>Product</th><th>SKU</th><th class="num">Stock</th><th class="num">Low-stock at</th><th>Status</th>
            <th><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>${products.map(stockRowHtml).join("")}</tbody>
      </table>
    </div>`;
}

function historyRowHtml(e) {
  const meta = LOG_META[e.type] ?? { label: e.type, badge: "neutral" };
  const change = e.after - e.before;
  return `
    <tr>
      <td data-label="Product"><span class="cell-title">${escapeHtml(e.productName)}</span></td>
      <td data-label="Date">${formatDateTime(e.at)}</td>
      <td data-label="Type"><span class="badge badge--${meta.badge}">${meta.label}</span></td>
      <td data-label="Change" class="num"><span class="${change > 0 ? "change--up" : "change--down"}">${change > 0 ? "+" : ""}${formatNumber(change)}</span></td>
      <td data-label="Stock" class="num">${formatNumber(e.before)} → ${formatNumber(e.after)}</td>
      <td data-label="Reason" class="reason">${escapeHtml(e.reason) || "—"}</td>
    </tr>`;
}

function historyTableHtml(entries) {
  return `
    <div class="table-wrap">
      <table class="table table--responsive">
        <thead>
          <tr>
            <th>Product</th><th>Date</th><th>Type</th><th class="num">Change</th><th class="num">Stock</th><th>Reason</th>
          </tr>
        </thead>
        <tbody>${entries.map(historyRowHtml).join("")}</tbody>
      </table>
    </div>`;
}

function fieldHtml({ prefix, name, label, control, hint = "", full = false }) {
  return `
    <div class="field${full ? " field--full" : ""}" data-field="${name}">
      <label class="field__label" for="${prefix}-${name}">${label}</label>
      ${control}
      ${hint ? `<p class="field__hint">${hint}</p>` : ""}
      <p class="field__error" id="${prefix}-${name}-error" role="alert"></p>
    </div>`;
}

function productSummaryHtml(p) {
  return `
    <div class="field field--full">
      <div class="product-summary">
        <div>
          <p class="product-summary__name">${escapeHtml(p.name)}</p>
          <code class="sku">${escapeHtml(p.sku)}</code>
        </div>
        <div class="product-summary__stock">
          <span>Current stock</span>
          <strong>${formatNumber(p.stock)}</strong>
        </div>
      </div>
    </div>`;
}

function adjustFormHtml(p) {
  const req = '<span class="req" aria-hidden="true">*</span>';
  return `
    <form id="adjustForm" class="form" novalidate>
      ${productSummaryHtml(p)}
      <div class="field field--full" data-field="type">
        <span class="field__label" id="af-type-label">Action ${req}</span>
        <div class="segmented" role="radiogroup" aria-labelledby="af-type-label">
          <label class="segmented__item">
            <input type="radio" name="type" value="${STOCK_LOG_TYPE.INCREASE}" checked />
            <span><i class="bi bi-plus-circle"></i> Increase</span>
          </label>
          <label class="segmented__item segmented__item--danger">
            <input type="radio" name="type" value="${STOCK_LOG_TYPE.DECREASE}" />
            <span><i class="bi bi-dash-circle"></i> Decrease</span>
          </label>
        </div>
        <p class="field__error" role="alert"></p>
      </div>
      ${fieldHtml({
        prefix: "af",
        name: "qty",
        label: `Quantity ${req}`,
        control: `<input class="input" id="af-qty" name="qty" type="number" inputmode="numeric" min="1" step="1" value="1" aria-describedby="af-qty-error" data-autofocus />`,
      })}
      ${fieldHtml({
        prefix: "af",
        name: "reason",
        label: "Reason (optional)",
        full: true,
        hint: "e.g. Supplier delivery, damaged goods, stock count correction",
        control: `<input class="input" id="af-reason" name="reason" type="text" maxlength="${MAX_REASON_LENGTH}" autocomplete="off" aria-describedby="af-reason-error" />`,
      })}
      <p class="adjust-preview" id="af-preview" aria-live="polite"></p>
    </form>`;
}

function thresholdFormHtml(p) {
  return `
    <form id="thresholdForm" class="form" novalidate>
      ${productSummaryHtml(p)}
      ${fieldHtml({
        prefix: "tf",
        name: "lowStockThreshold",
        label:
          'Low-stock threshold <span class="req" aria-hidden="true">*</span>',
        full: true,
        hint: "Product is flagged as low stock when stock is at or below this number.",
        control: `<input class="input" id="tf-lowStockThreshold" name="lowStockThreshold" type="number" inputmode="numeric" min="0" step="1" value="${p.lowStockThreshold}" aria-describedby="tf-lowStockThreshold-error" data-autofocus />`,
      })}
    </form>`;
}

/* ---------- View ---------- */

export const inventoryView = {
  title: "Inventory",

  render(outlet) {
    const state = {
      tab: "stock",
      search: "",
      status: "all",
      sort: "stock-asc",
      historyProduct: "all",
    };
    const productOptions = productService.list({ sort: "name-asc" });

    outlet.innerHTML = `
      <section class="page" id="inventoryPage">
        <div class="stats-grid" id="inventorySummary"></div>

        <div class="tabs" role="tablist" aria-label="Inventory sections">
          <button type="button" class="tab active" role="tab" aria-selected="true" aria-controls="stockPanel" data-tab="stock">Current stock</button>
          <button type="button" class="tab" role="tab" aria-selected="false" aria-controls="historyPanel" data-tab="history">Adjustment history</button>
        </div>

        <div id="stockPanel" role="tabpanel">
          <div class="toolbar">
            <div class="search-field">
              <i class="bi bi-search"></i>
              <input type="search" id="stockSearch" class="input" placeholder="Search by name or SKU" aria-label="Search inventory" autocomplete="off" />
            </div>
            <select id="statusFilter" class="select" aria-label="Filter by stock status">
              ${STATUS_FILTERS.map((o) => `<option value="${o.value}">${o.label}</option>`).join("")}
            </select>
            <select id="stockSort" class="select" aria-label="Sort inventory">
              ${STOCK_SORTS.map((o) => `<option value="${o.value}"${o.value === state.sort ? " selected" : ""}>${o.label}</option>`).join("")}
            </select>
          </div>
          <p class="result-count" id="stockCount" aria-live="polite"></p>
          <div id="stockResults"></div>
        </div>

        <div id="historyPanel" role="tabpanel" hidden>
          <div class="toolbar">
            <select id="historyProduct" class="select" aria-label="Filter history by product">
              <option value="all">All products</option>
              ${productOptions.map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (${escapeHtml(p.sku)})</option>`).join("")}
            </select>
          </div>
          <p class="result-count" id="historyCount" aria-live="polite"></p>
          <div id="historyResults"></div>
        </div>
      </section>`;

    const root = outlet.querySelector("#inventoryPage");
    const $ = (selector) => root.querySelector(selector);
    const summaryEl = $("#inventorySummary");
    const stockSearch = $("#stockSearch");
    const statusSelect = $("#statusFilter");
    const sortSelect = $("#stockSort");
    const stockCount = $("#stockCount");
    const stockResults = $("#stockResults");
    const historySelect = $("#historyProduct");
    const historyCount = $("#historyCount");
    const historyResults = $("#historyResults");

    function renderSummary() {
      summaryEl.innerHTML = summaryHtml(inventoryService.getSummary());
    }

    function renderStock() {
      const total = productService.count();
      const listed = productService.list({
        search: state.search,
        sort: state.sort,
      });
      const products = inventoryService.filterByStatus(listed, state.status);
      stockCount.textContent = total
        ? `Showing ${products.length} of ${total} products`
        : "";

      if (total === 0) {
        stockResults.innerHTML = stateHtml({
          icon: "bi-box-seam",
          title: "No products to track",
          text: "Add products first, then manage their stock here.",
          actionHtml:
            '<a class="btn btn--primary" href="#/products">Go to Products</a>',
        });
      } else if (products.length === 0) {
        stockResults.innerHTML = stateHtml({
          icon: "bi-search",
          title: "No matching products",
          text: "Try a different search term or clear the filters.",
          actionHtml:
            '<button type="button" class="btn btn--secondary" data-action="clear">Clear filters</button>',
        });
      } else {
        stockResults.innerHTML = stockTableHtml(products);
      }
    }

    function renderHistory() {
      const { entries, total } = inventoryService.getHistory({
        productId: state.historyProduct,
      });
      historyCount.textContent = total
        ? `Showing ${entries.length} of ${total} entries`
        : "";
      historyResults.innerHTML = entries.length
        ? historyTableHtml(entries)
        : stateHtml({
            icon: "bi-clock-history",
            title: "No stock history yet",
            text: "Stock adjustments, orders and cancellations will appear here.",
          });
    }

    function renderAll() {
      renderSummary();
      renderStock();
      renderHistory();
    }

    function setTab(tab) {
      state.tab = tab;
      root.querySelectorAll("[data-tab]").forEach((btn) => {
        const active = btn.dataset.tab === tab;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-selected", String(active));
      });
      $("#stockPanel").hidden = tab !== "stock";
      $("#historyPanel").hidden = tab !== "history";
    }

    function resetFilters() {
      Object.assign(state, { search: "", status: "all", sort: "stock-asc" });
      stockSearch.value = "";
      statusSelect.value = "all";
      sortSelect.value = "stock-asc";
      renderStock();
    }

    // Duita modal-er common flow: submit -> clear errors -> service call -> error handling
    function openActionModal({
      title,
      content,
      formId,
      submitLabel,
      onSubmit,
    }) {
      const modal = openModal({
        title,
        content,
        footer: `
          <button type="button" class="btn btn--secondary" data-close>Cancel</button>
          <button type="submit" class="btn btn--primary" form="${formId}">${submitLabel}</button>`,
      });
      const form = modal.el.querySelector(`#${formId}`);
      const submitBtn = modal.el.querySelector('button[type="submit"]');
      modal.el
        .querySelector("[data-close]")
        .addEventListener("click", () => modal.close());

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        clearErrors(form);
        submitBtn.disabled = true;
        try {
          onSubmit(Object.fromEntries(new FormData(form)), modal);
        } catch (err) {
          if (err instanceof ValidationError) showErrors(form, err.errors);
          else reportError(err);
        } finally {
          submitBtn.disabled = false;
        }
      });
      return { form, modal };
    }

    function openAdjustModal(product) {
      const { form } = openActionModal({
        title: "Adjust stock",
        content: adjustFormHtml(product),
        formId: "adjustForm",
        submitLabel: "Update stock",
        onSubmit(data, modal) {
          const { entry, product: updated } = inventoryService.adjust({
            productId: product.id,
            ...data,
          });
          const increased = entry.after > entry.before;
          toast.success(
            `Stock ${increased ? "increased" : "decreased"}: ${updated.name} ${entry.before} → ${entry.after}`,
          );

          if (!increased) {
            const status = getStockStatus(updated);
            if (status === STOCK_STATUS.OUT)
              toast.warning(`${updated.name} is now out of stock.`);
            else if (status === STOCK_STATUS.LOW)
              toast.warning(
                `${updated.name} is running low (${entry.after} left).`,
              );
          }
          modal.close();
          renderAll();
        },
      });

      const preview = form.querySelector("#af-preview");
      function updatePreview() {
        const type = form.elements.type.value;
        const raw = form.elements.qty.value.trim();
        const qty = Number(raw);
        preview.classList.remove("adjust-preview--error");

        if (!raw || !Number.isInteger(qty) || qty < 1) {
          preview.textContent = `Current stock: ${formatNumber(product.stock)}`;
          return;
        }
        const next =
          type === STOCK_LOG_TYPE.INCREASE
            ? product.stock + qty
            : product.stock - qty;
        if (next < 0) {
          preview.textContent = `Not enough stock. Only ${formatNumber(product.stock)} units available.`;
          preview.classList.add("adjust-preview--error");
        } else {
          preview.textContent = `New stock: ${formatNumber(next)} (${formatNumber(product.stock)} → ${formatNumber(next)})`;
        }
      }
      form.addEventListener("input", updatePreview);
      form.addEventListener("change", updatePreview);
      updatePreview();
    }

    function openThresholdModal(product) {
      openActionModal({
        title: "Low-stock threshold",
        content: thresholdFormHtml(product),
        formId: "thresholdForm",
        submitLabel: "Save threshold",
        onSubmit(data, modal) {
          const { product: saved, changed } = inventoryService.setThreshold(
            product.id,
            data.lowStockThreshold,
          );
          if (changed)
            toast.success(
              `Threshold for "${saved.name}" set to ${saved.lowStockThreshold}.`,
            );
          else toast.info("No changes to save.");
          modal.close();
          renderAll();
        },
      });
    }

    root.addEventListener("click", (e) => {
      const tabBtn = e.target.closest("[data-tab]");
      if (tabBtn) {
        setTab(tabBtn.dataset.tab);
        return;
      }

      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const { action, id, status } = btn.dataset;

      if (action === "clear") return resetFilters();

      if (action === "filter-status") {
        state.status = status;
        statusSelect.value = status;
        setTab("stock");
        renderStock();
        return;
      }

      const product = productService.getById(id);
      if (!product) {
        toast.error("Product not found. It may have been deleted.");
        renderAll();
        return;
      }

      if (action === "adjust") openAdjustModal(product);
      else if (action === "threshold") openThresholdModal(product);
      else if (action === "history") {
        state.historyProduct = id;
        historySelect.value = id;
        renderHistory();
        setTab("history");
      }
    });

    stockSearch.addEventListener(
      "input",
      debounce(() => {
        state.search = stockSearch.value;
        renderStock();
      }, 200),
    );
    statusSelect.addEventListener("change", () => {
      state.status = statusSelect.value;
      renderStock();
    });
    sortSelect.addEventListener("change", () => {
      state.sort = sortSelect.value;
      renderStock();
    });
    historySelect.addEventListener("change", () => {
      state.historyProduct = historySelect.value;
      renderHistory();
    });

    renderSummary();
    renderHistory();
    stockResults.innerHTML = skeletonHtml();
    setTimeout(() => {
      if (stockResults.isConnected) renderStock();
    }, 350);
  },
};
