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

import { describe, expect, it } from "vitest";
import {
  type CcSupplierDraft,
  type CcSupplierSaveOp,
  groupSupplierMappings,
  planSupplierSave,
  runSupplierSave,
  SUPPLIER_TEXT_MAX,
  sortSupplierMappings,
  supplierDraftErrorsByKey,
  supplierNameOptions,
  tidySupplierText,
} from "./ccSupplierMappingForm";
import type { CcSupplierMapping } from "./ccTypes";

const unconfigured = (id: number, matchValue: string): CcSupplierMapping => ({
  id,
  matchValue,
  supplierName: null,
  active: false,
});
const configured = (id: number, matchValue: string, supplierName: string, active = true): CcSupplierMapping => ({
  id,
  matchValue,
  supplierName,
  active,
});
const draft = (key: string, matchValue: string, supplierName: string, id?: number): CcSupplierDraft => ({
  id,
  key,
  matchValue,
  supplierName,
});

describe("tidySupplierText", () => {
  it("trims the text and collapses each run of whitespace into one space", () => {
    expect(tidySupplierText("  CONTOSO   *TRIP \t")).toBe("CONTOSO *TRIP");
  });
});

/** One draft's problems, among the other drafts given. */
function draftErrorsAmong(d: CcSupplierDraft, rows: CcSupplierMapping[], others: CcSupplierDraft[]) {
  const errors = supplierDraftErrorsByKey(rows, [...others.filter((o) => o.key !== d.key), d]).get(d.key);
  if (!errors) throw new Error(`No errors for draft ${d.key}`);
  return errors;
}

describe("supplierDraftErrorsByKey", () => {
  const ok = { matchValue: null, supplierName: null };

  it("passes a filled-in draft", () => {
    expect(draftErrorsAmong(draft("n1", "CONTOSO", "Contoso"), [], [])).toEqual(ok);
  });

  it("asks for a match value and a supplier name", () => {
    expect(draftErrorsAmong(draft("n1", "  ", ""), [], [])).toEqual({
      matchValue: "Match value is required",
      supplierName: "Supplier name is required",
    });
  });

  it("allows 100 characters and refuses 101, counted after tidying", () => {
    const max = "A".repeat(SUPPLIER_TEXT_MAX);
    expect(draftErrorsAmong(draft("n1", ` ${max} `, max), [], [])).toEqual(ok);
    expect(draftErrorsAmong(draft("n1", `${max}B`, `${max}B`), [], [])).toEqual({
      matchValue: "Use at most 100 characters",
      supplierName: "Use at most 100 characters",
    });
  });

  it("refuses another row's match value, ignoring case and extra spaces", () => {
    const rows = [configured(1, "Fabrikam.com", "Fabrikam")];
    expect(draftErrorsAmong(draft("n1", " FABRIKAM.COM ", "Fabrikam"), rows, []).matchValue).toBe(
      "Another row has this match value",
    );
  });

  it("refuses another draft's match value", () => {
    const other = draft("n2", "northwind,  inc.", "Northwind");
    expect(draftErrorsAmong(draft("n1", "NORTHWIND, INC.", "Northwind"), [], [other]).matchValue).toBe(
      "Another row has this match value",
    );
  });

  it("does not count the row a draft edits, or the draft itself", () => {
    const rows = [unconfigured(4, "TAILSPIN MKTP")];
    const own = draft("4", "tailspin mktp", "Tailspin", 4);
    expect(draftErrorsAmong(own, rows, [own])).toEqual(ok);
  });

  it("compares with an edited row's new match value, not its stored one", () => {
    const rows = [unconfigured(4, "TAILSPIN")];
    const edit = draft("4", "TAILSPIN MKTP", "Tailspin", 4);
    expect(draftErrorsAmong(draft("n1", "TAILSPIN", "Tailspin"), rows, [edit])).toEqual(ok);
    expect(draftErrorsAmong(draft("n1", "tailspin mktp", "Tailspin"), rows, [edit]).matchValue).toBe(
      "Another row has this match value",
    );
  });
});

describe("supplierDraftErrorsByKey, for many drafts at once", () => {
  it("flags every draft that shares a match value, and leaves the others", () => {
    const rows = [unconfigured(4, "TAILSPIN MKTP"), configured(1, "CONTOSO", "Contoso")];
    const drafts = [
      draft("4", "WINGTIP", "Wingtip", 4),
      draft("n1", "wingtip ", "Wingtip"),
      draft("n2", "TAILSPIN MKTP", "Tailspin"),
      draft("n3", "", ""),
    ];
    const errors = supplierDraftErrorsByKey(rows, drafts);
    expect(errors.get("4")?.matchValue).toBe("Another row has this match value");
    expect(errors.get("n1")?.matchValue).toBe("Another row has this match value");
    // Row 4's stored value doesn't count while its draft renames it.
    expect(errors.get("n2")).toEqual({ matchValue: null, supplierName: null });
    expect(errors.get("n3")).toEqual({
      matchValue: "Match value is required",
      supplierName: "Supplier name is required",
    });
  });
});

describe("planSupplierSave", () => {
  const rows = [unconfigured(4, "TAILSPIN MKTP"), unconfigured(5, "NORTHWIND, INC.")];

  it("puts configurations before adds", () => {
    const drafts = [draft("n1", "CONTOSO", "Contoso"), draft("4", "TAILSPIN MKTP", "Tailspin", 4)];
    expect(planSupplierSave(rows, drafts).map((op) => op.kind)).toEqual(["configure", "add"]);
  });

  it("leaves out an untouched draft", () => {
    expect(planSupplierSave(rows, [draft("5", "NORTHWIND, INC.", "", 5)])).toEqual([]);
  });

  it("sends the match value only when it changed", () => {
    const ops = planSupplierSave(rows, [
      draft("4", "TAILSPIN MKTP", "Tailspin", 4),
      draft("5", "NORTHWIND", "Northwind", 5),
    ]);
    expect(ops).toEqual([
      { kind: "configure", key: "4", id: 4, patch: { supplierName: "Tailspin" } },
      { kind: "configure", key: "5", id: 5, patch: { matchValue: "NORTHWIND", supplierName: "Northwind" } },
    ]);
  });

  // The backend's not-found message then shows under the row, as for any failed row.
  it("still sends a draft whose row has gone, with both fields", () => {
    expect(planSupplierSave(rows, [draft("9", "WINGTIP", "Wingtip", 9)])).toEqual([
      { kind: "configure", key: "9", id: 9, patch: { matchValue: "WINGTIP", supplierName: "Wingtip" } },
    ]);
  });

  // The backend's locked message then shows under the row.
  it("still sends a draft whose row was configured elsewhere, even with the same name", () => {
    const now = [configured(4, "TAILSPIN MKTP", "Tailspin")];
    expect(planSupplierSave(now, [draft("4", "TAILSPIN MKTP", "Tailspin", 4)])).toEqual([
      { kind: "configure", key: "4", id: 4, patch: { supplierName: "Tailspin" } },
    ]);
  });

  it("tidies the texts it sends", () => {
    const ops = planSupplierSave(rows, [
      draft("4", " TAILSPIN   MKTP ", "  Tailspin  Toys ", 4),
      draft("n1", "  CONTOSO  *TRIP ", " Contoso "),
    ]);
    expect(ops).toEqual([
      { kind: "configure", key: "4", id: 4, patch: { supplierName: "Tailspin Toys" } },
      { kind: "add", key: "n1", body: { matchValue: "CONTOSO *TRIP", supplierName: "Contoso" } },
    ]);
  });
});

describe("runSupplierSave", () => {
  const ops: CcSupplierSaveOp[] = [
    { kind: "configure", key: "4", id: 4, patch: { supplierName: "Tailspin" } },
    { kind: "add", key: "n1", body: { matchValue: "CONTOSO", supplierName: "Contoso" } },
    { kind: "add", key: "n2", body: { matchValue: "WINGTIP", supplierName: "Wingtip" } },
  ];

  it("runs every op one at a time, past a failure, and reports each outcome", async () => {
    const ran: string[] = [];
    let running = 0;
    const result = await runSupplierSave(ops, async (op) => {
      running += 1;
      expect(running).toBe(1);
      ran.push(op.key);
      await Promise.resolve();
      running -= 1;
      if (op.key === "n1") throw new Error("A mapping with this match value already exists.");
    });
    expect(ran).toEqual(["4", "n1", "n2"]);
    expect(result).toEqual({
      saved: ["4", "n2"],
      failed: { n1: "A mapping with this match value already exists." },
    });
  });
});

describe("sortSupplierMappings", () => {
  it("sorts by match value A to Z, ignoring case, and leaves the list given as it was", () => {
    const rows = [
      configured(1, "WINGTIP", "Wingtip"),
      unconfigured(2, "TAILSPIN MKTP"),
      configured(3, "fabrikam.com", "Fabrikam"),
      unconfigured(4, "northwind, inc."),
    ];
    expect(sortSupplierMappings(rows).map((r) => r.id)).toEqual([3, 4, 2, 1]);
    expect(rows.map((r) => r.id)).toEqual([1, 2, 3, 4]);
  });
});

describe("groupSupplierMappings", () => {
  const rows = [
    configured(1, "WINGTIP", "Wingtip"),
    unconfigured(2, "TAILSPIN MKTP"),
    configured(3, "fabrikam.com", "Fabrikam", false),
    unconfigured(4, "northwind, inc."),
  ];
  const ids = (list: CcSupplierMapping[]) => list.map((r) => r.id);

  const all = { search: "", showInactive: true };

  it("splits the rows by whether they have a name, in the order given", () => {
    const groups = groupSupplierMappings(rows, all);
    expect(ids(groups.unconfigured)).toEqual([2, 4]);
    expect(ids(groups.configured)).toEqual([1, 3]);
  });

  it("keeps the rows whose match value or supplier name holds the search, ignoring case", () => {
    expect(ids(groupSupplierMappings(rows, { ...all, search: " Northwind " }).unconfigured)).toEqual([4]);
    const byName = groupSupplierMappings(rows, { ...all, search: "fabrikam" });
    expect(ids(byName.configured)).toEqual([3]);
    expect(byName.unconfigured).toEqual([]);
  });

  it("keeps the rows it is told to keep, whatever the search", () => {
    const groups = groupSupplierMappings(rows, { ...all, search: "fabrikam", keep: new Set([4]) });
    expect(ids(groups.unconfigured)).toEqual([4]);
    expect(ids(groups.configured)).toEqual([3]);
  });

  it("leaves out turned-off configured mappings unless asked, but never unconfigured ones", () => {
    const groups = groupSupplierMappings(rows, { ...all, showInactive: false });
    expect(ids(groups.configured)).toEqual([1]);
    expect(ids(groups.unconfigured)).toEqual([2, 4]);
  });
});

describe("supplierNameOptions", () => {
  it("offers each saved name once, ignoring case, keeping the lowest ID's, sorted A to Z", () => {
    const rows = [
      configured(7, "FABRIKAM.COM", "FABRIKAM"),
      configured(2, "WINGTIP", "Wingtip"),
      configured(3, "fabrikam.com", "Fabrikam"),
      unconfigured(4, "TAILSPIN MKTP"),
      configured(5, "contoso.com", "Contoso Ltd", false),
    ];
    expect(supplierNameOptions(rows)).toEqual(["Contoso Ltd", "Fabrikam", "Wingtip"]);
  });

  it("offers nothing when no mapping has a name", () => {
    expect(supplierNameOptions([unconfigured(1, "TAILSPIN MKTP")])).toEqual([]);
  });
});
