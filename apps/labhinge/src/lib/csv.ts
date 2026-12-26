/**
 * CSV for exports, safe to open in Excel or Google Sheets.
 *
 * A cell that starts with = + - @ (or a tab or carriage return) is run as a
 * formula by spreadsheets, so a note typed as `=HYPERLINK(...)` would attack
 * whoever opens the export. Such cells get a leading apostrophe, which the
 * spreadsheet hides and treats as "this is text".
 */
type Cell = string | number | boolean | Date | null | undefined;

export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  let text = value instanceof Date ? value.toISOString() : String(value);
  // A negative number is a measurement, not a formula.
  const isNumber = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(text);
  if (!isNumber && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  // A byte-order mark so Excel reads the file as UTF-8 (names with accents, µ, °C).
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
