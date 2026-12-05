# AI_USAGE.md

**Tool used:** Claude, for planning, code generation and review.
**Rule I followed:** AI writes a draft like folder structure, best practice, small steps, I read it, run it, and test it before it goes into a commit. Nothing was committed without me understanding it.

## 1. How I worked (workflow)

For every feature I followed the same 6 steps:

| Step | What I did |
|------|------------|
| 1. Requirement analysis | Read the assessment, listed every business rule, and mapped each to the marks table. |
| 2. Planning | Decided architecture, data model and commit order before writing code. |
| 3. Specific generation | Asked AI for one small, well-defined piece at a time, with constraints in the prompt. |
| 4. Build | Integrated the code into my project, one commit per feature. |
| 5. Validation | Reviewed the code line by line, ran automated smoke checks (Node + jsdom), and fixed what was wrong. |
| 6. Manual test | Tested every rule myself in the browser (see section 6). |

## 2. Requirement analysis

Marks: Dashboard 15, Products 15, **Inventory 20, Orders 20**, Activity 10, UI/UX 10, Code/Git/AI 10.
Inventory and Orders are 40% of the marks and contain the hardest rules, so I built and tested the **logic layer first, UI second**.

Business rules I extracted from the assessment:

- Creating an order reduces stock. An order is rejected if stock is not enough.
- Cancelling restores stock. Cancelling twice must restore only once.
- Completed order cannot go back to Pending.
- Stock can never be negative.
- Every important action must write an activity with a description and timestamp.
- Dashboard numbers must be calculated, not stored.

Decisions where the assessment was open (also documented in README):

| Question | My decision | Reason |
|----------|-------------|--------|
| Can a completed order be cancelled? | **No.** Completed and cancelled are terminal states. | Goods are delivered; cancelling would silently inflate stock. |
| Order price changes later? | Order stores a **price snapshot** of each item. | Old order totals must not change when a product price changes. |
| Delete a product used in an order? | **Blocked.** | Otherwise orders would point to a missing product. |
| How can stock be edited? | Only through Inventory adjustments (plus "Initial stock" at creation). | Every change is then in the history log. |
| Is cancelled revenue counted? | **No.** Excluded from revenue and top-selling. | Cancelled sales did not happen. |
| SKU uniqueness | Unique, case-insensitive. | `abc-1` and `ABC-1` are the same SKU in practice. |

## 3. Planning

- **Stack:** HTML, CSS, vanilla ES Modules, localStorage. No build tool, no framework.
- **Layers:** `store` (storage only) → `services` (all business rules, no DOM) → `views` (rendering and events). Services never touch the DOM, so rules can be tested without the UI.
- **Routing:** hash router (`#/orders`) so refresh works on GitHub Pages without server config.
- **Order of work:** structure and design system → router/storage/seed → components → services → UI → polish → docs. 12 commits, one feature each.
- **Atomic order creation:** all stock checks happen first. If any item is short, nothing is deducted and no order is saved.

## 4. Prompts used (specific, with constraints)

> Prompts are shortened. The constraints in each one are what mattered.

1. **Analysis and plan:** "Here is my assessment. Plan a vanilla JS architecture with a service layer separate from UI, a data model, the business rules that carry marks, and a 12-commit plan. Evaluation gives most marks to inventory and orders logic, so plan logic first." (exact text)
2. **Project setup:** "I am on Windows cmd at `P:\Projects\Others_Project`. Give step-by-step commands to create the folder, git init on main, folder structure, and commit 1." (exact text)
3. **Inventory/order services:** "Write `inventoryService.applyMovements` so a batch of stock changes is all-or-nothing, never lets stock go below 0, and writes a stock-log entry with before/after. Then write `orderService.create/cancel/updateStatus` on top of it." (exact text)
4. **Order UI (commit 8):** "Write `ordersView.js` using my existing `openModal`, `confirmDialog`, `toast`, `showErrors` and `escapeHtml`. Needs: search, status filter, sort, create-order modal with multiple items, details modal with status history, confirm before cancel/complete. All user text must be escaped. Do not change `orderService`." (exact text)
5. **Activity log (commit 9):** "Write `activityView.js` using my `activityService`: newest first, filter by group, search, load more 20 at a time, escape descriptions, loading and empty states." (exact text)
6. **Dashboard (commit 10):** "Write `analyticsService` that calculates everything at runtime from orders and products. Revenue and top-selling must exclude cancelled orders. Then the dashboard view with stat cards, recent orders, top-selling and low-stock alerts." (exact text)
7. **Bonus (commit 11):** "Write a CSV export that is safe against formula injection, quotes, commas and newlines, and works in Excel with UTF-8. Add a dark-mode toggle that follows the OS until the user chooses, and avoids a white flash on load." (exact text)

## 5. AI-generated code I used, and what I changed

| Code | What AI gave | What I checked / changed |
|------|--------------|--------------------------|
| `inventoryService.applyMovements` | Batch stock update, all-or-nothing, with log entries | Read it fully. Confirmed negative stock is blocked and that two lines of the same product use a running total. |
| `orderService.create` | Validate, snapshot price, deduct stock, save order, log activity | Confirmed stock is rolled back if saving the order fails. |
| `orderService.cancel` | Restore stock once | Added/kept two guards (status and `stockRestored`) and a fresh read from storage. See section 5.1. |
| `escapeHtml` + all views | Escape every user value placed into `innerHTML` | Tested with `<b>` and `<img onerror>` input. Nothing renders as HTML. |
| `analyticsService` | Runtime calculation of totals, top-selling, low-stock | Simplified an over-complicated line. See section 5.2. |
| `csv.js` | CSV builder with quote escaping | Kept the formula-injection guard (cells starting with `= + - @`) and the UTF-8 BOM. Numbers are not prefixed, so `-5` stays `-5`. |
| `theme.js` | Toggle with localStorage | Kept "follow OS until user chooses". Added a tiny inline script in `<head>` to stop the white flash. |

### 5.1 Incorrect AI suggestion: silent return on duplicate cancel

- **Suggestion:** in the plan, duplicate cancel was handled as `if (order.status === 'cancelled') return`.
- **Why it is wrong:** stock would not be restored twice, which is correct. But the UI would still show "Order cancelled successfully" and would still write a second activity log entry, so the user and the log are both misled.
- **What I did:** `cancel()` now throws a `BusinessError` ("already cancelled, stock was restored once") so the UI shows an error instead. I also kept two guards, `status === 'cancelled'` and the `stockRestored` flag, and the order is read fresh from storage on every call.
- **How I verified:** cancelled an order, cancelled it again, and checked that stock and activity log did not change (automated check, then manually in the browser).

### 5.2 Incorrect AI suggestion: over-complicated summary code

- **Suggestion:** the first draft of `getSummary()` computed active orders with a convoluted ternary that recalculated the same filter several times.
- **Why it is wrong:** the result was correct but hard to read and easy to break. I could not explain it in one sentence, so I would not submit it.
- **What I did:** rewrote it with one small `isActive(order)` helper, used by revenue, top-selling and counts.
- **How I verified:** compared dashboard revenue with a manual sum of non-cancelled orders, then cancelled an order and confirmed revenue dropped by exactly that order's total.

## 6. How I tested

**Automated smoke checks** (Node + jsdom, run during development): over-stock order rejected with stock untouched, stock reduced on create, stock restored on cancel, second cancel blocked with no double restore, completed → pending blocked, XSS input escaped, search/filter, activity pagination, revenue excludes cancelled, CSV escaping, theme toggle persists.

**Manual browser tests** (I ran these myself; tick after running):

| # | Test | Expected | Result |
|---|------|----------|--------|
| 1 | Create order with qty > stock | Error shown, stock unchanged, no order created | [ okay ] |
| 2 | Order with 2 products where 1 is short | Nothing deducted for either product | [ okay ] |
| 3 | Create valid order | Stock reduces, activity logged, dashboard updates | [ okay ] |
| 4 | Cancel an order | Stock restored, status Cancelled, activity logged | [ okay ] |
| 5 | Cancel same order again (also via a second tab) | Error, stock not restored twice | [ okay ] |
| 6 | Move completed order to Pending | Blocked, no button offered | [ okay ] |
| 7 | Decrease stock below 0 in Inventory | Blocked with message | [ okay ] |
| 8 | Change product price after an order | Old order total unchanged | [ okay ] |
| 9 | Delete a product used in an order | Blocked | [ okay ] |
| 10 | Duplicate SKU in different case | Rejected | [ okay ] |
| 11 | Refresh the page | All data persists | [ okay ] |
| 12 | Dashboard after cancel | Revenue and top-selling exclude it | [ okay ] |
| 13 | Enter `<img src=x onerror=alert(1)>` as customer name | Shown as text, no alert | [ okay ] |
| 14 | Dark mode toggle, then refresh | Theme persists, no white flash | [ okay ] |
| 15 | 360px / 768px / 1024px widths | Layout works, tables become cards on mobile | [ okay ] |
| 16 | CSV export opened in Excel | Correct columns, filtered rows only | [ okay ] |

## 7. What I learned / can explain in the interview

- Why services have no DOM code, and how that made the rules testable.
- Why order creation is all-or-nothing, and how rollback works if saving fails.
- Why cancel needs two guards and a fresh read, and why it throws instead of returning silently.
- Why orders store a price snapshot.
- How `escapeHtml` prevents XSS, and where `innerHTML` is still used.
- How CSV injection works and why cells starting with `=` are prefixed.