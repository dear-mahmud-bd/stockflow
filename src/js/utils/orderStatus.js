import { escapeHtml } from "./dom.js";

export const ORDER_STATUS_META = Object.freeze({
  pending: { label: "Pending", badge: "warning" },
  processing: { label: "Processing", badge: "info" },
  shipped: { label: "Shipped", badge: "primary" },
  completed: { label: "Completed", badge: "success" },
  cancelled: { label: "Cancelled", badge: "danger" },
});

export const statusLabel = (status) =>
  ORDER_STATUS_META[status]?.label ?? status;

export function statusBadge(status) {
  const meta = ORDER_STATUS_META[status] ?? { label: status, badge: "neutral" };
  return `<span class="badge badge--${meta.badge}">${escapeHtml(meta.label)}</span>`;
}
