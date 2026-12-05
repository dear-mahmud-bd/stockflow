// Excel/Sheets-e formula hishebe cholte pare emon cell (CSV injection) block kora hoy
const FORMULA_START = /^[=+\-@\t\r]/;

function escapeCell(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  // Shudhu string-e: number (jemon negative) ke chhuye lav nei
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  if (/[",\n\r]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

/**
 * @param {object[]} rows
 * @param {{label:string, value:(row:object)=>any}[]} columns
 */
export function toCsv(rows, columns) {
  const header = columns.map((c) => escapeCell(c.label)).join(",");
  const lines = rows.map((row) =>
    columns.map((c) => escapeCell(c.value(row))).join(","),
  );
  return [header, ...lines].join("\r\n");
}

export const csvFilename = (name) =>
  `stockflow-${name}-${new Date().toISOString().slice(0, 10)}.csv`;

export function downloadCsv(filename, csv) {
  // BOM thakle Excel UTF-8 (jemon Bangla naam) thikmoto dekhay
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
