// CSV imports (employee-directory, import-policy-lists): parse, check every line, all or nothing.
import { ApiError } from '../core';

export const IMPORT_MAX_ROWS = 500;

// Minimal RFC 4180 reader: quoted fields, "" escapes, CRLF or LF.
export function parseCsv(text: string): string[][] {
  text = text.replace(/^﻿/, ''); // Excel's UTF-8 BOM
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim()));
}

// The data lines of an import body: the header row (first cell `header`) is dropped; cells are trimmed.
export function importLines(body: unknown, header: string): string[][] {
  if (typeof body !== 'string') throw new ApiError(400, 'VALIDATION_FAILED', 'Send the CSV as text/csv', { fields: ['content-type'] });
  let csv = parseCsv(body).map((r) => r.map((v) => v.trim()));
  if (csv[0]?.[0]?.toLowerCase() === header) csv = csv.slice(1);
  if (!csv.length) throw new ApiError(422, 'VALIDATION_FAILED', 'The file has no lines');
  if (csv.length > IMPORT_MAX_ROWS) throw new ApiError(413, 'PAYLOAD_TOO_LARGE', `At most ${IMPORT_MAX_ROWS} rows`);
  return csv;
}

// A line gives one row and key, or several (a department list: one rule per department, policy-import-department-lists).
export type Checked<T> = { row: T | T[]; key: string | string[]; reasons: string[] };

// Lines are 1-based data rows. `repeated` = one of a line's keys twice in the file; `exists` = one is in `taken`.
export function checkLines<T>(csv: string[][], read: (cells: string[]) => Checked<T>, taken: Set<string>) {
  const lines = csv.map(read).map((l) => ({ ...l, keys: ([] as string[]).concat(l.key).filter(Boolean) }));
  const count = new Map<string, number>();
  lines.forEach((l) => l.keys.forEach((k) => count.set(k, (count.get(k) ?? 0) + 1)));
  const invalid: { line: number; reasons: string[] }[] = [];
  lines.forEach((l, i) => {
    const reasons = [...l.reasons];
    if (!reasons.length && l.keys.some((k) => count.get(k)! > 1)) reasons.push('repeated');
    if (!reasons.length && l.keys.some((k) => taken.has(k))) reasons.push('exists');
    if (reasons.length) invalid.push({ line: i + 1, reasons });
  });
  return { rows: lines.flatMap((l) => (Array.isArray(l.row) ? l.row : [l.row])), invalid };
}

// The departments of a line (policy-import-department-lists): the department cell and any cells after it, split on
// commas, so both "Sales, Marketing" in quotes and an unquoted Sales, Marketing work. Trimmed, empty dropped, and a
// name repeated in any case kept once. None = the whole company.
export function departmentList(cells: string[], from: number): string[] {
  const seen = new Map<string, string>();
  for (const d of cells.slice(from).join(',').split(',').map((x) => x.trim()).filter(Boolean))
    if (!seen.has(d.toLowerCase())) seen.set(d.toLowerCase(), d);
  return [...seen.values()];
}

// An employee CSV line (several-departments): name, email, departments, manager email. Departments are split on
// commas, quoted or spilling into later cells; then the last cell is the manager email when it contains @.
export function employeeCells(r: string[]) {
  const [name = '', mail = '', ...rest] = r.map((v) => v.trim());
  const mgr = rest.length > 1 && rest[rest.length - 1].includes('@') ? rest[rest.length - 1] : '';
  return { name, mail, departments: departmentList(mgr ? rest.slice(0, -1) : rest, 0), mgr };
}

export const refuse = (invalid: { line: number; reasons: string[] }[]) => {
  if (invalid.length) throw new ApiError(422, 'VALIDATION_FAILED', 'Invalid rows', { lines: invalid.map((x) => x.line), invalid });
};
