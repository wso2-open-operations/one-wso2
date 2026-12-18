/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { saveBlob } from "@utils/saveFile";
import Papa from "papaparse";

/** The type a CSV file is saved as. */
export const CSV_MIME = "text/csv;charset=utf-8";

const BOM = "\uFEFF";
const BYTES_PER_MB = 1048576;

/**
 * A cell `toCsv` writes with a leading `'`: one a spreadsheet could read as a
 * formula, or one that already starts with `'`, so the guard can be undone on read.
 */
const FORMULA_START = /^['=+\-@\t\r]/;
/** A cell written with the formula guard. Its first character is the guard. */
const GUARDED_START = /^'['=+\-@\t\r]/;

/** One data row: its spreadsheet row number (header = 1) and its cells keyed by the names in `columns`. */
export interface CsvRow {
  /** The spreadsheet row number; the header is row 1. */
  rowNumber: number;
  /** The cells, keyed by the names in `columns`. */
  values: Record<string, string>;
}

/** `rowNumber` is null for a file-level error (size, empty, header). */
export interface CsvError {
  /** The spreadsheet row number, or null for a file-level error (size, empty, header). */
  rowNumber: number | null;
  /** What is wrong, for the reader. */
  message: string;
}

/** The rows of a CSV file, or every error found in it. */
export type CsvReadResult = { ok: true; rows: CsvRow[] } | { ok: false; errors: CsvError[] };

/** A record of the file with its spreadsheet row number. */
interface NumberedRecord {
  rowNumber: number;
  cells: string[];
}

/**
 * The CSV text for `header` and `rows`: a BOM, CRLF line endings, and a leading
 * `'` on any cell a spreadsheet could read as a formula or that starts with `'`.
 */
export function toCsv(header: readonly string[], rows: readonly (readonly string[])[]): string {
  const body = Papa.unparse(
    { fields: [...header], data: rows.map((row) => [...row]) },
    { escapeFormulae: FORMULA_START, newline: "\r\n" },
  );
  return BOM + body;
}

/** Saves the CSV text for `header` and `rows` to the reader's downloads as `filename`. */
export function downloadCsv(filename: string, header: readonly string[], rows: readonly (readonly string[])[]): void {
  saveBlob(new Blob([toCsv(header, rows)], { type: CSV_MIME }), filename);
}

/**
 * Reads CSV `text` whose header holds exactly `columns`, in any order and case.
 * Blank header cells are allowed, but a row with a value under one is an error.
 * Blank rows are skipped but still counted, so row numbers match a spreadsheet's.
 * Values keep their spaces; only the formula guard `toCsv` adds is removed.
 */
export function parseCsv(text: string, columns: readonly string[]): CsvReadResult {
  const parsed = Papa.parse<string[]>(text.startsWith(BOM) ? text.slice(BOM.length) : text, {
    delimiter: ",",
    skipEmptyLines: false,
  });
  const errors = quoteErrors(parsed.errors);
  const records = parsed.data
    .map((cells, index) => ({ rowNumber: index + 1, cells }))
    .filter((record) => record.cells.some((cell) => cell.trim() !== ""));

  const [header, ...dataRecords] = records;
  if (!header) {
    return { ok: false, errors: sortByRow([...errors, { rowNumber: null, message: "The file is empty." }]) };
  }

  const headerColumns = matchHeader(header, columns);
  errors.push(...headerColumns.errors);

  const rows: CsvRow[] = [];
  for (const record of dataRecords) {
    const shapeError = rowShapeError(record.cells, header.cells);
    if (shapeError) {
      errors.push({ rowNumber: record.rowNumber, message: shapeError });
      continue;
    }
    rows.push({ rowNumber: record.rowNumber, values: rowValues(record.cells, headerColumns.names) });
  }

  if (errors.length > 0) return { ok: false, errors: sortByRow(errors) };
  return { ok: true, rows };
}

/**
 * Reads a CSV `file` with `parseCsv`, as UTF-8 when its bytes are valid UTF-8
 * and as Windows-1252 otherwise. A file larger than `maxBytes` is rejected
 * without being read.
 */
export async function readCsvFile(
  file: File,
  options: { columns: readonly string[]; maxBytes?: number },
): Promise<CsvReadResult> {
  const { columns, maxBytes } = options;
  if (maxBytes !== undefined && file.size > maxBytes) {
    return {
      ok: false,
      errors: [{ rowNumber: null, message: `Files over ${maxBytes / BYTES_PER_MB} MB can't be imported.` }],
    };
  }
  return parseCsv(decodeCsv(await file.arrayBuffer()), columns);
}

/**
 * The text of CSV `bytes`: UTF-8 when they are valid UTF-8, otherwise
 * Windows-1252, which Excel on Windows writes for a plain "CSV" save.
 */
function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/**
 * One error per row with a quote papaparse couldn't read: a quote after a
 * quoted value's closing quote, or else a quoted value that never closes.
 */
function quoteErrors(parseErrors: Papa.ParseError[]): CsvError[] {
  const messages = new Map<number, string>();
  for (const e of parseErrors) {
    if (e.row === undefined) continue;
    const rowNumber = e.row + 1;
    if (e.code === "InvalidQuotes") messages.set(rowNumber, "Misplaced quote.");
    else if (e.code === "MissingQuotes" && !messages.has(rowNumber)) messages.set(rowNumber, "Unclosed quote.");
  }
  return [...messages].map(([rowNumber, message]) => ({ rowNumber, message }));
}

/** What is wrong with the number or placement of a row's cells, or null when nothing is. */
function rowShapeError(cells: string[], headerCells: string[]): string | null {
  if (cells.length > headerCells.length) return "Row has more cells than the header.";
  const underBlankHeader = cells.some((cell, i) => cell.trim() !== "" && headerCells[i].trim() === "");
  return underBlankHeader ? "Row has a cell with no column name." : null;
}

/**
 * Matches the header's cells against `columns`, ignoring case and surrounding
 * spaces. `names[i]` is the column the header's cell `i` holds, or null for a
 * cell that is blank, unknown or repeated.
 */
function matchHeader(
  header: NumberedRecord,
  columns: readonly string[],
): { names: (string | null)[]; errors: CsvError[] } {
  const byKey = new Map(columns.map((column) => [column.toLowerCase(), column]));
  const seen = new Set<string>();
  const repeated = new Set<string>();
  const errors: CsvError[] = [];
  const headerError = (message: string) => errors.push({ rowNumber: header.rowNumber, message });

  const names = header.cells.map((cell) => {
    const written = cell.trim();
    if (written === "") return null;
    const column = byKey.get(written.toLowerCase());
    if (!column) {
      headerError(`Unknown column: ${written}.`);
      return null;
    }
    if (seen.has(column)) {
      if (!repeated.has(column)) headerError(`Repeated column: ${column}.`);
      repeated.add(column);
      return null;
    }
    seen.add(column);
    return column;
  });

  for (const column of columns) {
    if (!seen.has(column)) headerError(`Missing column: ${column}.`);
  }
  return { names, errors };
}

/** The record's cells keyed by column name, with missing cells as `""` and the formula guard removed. */
function rowValues(cells: string[], names: (string | null)[]): Record<string, string> {
  const values: Record<string, string> = {};
  names.forEach((name, i) => {
    if (name) values[name] = unguard(cells[i] ?? "");
  });
  return values;
}

/** The cell without the leading `'` that `toCsv` adds to formula-like text. */
function unguard(cell: string): string {
  return GUARDED_START.test(cell) ? cell.slice(1) : cell;
}

/** `errors` ordered by row number, file-level errors first, keeping the order within a row. */
function sortByRow(errors: CsvError[]): CsvError[] {
  return [...errors].sort((a, b) => (a.rowNumber ?? 0) - (b.rowNumber ?? 0));
}
