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

// @vitest-environment node
// (jsdom's File and Blob have no text() or arrayBuffer(); Node's do.)

import { saveBlob } from "@utils/saveFile";
import Papa from "papaparse";
import { describe, expect, it, vi } from "vitest";
import { CSV_MIME, type CsvReadResult, downloadCsv, parseCsv, readCsvFile, toCsv } from "./csv";

vi.mock("@utils/saveFile", () => ({ saveBlob: vi.fn() }));

const BOM = "\uFEFF";
const COLUMNS = ["Name", "Amount", "Note"];
const HEADER = "Name,Amount,Note";

/** The rows of a result expected to be ok. */
function rowsOf(result: CsvReadResult) {
  if (!result.ok) throw new Error(`Expected ok, got ${JSON.stringify(result.errors)}`);
  return result.rows;
}

/** The errors of a result expected to fail. */
function errorsOf(result: CsvReadResult) {
  if (result.ok) throw new Error("Expected errors, got ok");
  return result.errors;
}

/** The data cells of `csv` as written in the file, with quoting undone but no guard undone. */
function rawCells(csv: string): string[][] {
  return Papa.parse<string[]>(csv.slice(BOM.length), { delimiter: "," }).data.slice(1);
}

/** A `File` of `text` whose `size` reads as `size` and whose `text` and `arrayBuffer` are spies. */
function fileOf(text: string, size: number) {
  const file = new File([text], "rules.csv", { type: "text/csv" });
  Object.defineProperty(file, "size", { value: size });
  const read = vi.fn();
  Object.defineProperty(file, "text", { value: read });
  Object.defineProperty(file, "arrayBuffer", { value: read });
  return { file, read };
}

describe("toCsv", () => {
  it("toCsv starts with a BOM and ends rows with CRLF", () => {
    expect(toCsv(["A", "B"], [["1", "2"], ["3", "4"]])).toBe(`${BOM}A,B\r\n1,2\r\n3,4`);
  });

  it("toCsv quotes cells holding commas, quotes and line breaks", () => {
    expect(toCsv(["A"], [["a,b"], ['say "hi"'], ["one\ntwo"]])).toBe(
      `${BOM}A\r\n"a,b"\r\n"say ""hi"""\r\n"one\ntwo"`,
    );
  });

  it("toCsv guards cells starting with = + - @ tab CR and '", () => {
    const cells = ["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx", "'x", "=\nx"];
    const csv = toCsv(
      ["A"],
      cells.map((c) => [c]),
    );
    expect(rawCells(csv)).toEqual(cells.map((c) => [`'${c}`]));
  });

  it('toCsv leaves other cells, and numbers as text such as "12.50", unguarded', () => {
    expect(toCsv(["A", "B", "C"], [["12.50", "Acme", "a=b"]])).toBe(`${BOM}A,B,C\r\n12.50,Acme,a=b`);
  });
});

describe("parseCsv", () => {
  it("parseCsv round-trips toCsv output exactly", () => {
    const rows = [
      ["=1+1", "+1", "-1"],
      ["@SUM(A1)", "\tx", "\rx"],
      ["'x", "''y", "'=z"],
      ["a,b", 'say "hi"', "one\r\ntwo"],
      ["12.50", "", "  spaced  "],
    ];
    const result = parseCsv(toCsv(COLUMNS, rows), COLUMNS);
    expect(rowsOf(result).map((r) => COLUMNS.map((c) => r.values[c]))).toEqual(rows);
  });

  it("parseCsv matches header columns ignoring case, surrounding spaces and order", () => {
    const result = parseCsv(" note ,NAME,  Amount\r\nn,a,1", COLUMNS);
    expect(rowsOf(result)).toEqual([{ rowNumber: 2, values: { Name: "a", Amount: "1", Note: "n" } }]);
  });

  it("parseCsv reports missing, unknown and repeated columns on row 1", () => {
    const result = parseCsv("Name,Name,Colour\r\na,b,c", COLUMNS);
    expect(errorsOf(result)).toEqual([
      { rowNumber: 1, message: "Repeated column: Name." },
      { rowNumber: 1, message: "Unknown column: Colour." },
      { rowNumber: 1, message: "Missing column: Amount." },
      { rowNumber: 1, message: "Missing column: Note." },
    ]);
  });

  it("parseCsv reports an empty file and a header-only file", () => {
    expect(errorsOf(parseCsv("", COLUMNS))).toEqual([{ rowNumber: null, message: "The file is empty." }]);
    expect(errorsOf(parseCsv(`${BOM}\r\n ,  \r\n`, COLUMNS))).toEqual([
      { rowNumber: null, message: "The file is empty." },
    ]);
    expect(rowsOf(parseCsv(`${BOM}${HEADER}\r\n`, COLUMNS))).toEqual([]);
  });

  it("parseCsv numbers rows as a spreadsheet does, counting skipped blank rows", () => {
    const result = parseCsv(`${HEADER}\r\na,1,x\r\n,,\r\nb,2,y`, COLUMNS);
    expect(rowsOf(result).map((r) => [r.rowNumber, r.values.Name])).toEqual([
      [2, "a"],
      [4, "b"],
    ]);
  });

  it('parseCsv fills missing trailing cells with "" and rejects extra cells', () => {
    expect(rowsOf(parseCsv(`${HEADER}\r\na`, COLUMNS))).toEqual([
      { rowNumber: 2, values: { Name: "a", Amount: "", Note: "" } },
    ]);
    expect(errorsOf(parseCsv(`${HEADER}\r\na,1,x\r\nb,2,y,extra`, COLUMNS))).toEqual([
      { rowNumber: 3, message: "Row has more cells than the header." },
    ]);
  });

  it("parseCsv reports an unclosed quote", () => {
    expect(errorsOf(parseCsv(`${HEADER}\r\na,1,x\r\nb,2,"open`, COLUMNS))).toEqual([
      { rowNumber: 3, message: "Unclosed quote." },
    ]);
  });

  it("parseCsv reports a quote after a quoted value's closing quote", () => {
    expect(errorsOf(parseCsv(`${HEADER}\r\na,"1"2,"x"\r\nb,2,y`, COLUMNS))).toEqual([
      { rowNumber: 2, message: "Misplaced quote." },
    ]);
  });

  it("parseCsv ignores blank header cells but rejects a value under one", () => {
    expect(rowsOf(parseCsv(`${HEADER},\r\na,1,x,`, COLUMNS))).toEqual([
      { rowNumber: 2, values: { Name: "a", Amount: "1", Note: "x" } },
    ]);
    expect(errorsOf(parseCsv(`${HEADER},\r\na,1,x,\r\nb,2,y,oops`, COLUMNS))).toEqual([
      { rowNumber: 3, message: "Row has a cell with no column name." },
    ]);
  });
});

describe("readCsvFile", () => {
  it("readCsvFile rejects a file over maxBytes without reading it", async () => {
    const maxBytes = 5 * 1048576;
    const { file, read } = fileOf(`${HEADER}\r\na,1,x`, maxBytes + 1);
    expect(await readCsvFile(file, { columns: COLUMNS, maxBytes })).toEqual({
      ok: false,
      errors: [{ rowNumber: null, message: "Files over 5 MB can't be imported." }],
    });
    expect(read).not.toHaveBeenCalled();
  });

  it("readCsvFile reads a Windows-1252 file when it isn't valid UTF-8", async () => {
    const ascii = (text: string) => [...new TextEncoder().encode(text)];
    const bytes = new Uint8Array([...ascii(`${HEADER}\r\nCaf`), 0xe9, ...ascii(",1,x")]);
    const file = new File([bytes], "rules.csv", { type: "text/csv" });
    expect(rowsOf(await readCsvFile(file, { columns: COLUMNS }))).toEqual([
      { rowNumber: 2, values: { Name: "Café", Amount: "1", Note: "x" } },
    ]);
  });

  it("readCsvFile parses a file within maxBytes", async () => {
    const file = new File([`${BOM}${HEADER}\r\na,1,x`], "rules.csv", { type: "text/csv" });
    expect(rowsOf(await readCsvFile(file, { columns: COLUMNS, maxBytes: 5 * 1048576 }))).toEqual([
      { rowNumber: 2, values: { Name: "a", Amount: "1", Note: "x" } },
    ]);
  });
});

describe("downloadCsv", () => {
  it("downloadCsv saves a text/csv blob under the given name", async () => {
    downloadCsv("rules.csv", ["A"], [["=x"]]);
    const [blob, name] = vi.mocked(saveBlob).mock.calls[0];
    expect(name).toBe("rules.csv");
    expect(blob.type).toBe(CSV_MIME);
    // Blob.text() drops a leading BOM, so decode the bytes with the BOM kept.
    const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await blob.arrayBuffer());
    expect(text).toBe(toCsv(["A"], [["=x"]]));
  });
});
