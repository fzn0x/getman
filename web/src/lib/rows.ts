// Name and value rows written as text: the tables' Bulk edit, and lines
// pasted into a table, as copied from browser dev tools, API docs or a
// spreadsheet.

import type { KeyValue } from "./types";

/**
 * One row from a line: `name: value`, `name=value` (whichever comes
 * first) or a name and value separated by a tab. A line starting with `#`
 * is a row switched off.
 */
export function parseRow(line: string): KeyValue {
  const disabled = line.trimStart().startsWith("#");
  const text = disabled ? line.trimStart().slice(1) : line;
  const tab = text.indexOf("\t");
  const colon = text.indexOf(":");
  const equals = text.indexOf("=");
  const at = tab >= 0 ? tab : colon < 0 ? equals : equals < 0 ? colon : Math.min(colon, equals);
  const name = (at < 0 ? text : text.slice(0, at)).trim();
  const value = at < 0 ? "" : text.slice(at + 1).trim();
  return { name, value, enabled: !disabled };
}

/** One row per line that is not blank. */
export function parseRows(text: string): KeyValue[] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "")
    .map(parseRow);
}

/** Rows as Bulk edit shows them, one `name: value` per line. */
export function rowsText(rows: KeyValue[]): string {
  return rows
    .map((row) => `${row.enabled === false ? "# " : ""}${row.name}: ${row.value}`)
    .join("\n");
}

/**
 * The rows a paste into a name cell stands for: several lines, or one line
 * with a name and a value. `null` for text that is only a name, or a URL.
 */
export function pastedRows(text: string): KeyValue[] | null {
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  if (lines.length > 1) return lines.map(parseRow);
  const line = lines[0] ?? "";
  if (/^[a-z][a-z\d+.-]*:\/\//i.test(line.trim())) return null;
  return /\t|^\s*#?\s*[^\s:=]+\s*[:=]/.test(line) ? [parseRow(line)] : null;
}
