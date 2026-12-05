import { ACTIVITY_TYPE } from "../config/constants.js";
import { activityService } from "../services/activityService.js";
import { debounce, escapeHtml, stateHtml } from "../utils/dom.js";
import { formatDateTime } from "../utils/format.js";

const PAGE_SIZE = 20;

// Filter group -> kon kon activity type ei group-e porbe
const GROUPS = Object.freeze({
  all: { label: "All activity", types: null },
  products: {
    label: "Products",
    types: [
      ACTIVITY_TYPE.PRODUCT_CREATED,
      ACTIVITY_TYPE.PRODUCT_UPDATED,
      ACTIVITY_TYPE.PRODUCT_DELETED,
    ],
  },
  inventory: { label: "Inventory", types: [ACTIVITY_TYPE.STOCK_ADJUSTED] },
  orders: {
    label: "Orders",
    types: [
      ACTIVITY_TYPE.ORDER_CREATED,
      ACTIVITY_TYPE.ORDER_STATUS_CHANGED,
      ACTIVITY_TYPE.ORDER_CANCELLED,
    ],
  },
  system: { label: "System", types: [ACTIVITY_TYPE.SYSTEM] },
});

const TYPE_META = Object.freeze({
  [ACTIVITY_TYPE.SYSTEM]: { icon: "bi-gear", tone: "neutral" },
  [ACTIVITY_TYPE.PRODUCT_CREATED]: { icon: "bi-plus-circle", tone: "success" },
  [ACTIVITY_TYPE.PRODUCT_UPDATED]: { icon: "bi-pencil", tone: "info" },
  [ACTIVITY_TYPE.PRODUCT_DELETED]: { icon: "bi-trash", tone: "danger" },
  [ACTIVITY_TYPE.STOCK_ADJUSTED]: { icon: "bi-arrow-down-up", tone: "warning" },
  [ACTIVITY_TYPE.ORDER_CREATED]: { icon: "bi-receipt", tone: "success" },
  [ACTIVITY_TYPE.ORDER_STATUS_CHANGED]: {
    icon: "bi-arrow-repeat",
    tone: "info",
  },
  [ACTIVITY_TYPE.ORDER_CANCELLED]: { icon: "bi-x-circle", tone: "danger" },
});
const FALLBACK_META = { icon: "bi-dot", tone: "neutral" };

function skeletonHtml() {
  return Array.from(
    { length: 6 },
    () => '<div class="skeleton skeleton--row"></div>',
  ).join("");
}

function itemHtml(entry) {
  const meta = TYPE_META[entry.type] ?? FALLBACK_META;
  return `
    <li class="activity__item">
      <span class="activity__icon activity__icon--${meta.tone}" aria-hidden="true"><i class="bi ${meta.icon}"></i></span>
      <div class="activity__body">
        <p class="activity__text">${escapeHtml(entry.description)}</p>
        <time class="activity__time" datetime="${escapeHtml(entry.at)}">${escapeHtml(formatDateTime(entry.at))}</time>
      </div>
    </li>`;
}

export const activityView = {
  title: "Activity Log",

  render(outlet) {
    const state = { search: "", group: "all", visible: PAGE_SIZE };

    outlet.innerHTML = `
      <section class="page" id="activityPage">
        <div class="page-header">
          <p class="page-header__sub">A record of every product, stock and order change.</p>
        </div>

        <div class="toolbar">
          <div class="search-field">
            <i class="bi bi-search"></i>
            <input type="search" id="activitySearch" class="input" placeholder="Search activity" aria-label="Search activity" autocomplete="off" />
          </div>
          <select id="activityGroup" class="select" aria-label="Filter by activity type">
            ${Object.entries(GROUPS)
              .map(
                ([value, g]) =>
                  `<option value="${value}">${escapeHtml(g.label)}</option>`,
              )
              .join("")}
          </select>
        </div>

        <p class="result-count" id="resultCount" aria-live="polite"></p>
        <div id="activityResults"></div>
      </section>`;

    const root = outlet.querySelector("#activityPage");
    const results = root.querySelector("#activityResults");
    const countEl = root.querySelector("#resultCount");
    const searchInput = root.querySelector("#activitySearch");
    const groupSelect = root.querySelector("#activityGroup");

    function filtered(all) {
      const query = state.search.trim().toLowerCase();
      const types = GROUPS[state.group]?.types;
      return all
        .filter((e) => !types || types.includes(e.type))
        .filter((e) => !query || e.description.toLowerCase().includes(query));
    }

    function renderResults() {
      const all = activityService.getAll();
      const entries = filtered(all);
      countEl.textContent = all.length
        ? `Showing ${Math.min(state.visible, entries.length)} of ${entries.length} activities`
        : "";

      if (all.length === 0) {
        results.innerHTML = stateHtml({
          icon: "bi-clock-history",
          title: "No activity yet",
          text: "Product, stock and order changes will appear here.",
        });
        return;
      }
      if (entries.length === 0) {
        results.innerHTML = stateHtml({
          icon: "bi-search",
          title: "No matching activity",
          text: "Try a different search term or clear the filters.",
          actionHtml:
            '<button type="button" class="btn btn--secondary" data-action="clear">Clear filters</button>',
        });
        return;
      }

      const shown = entries.slice(0, state.visible);
      const more =
        entries.length > shown.length
          ? `<div class="load-more"><button type="button" class="btn btn--secondary" data-action="more">Load more (${entries.length - shown.length} left)</button></div>`
          : "";
      results.innerHTML = `
        <ul class="activity">${shown.map(itemHtml).join("")}</ul>
        ${more}`;
    }

    function resetFilters() {
      Object.assign(state, { search: "", group: "all", visible: PAGE_SIZE });
      searchInput.value = "";
      groupSelect.value = "all";
      renderResults();
    }

    root.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      if (btn.dataset.action === "clear") resetFilters();
      else if (btn.dataset.action === "more") {
        state.visible += PAGE_SIZE;
        renderResults();
      }
    });

    searchInput.addEventListener(
      "input",
      debounce(() => {
        state.search = searchInput.value;
        state.visible = PAGE_SIZE;
        renderResults();
      }, 200),
    );
    groupSelect.addEventListener("change", () => {
      state.group = groupSelect.value;
      state.visible = PAGE_SIZE;
      renderResults();
    });

    results.innerHTML = skeletonHtml();
    setTimeout(() => {
      if (results.isConnected) renderResults();
    }, 350);
  },
};
