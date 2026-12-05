import { CATEGORIES } from "../config/constants.js";
import { clearErrors, reportError, showErrors } from "../components/form.js";
import { confirmDialog } from "../components/confirm.js";
import { openModal } from "../components/modal.js";
import { toast } from "../components/toast.js";
import { productService, SORT_OPTIONS } from "../services/productService.js";
import { debounce, escapeHtml, stateHtml } from "../utils/dom.js";
import { ValidationError } from "../utils/errors.js";
import { formatCurrency, formatNumber } from "../utils/format.js";
import { getStockStatus, STOCK_STATUS_META } from "../utils/stock.js";
import { csvFilename, downloadCsv, toCsv } from "../utils/csv.js";

const ADD_BUTTON = `<button type="button" class="btn btn--primary" data-action="add"><i class="bi bi-plus-lg"></i> Add product</button>`;

const EXPORT_BUTTON = `<button type="button" class="btn btn--secondary" data-action="export"><i class="bi bi-download"></i> Export CSV</button>`;

const PRODUCT_CSV_COLUMNS = [
  { label: "Name", value: (p) => p.name },
  { label: "SKU", value: (p) => p.sku },
  { label: "Category", value: (p) => p.category },
  { label: "Price", value: (p) => p.price },
  { label: "Stock", value: (p) => p.stock },
  { label: "Low-stock threshold", value: (p) => p.lowStockThreshold },
  { label: "Status", value: (p) => STOCK_STATUS_META[getStockStatus(p)].label },
];

function skeletonHtml() {
  return Array.from(
    { length: 6 },
    () => '<div class="skeleton skeleton--row"></div>',
  ).join("");
}

function rowHtml(p) {
  const meta = STOCK_STATUS_META[getStockStatus(p)];
  const name = escapeHtml(p.name);
  return `
    <tr>
      <td data-label="Product"><span class="cell-title">${name}</span></td>
      <td data-label="SKU"><code class="sku">${escapeHtml(p.sku)}</code></td>
      <td data-label="Category">${escapeHtml(p.category)}</td>
      <td data-label="Price" class="num">${formatCurrency(p.price)}</td>
      <td data-label="Stock" class="num">${formatNumber(p.stock)}</td>
      <td data-label="Status"><span class="badge badge--${meta.badge}">${meta.label}</span></td>
      <td class="actions-cell">
        <button type="button" class="icon-btn icon-btn--sm" data-action="edit" data-id="${p.id}" aria-label="Edit ${name}" title="Edit">
          <i class="bi bi-pencil"></i>
        </button>
        <button type="button" class="icon-btn icon-btn--sm icon-btn--danger" data-action="delete" data-id="${p.id}" aria-label="Delete ${name}" title="Delete">
          <i class="bi bi-trash"></i>
        </button>
      </td>
    </tr>`;
}

function tableHtml(products) {
  return `
    <div class="table-wrap">
      <table class="table table--responsive">
        <thead>
          <tr>
            <th>Product</th><th>SKU</th><th>Category</th>
            <th class="num">Price</th><th class="num">Stock</th><th>Status</th>
            <th><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>${products.map(rowHtml).join("")}</tbody>
      </table>
    </div>`;
}

function fieldHtml({ name, label, control, hint = "", full = false }) {
  return `
    <div class="field${full ? " field--full" : ""}" data-field="${name}">
      <label class="field__label" for="pf-${name}">${label}</label>
      ${control}
      ${hint ? `<p class="field__hint">${hint}</p>` : ""}
      <p class="field__error" id="pf-${name}-error" role="alert"></p>
    </div>`;
}

function formHtml(product) {
  const v = product ?? {
    name: "",
    sku: "",
    category: "",
    price: "",
    stock: 0,
    lowStockThreshold: 10,
  };
  const required = '<span class="req" aria-hidden="true">*</span>';
  const describedBy = (name) => `aria-describedby="pf-${name}-error"`;

  const categoryOptions = [
    '<option value="">Select category</option>',
    ...CATEGORIES.map(
      (c) =>
        `<option value="${escapeHtml(c)}"${c === v.category ? " selected" : ""}>${escapeHtml(c)}</option>`,
    ),
  ].join("");

  const stockField = product
    ? `<div class="field">
         <span class="field__label">Current stock</span>
         <p class="readonly">${formatNumber(product.stock)} units</p>
         <p class="field__hint">Change stock from the Inventory page so it is recorded in history.</p>
       </div>`
    : fieldHtml({
        name: "stock",
        label: `Initial stock ${required}`,
        control: `<input class="input" id="pf-stock" name="stock" type="number" inputmode="numeric" min="0" step="1" value="${escapeHtml(v.stock)}" ${describedBy("stock")} />`,
      });

  return `
    <form id="productForm" class="form" novalidate>
      ${fieldHtml({
        name: "name",
        label: `Product name ${required}`,
        full: true,
        control: `<input class="input" id="pf-name" name="name" type="text" maxlength="100" autocomplete="off" value="${escapeHtml(v.name)}" ${describedBy("name")} data-autofocus />`,
      })}
      ${fieldHtml({
        name: "sku",
        label: `SKU ${required}`,
        hint: "Unique. Letters, numbers, - and _ only.",
        control: `<input class="input" id="pf-sku" name="sku" type="text" maxlength="30" autocomplete="off" value="${escapeHtml(v.sku)}" ${describedBy("sku")} />`,
      })}
      ${fieldHtml({
        name: "category",
        label: `Category ${required}`,
        control: `<select class="select" id="pf-category" name="category" ${describedBy("category")}>${categoryOptions}</select>`,
      })}
      ${fieldHtml({
        name: "price",
        label: `Price (BDT) ${required}`,
        control: `<input class="input" id="pf-price" name="price" type="number" inputmode="decimal" min="0" step="0.01" value="${escapeHtml(v.price)}" ${describedBy("price")} />`,
      })}
      ${stockField}
      ${fieldHtml({
        name: "lowStockThreshold",
        label: `Low-stock threshold ${required}`,
        full: true,
        hint: "Product is flagged as low stock when stock is at or below this number.",
        control: `<input class="input" id="pf-lowStockThreshold" name="lowStockThreshold" type="number" inputmode="numeric" min="0" step="1" value="${escapeHtml(v.lowStockThreshold)}" ${describedBy("lowStockThreshold")} />`,
      })}
    </form>`;
}

export const productsView = {
  title: "Products",

  render(outlet) {
    const state = { search: "", category: "all", sort: "name-asc" };

    outlet.innerHTML = `
      <section class="page" id="productsPage">
        <div class="page-header">
          <p class="page-header__sub">Manage your catalog, pricing and SKUs.</p>
          <div class="page-header__actions">${EXPORT_BUTTON}${ADD_BUTTON}</div>
        </div>

        <div class="toolbar">
          <div class="search-field">
            <i class="bi bi-search"></i>
            <input type="search" id="productSearch" class="input" placeholder="Search by name or SKU" aria-label="Search products" autocomplete="off" />
          </div>
          <select id="categoryFilter" class="select" aria-label="Filter by category">
            <option value="all">All categories</option>
            ${CATEGORIES.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}
          </select>
          <select id="sortSelect" class="select" aria-label="Sort products">
            ${SORT_OPTIONS.map((o) => `<option value="${o.value}">${o.label}</option>`).join("")}
          </select>
        </div>

        <p class="result-count" id="resultCount" aria-live="polite"></p>
        <div id="productResults"></div>
      </section>`;

    // Listener gulo section-er upor, outlet-er upor na, nahole navigate korle jome jabe
    const root = outlet.querySelector("#productsPage");
    const results = root.querySelector("#productResults");
    const countEl = root.querySelector("#resultCount");
    const searchInput = root.querySelector("#productSearch");
    const categorySelect = root.querySelector("#categoryFilter");
    const sortSelect = root.querySelector("#sortSelect");

    function renderResults() {
      const total = productService.count();
      const products = productService.list(state);
      countEl.textContent = total
        ? `Showing ${products.length} of ${total} products`
        : "";

      if (total === 0) {
        results.innerHTML = stateHtml({
          icon: "bi-box-seam",
          title: "No products yet",
          text: "Add your first product to start tracking inventory.",
          actionHtml: ADD_BUTTON,
        });
        return;
      }
      if (products.length === 0) {
        results.innerHTML = stateHtml({
          icon: "bi-search",
          title: "No matching products",
          text: "Try a different search term or clear the filters.",
          actionHtml:
            '<button type="button" class="btn btn--secondary" data-action="clear">Clear filters</button>',
        });
        return;
      }
      results.innerHTML = tableHtml(products);
    }

    // Jeta screen-e dekhchho (search/filter/sort shoho) seta-i export hoy
    function exportCsv() {
      const products = productService.list(state);
      if (products.length === 0) {
        toast.info("No products to export.");
        return;
      }
      downloadCsv(
        csvFilename("products"),
        toCsv(products, PRODUCT_CSV_COLUMNS),
      );
      toast.success(`Exported ${products.length} products.`);
    }

    function resetFilters() {
      Object.assign(state, { search: "", category: "all", sort: "name-asc" });
      searchInput.value = "";
      categorySelect.value = "all";
      sortSelect.value = "name-asc";
      renderResults();
    }

    function openProductForm(product = null) {
      const isEdit = Boolean(product);
      const modal = openModal({
        title: isEdit ? "Edit product" : "Add product",
        content: formHtml(product),
        footer: `
          <button type="button" class="btn btn--secondary" data-close>Cancel</button>
          <button type="submit" class="btn btn--primary" form="productForm" id="pf-submit">
            ${isEdit ? "Save changes" : "Add product"}
          </button>`,
      });

      const form = modal.el.querySelector("#productForm");
      const submitBtn = modal.el.querySelector("#pf-submit");
      modal.el
        .querySelector("[data-close]")
        .addEventListener("click", () => modal.close());

      form.addEventListener("submit", (e) => {
        e.preventDefault();
        clearErrors(form);
        submitBtn.disabled = true;

        try {
          const data = Object.fromEntries(new FormData(form));
          if (isEdit) {
            const { product: saved, changes } = productService.update(
              product.id,
              data,
            );
            if (changes.length === 0) toast.info("No changes to save.");
            else toast.success(`"${saved.name}" updated successfully.`);
          } else {
            const created = productService.create(data);
            toast.success(`"${created.name}" added successfully.`);
          }
          modal.close();
          renderResults();
        } catch (err) {
          if (err instanceof ValidationError) showErrors(form, err.errors);
          else reportError(err);
        } finally {
          submitBtn.disabled = false;
        }
      });
    }

    async function handleDelete(id) {
      const product = productService.getById(id);
      if (!product) {
        toast.error("Product not found. It may have been deleted already.");
        renderResults();
        return;
      }

      const confirmed = await confirmDialog({
        title: "Delete product?",
        message: `"${product.name}" (${product.sku}) will be permanently removed.\nThis action cannot be undone.`,
        confirmText: "Delete",
      });
      if (!confirmed) return;

      try {
        productService.remove(id);
        toast.success(`"${product.name}" deleted.`);
      } catch (err) {
        reportError(err);
      }
      renderResults();
    }

    root.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const { action, id } = btn.dataset;

      if (action === "add") openProductForm();
      else if (action === "export") exportCsv();
      else if (action === "clear") resetFilters();
      else if (action === "delete") handleDelete(id);
      else if (action === "edit") {
        const product = productService.getById(id);
        if (product) openProductForm(product);
        else {
          toast.error("Product not found. It may have been deleted.");
          renderResults();
        }
      }
    });

    searchInput.addEventListener(
      "input",
      debounce(() => {
        state.search = searchInput.value;
        renderResults();
      }, 200),
    );
    categorySelect.addEventListener("change", () => {
      state.category = categorySelect.value;
      renderResults();
    });
    sortSelect.addEventListener("change", () => {
      state.sort = sortSelect.value;
      renderResults();
    });

    // localStorage synchronous, tai skeleton ta ekta chhoto delay diye dekhachhi (loading state requirement)
    results.innerHTML = skeletonHtml();
    setTimeout(() => {
      if (results.isConnected) renderResults();
    }, 350);
  },
};
