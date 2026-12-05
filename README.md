# StockFlow - Smart Inventory & Order Management System

An internal admin tool for a fictional e-commerce business: manage products, track stock, process orders, and see live business numbers. Built with **plain HTML, CSS and vanilla JavaScript (ES modules)**. Data is stored in the browser's **localStorage**. No framework and no build step.

- **Live demo:** <https://stock-flow-by-mahmud.netlify.app/>
- **Repository:** <https://github.com/dear-mahmud-bd/stockflow>
- **AI usage report:** [AI_USAGE.md](./AI_USAGE.md)

> All data is fictional demo data. No real customer data or credentials are used.

## Screenshots

| Dashboard                                       | Dashboard (dark)                                          |
| ----------------------------------------------- | --------------------------------------------------------- |
| ![Dashboard](docs/screenshots/01-dashboard.png) | ![Dashboard dark](docs/screenshots/02-dashboard-dark.png) |

| Products                                      | Inventory                                       |
| --------------------------------------------- | ----------------------------------------------- |
| ![Products](docs/screenshots/03-products.png) | ![Inventory](docs/screenshots/04-inventory.png) |

| Orders                                    | New order                                       |
| ----------------------------------------- | ----------------------------------------------- |
| ![Orders](docs/screenshots/05-orders.png) | ![New order](docs/screenshots/06-new-order.png) |

| Order details                                           | Activity log                                      |
| ------------------------------------------------------- | ------------------------------------------------- |
| ![Order details](docs/screenshots/07-order-details.png) | ![Activity log](docs/screenshots/08-activity.png) |

| Mobile                                    |
| ----------------------------------------- |
| ![Mobile](docs/screenshots/09-mobile.png) |

## Features

**Dashboard**

- Total products, total orders, total revenue, low-stock count
- Recent orders, top-selling products, low-stock and out-of-stock alerts
- Every number is calculated at runtime from products and orders. Nothing is stored.

**Products**

- Add, edit, delete, search by name or SKU, filter by category, sort by price, stock, name or date
- Validation: unique SKU (case-insensitive), price > 0 (max 2 decimals), stock is a whole number ≥ 0
- Export the current (filtered) list to CSV

**Inventory**

- Current stock with In stock / Low stock / Out of stock status
- Increase or decrease stock with an optional reason, and set a low-stock threshold per product
- Adjustment history per product and overall. Order and cancel movements are logged too.
- Stock can never go below 0 (blocked in the service layer, not only in the form)

**Orders**

- Create orders with multiple items, view details, search, filter by status, sort
- Status flow: Pending → Processing → Shipped → Completed, with a status history timeline
- Cancel with confirmation. Stock is restored exactly once.
- Export the current (filtered) list to CSV

**Activity log**

- Product created/updated/deleted, stock adjustments, order created, status changed, order cancelled
- Each entry has a description and timestamp. Newest first, search, filter by group, load more.

**UI/UX**

- Responsive at desktop, tablet and mobile (breakpoints 640px and 1024px). Tables become card lists on mobile.
- Loading skeletons, empty states, success/error toasts, confirm dialogs before destructive actions
- Dark mode (follows the OS until you choose, then remembers your choice)

## Business rules and decisions

| Rule                                    | How it works                                                                                                                                                                            |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Order creation is atomic                | All stock is checked first. If any item is short, nothing is deducted and no order is saved. If saving the order fails after deducting, stock is rolled back.                           |
| Not enough stock                        | The order is rejected with a message naming the product, the requested quantity and the available quantity.                                                                             |
| Cancel restores stock                   | Every item's quantity is returned to stock and logged.                                                                                                                                  |
| Cancel is idempotent                    | Two guards: `status === "cancelled"` and the `stockRestored` flag. The order is read fresh from storage on every call, and a repeated cancel shows an error instead of restoring again. |
| Status transitions                      | Defined in one map in `src/js/config/constants.js`. `completed` and `cancelled` are terminal, so a completed order cannot go back to Pending.                                           |
| **Can a completed order be cancelled?** | **No.** A completed order is delivered, so cancelling it would put stock back that is no longer in the warehouse. Use a new order/return process outside this app.                      |
| Price snapshot                          | Each order item stores the unit price at the time of purchase. Changing a product price later does not change old orders.                                                               |
| Stock edits                             | Stock changes only through Inventory adjustments (and "Initial stock" when a product is created), so the history is always complete. The product edit form has no stock field.          |
| Product delete                          | Blocked if the product is in any order, so orders never point to a missing product. Set its stock to 0 instead.                                                                         |
| Revenue / top-selling                   | Cancelled orders are excluded.                                                                                                                                                          |
| Low stock                               | `stock = 0` is Out of stock. `stock <= threshold` is Low stock. Otherwise In stock.                                                                                                     |
| XSS                                     | Every user-entered value placed into `innerHTML` goes through `escapeHtml()`.                                                                                                           |
| CSV safety                              | Cells starting with `=`, `+`, `-` or `@` are prefixed with `'` so spreadsheets do not run them as formulas.                                                                             |

## Tech stack

HTML5, CSS3 (custom properties for the design system), vanilla JavaScript (ES2020+ modules), localStorage, Git/GitHub. [Bootstrap Icons](https://icons.getbootstrap.com/) via CDN for icons only.

## Architecture

Three layers with a one-way dependency: **views → services → store**.

```
index.html
src/
├── css/
│   ├── tokens.css        design tokens: colors, spacing, dark theme variables
│   ├── base.css          reset and typography
│   ├── layout.css        sidebar, topbar, breakpoints
│   ├── components.css    buttons, forms, tables, modal, toast, badges
│   └── pages.css         page-specific styles (orders, activity, dashboard)
└── js/
    ├── main.js           bootstrap: seed data, theme, router
    ├── router.js         hash router (#/dashboard, #/products, ...)
    ├── config/           constants: statuses, transitions map, storage keys
    ├── store/            storage.js (safe localStorage), db.js, seed.js
    ├── services/         business rules, no DOM code
    │   ├── productService.js
    │   ├── inventoryService.js   stock movements (all-or-nothing)
    │   ├── orderService.js       create / status / cancel
    │   ├── activityService.js
    │   └── analyticsService.js   dashboard numbers
    ├── views/            page rendering and events
    ├── components/       modal, confirm, toast, form helpers, theme, shell
    └── utils/            validators, format, escapeHtml, csv, stock, id
```

Why this shape: services contain every business rule and never touch the DOM. So a rule such as "cancel restores stock once" lives in one place and works the same no matter which screen calls it.

### Data model (localStorage keys under `stockflow:`)

```js
product:  { id, name, sku, category, price, stock, lowStockThreshold, createdAt, updatedAt }
order:    { id, orderNumber, customerName, customerEmail,
            items: [{ productId, name, sku, unitPrice, qty }],
            total, status, stockRestored, statusHistory: [{ status, at }],
            createdAt, updatedAt }
stockLog: { id, productId, type: "initial|increase|decrease|order|cancel", qty, before, after, reason, at }
activity: { id, type, description, at }
```

## Run locally

The app uses ES modules, so opening `index.html` by double-click (`file://`) will not work. Serve the folder over HTTP:

```bash
git clone https://github.com/dear-mahmud-bd/stockflow.git
cd stockflow

# Option 1: VS Code -> install "Live Server" -> right-click index.html -> Open with Live Server
# Option 2: Node.js
npx serve .
# Option 3: Python
python -m http.server 5500
```

Then open the URL shown (for example `http://localhost:5500`). No install or build step is needed.

### Reset demo data

Open DevTools → Console, run `localStorage.clear()`, then reload. The app seeds fresh demo products and orders.

## Deployment

Hosted on GitHub Pages (Settings → Pages → Deploy from branch → `main` / root). The hash router (`#/orders`) means refreshing any page works without server rewrite rules. All asset paths are relative.

## Manual test checklist

The full test table with results is in [AI_USAGE.md](./AI_USAGE.md#6-how-i-tested). Key cases: order with more than available stock, duplicate cancel, completed → pending, negative stock, price change after order, deleting a product that is in an order, data persisting after refresh.

## Known limitations

- Data lives in one browser's localStorage: no multi-user sync, no backend, no login.
- Orders and the activity log are capped by browser storage (the activity log keeps the latest 1000 entries).
- CSV import is not implemented.
