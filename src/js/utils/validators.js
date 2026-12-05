import { CATEGORIES } from "../config/constants.js";

const SKU_PATTERN = /^[A-Z0-9][A-Z0-9_-]{1,29}$/;
const LIMITS = Object.freeze({
  nameMin: 2,
  nameMax: 100,
  priceMax: 10_000_000,
  countMax: 1_000_000,
});

function toNumber(value) {
  if (value === null || value === undefined) return NaN;
  const text = String(value).trim();
  return text === "" ? NaN : Number(text);
}

function hasMaxTwoDecimals(n) {
  return Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
}

export function checkWholeNumber(raw, label, max) {
  const n = toNumber(raw);
  if (Number.isNaN(n)) return { error: `${label} is required.` };
  if (!Number.isInteger(n))
    return { error: `${label} must be a whole number.` };
  if (n < 0) return { error: `${label} cannot be negative.` };
  if (n > max)
    return { error: `${label} cannot exceed ${max.toLocaleString("en-US")}.` };
  return { value: n };
}

export const hasErrors = (errors) => Object.keys(errors).length > 0;

/**
 * @returns {{ errors: Record<string,string>, values: object }}
 * values: trimmed/normalized, shudhu valid field thake
 */
export function validateProduct(input, { includeStock = true } = {}) {
  const errors = {};
  const values = {};

  values.name = String(input.name ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (!values.name) errors.name = "Product name is required.";
  else if (values.name.length < LIMITS.nameMin)
    errors.name = `Name must be at least ${LIMITS.nameMin} characters.`;
  else if (values.name.length > LIMITS.nameMax)
    errors.name = `Name cannot exceed ${LIMITS.nameMax} characters.`;

  values.sku = String(input.sku ?? "")
    .trim()
    .toUpperCase();
  if (!values.sku) errors.sku = "SKU is required.";
  else if (!SKU_PATTERN.test(values.sku)) {
    errors.sku =
      "SKU must be 2–30 characters: letters, numbers, hyphen or underscore.";
  }

  values.category = String(input.category ?? "").trim();
  if (!values.category) errors.category = "Please select a category.";
  else if (!CATEGORIES.includes(values.category))
    errors.category = "Invalid category.";

  const price = toNumber(input.price);
  if (Number.isNaN(price)) errors.price = "Price is required.";
  else if (!Number.isFinite(price) || price <= 0)
    errors.price = "Price must be greater than 0.";
  else if (price > LIMITS.priceMax) errors.price = "Price is too large.";
  else if (!hasMaxTwoDecimals(price))
    errors.price = "Price can have at most 2 decimal places.";
  else values.price = Math.round(price * 100) / 100;

  if (includeStock) {
    const result = checkWholeNumber(
      input.stock,
      "Stock quantity",
      LIMITS.countMax,
    );
    if (result.error) errors.stock = result.error;
    else values.stock = result.value;
  }

  const threshold = checkWholeNumber(
    input.lowStockThreshold,
    "Low-stock threshold",
    LIMITS.countMax,
  );
  if (threshold.error) errors.lowStockThreshold = threshold.error;
  else values.lowStockThreshold = threshold.value;

  return { errors, values };
}
