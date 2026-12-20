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

import { type CsvRow, parseCsv, toCsv } from "@utils/csv";
import { describe, expect, it } from "vitest";
import {
  type CcRuleImportPlan,
  type CcRuleImportStep,
  planRuleImport,
  RULE_CSV_COLUMNS,
  ruleCsvFileName,
  ruleImportCounts,
  ruleImportPreview,
  rulesToCsvRows,
} from "./ccTaggingRuleCsv";
import { ruleToForm, toRuleInput } from "./ccTaggingRuleForm";
import type { CcTaggingRule } from "./ccTypes";

const CARD = "123456";
const OTHER_CARD = "654321";
const OWN_CARDS = [CARD, OTHER_CARD];

const rule = (over: Partial<CcTaggingRule> = {}): CcTaggingRule => ({
  id: 1,
  creditCardId: 10,
  ccNumber: CARD,
  employeeEmail: "jane@example.com",
  supplier: "Uber",
  account: null,
  amountMin: null,
  amountMax: null,
  expenseCategoryLabel: "Office",
  expenseTypeLabel: "Taxi",
  comment: "Client visit",
  subRegion: null,
  productUnit: "IAM",
  businessUnit: "Products",
  source: "manual",
  active: true,
  outdated: false,
  ...over,
});

/** A file row by column name, starting from the cells `rule` exports to. */
type RowCells = Partial<Record<string, string>>;

/** The cells of the exported row for `r`, changed by `over`. */
function rowFor(r: CcTaggingRule, over: RowCells = {}): string[] {
  const [cells] = rulesToCsvRows([r]);
  return RULE_CSV_COLUMNS.map((column, i) => over[column] ?? cells[i]);
}

/** The rows of a file holding `rows`, read through the real CSV core. */
function readRows(rows: string[][]): CsvRow[] {
  const result = parseCsv(toCsv(RULE_CSV_COLUMNS, rows), RULE_CSV_COLUMNS);
  if (!result.ok) throw new Error(`The file didn't read: ${JSON.stringify(result.errors)}`);
  return result.rows;
}

/** The plan for a file holding `rows`, against `rules`. */
const plan = (rows: string[][], rules: CcTaggingRule[], own = OWN_CARDS) => planRuleImport(readRows(rows), own, rules);

/** The steps of a plan expected to succeed. */
function stepsOf(result: CcRuleImportPlan): CcRuleImportStep[] {
  if (!result.ok) throw new Error(`Expected steps, got ${JSON.stringify(result.errors)}`);
  return result.steps;
}

/** The error messages of a plan expected to fail, as `row: message`. */
function errorsOf(result: CcRuleImportPlan): string[] {
  if (result.ok) throw new Error(`Expected errors, got ${JSON.stringify(result.steps)}`);
  return result.errors.map((e) => `${e.rowNumber}: ${e.message}`);
}

describe("rulesToCsvRows", () => {
  it("rulesToCsvRows writes amounts to 2 dp, blanks for null, Yes/No for active, in sortRules order", () => {
    const rows = rulesToCsvRows([
      rule({ id: 1, supplier: "uber", amountMin: 12.5, amountMax: 100 }),
      rule({ id: 2, supplier: "Amazon", account: "ACC-1", comment: null, active: false }),
    ]);
    expect(rows).toEqual([
      [CARD, "Amazon", "ACC-1", "", "", "Office", "Taxi", "", "", "IAM", "Products", "No"],
      [CARD, "uber", "", "12.50", "100.00", "Office", "Taxi", "Client visit", "", "IAM", "Products", "Yes"],
    ]);
  });
});

describe("planRuleImport", () => {
  it("an exported file plans to skip every rule", () => {
    const rules = [
      rule({ id: 1 }),
      rule({ id: 2, supplier: "Lyft", active: false }),
      rule({
        id: 3,
        supplier: "New Supplier",
        source: "auto",
        expenseCategoryLabel: null,
        expenseTypeLabel: null,
        comment: null,
        productUnit: null,
        businessUnit: null,
      }),
      rule({ id: 4, supplier: "S".repeat(60), account: "A".repeat(20), source: "auto" }),
      rule({ id: 5, supplier: "Zoom", comment: "=SUM(A1)", amountMin: 0, amountMax: 99.99 }),
      rule({ id: 6, ccNumber: OTHER_CARD, expenseCategoryLabel: "Travel", expenseTypeLabel: "Airfare" }),
      rule({ id: 7, supplier: "Discounts", comment: "-5 off" }),
      rule({ id: 8, supplier: "'quoted", account: "@home" }),
    ];
    const steps = stepsOf(plan(rulesToCsvRows(rules), rules));
    expect(steps.map((s) => s.kind)).toEqual(Array(rules.length).fill("skip"));
    expect(steps.map((s) => (s.kind === "skip" ? s.id : null)).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("a changed detail on a matching rule becomes an update with only that field", () => {
    const r = rule({ id: 7 });
    expect(stepsOf(plan([rowFor(r, { Comment: "Airport run" })], [r]))).toEqual([
      { rowNumber: 2, kind: "update", id: 7, patch: { comment: "Airport run" } },
    ]);
  });

  it("a row matching an unconfigured auto rule fills it in by update", () => {
    const r = rule({
      id: 8,
      source: "auto",
      expenseCategoryLabel: null,
      expenseTypeLabel: null,
      comment: null,
      productUnit: null,
      businessUnit: null,
    });
    const row = rowFor(r, {
      "Expense Category": "Office",
      "Expense Type": "Taxi",
      Comment: "Rides",
      "Product Unit": "IAM",
      "Business Unit": "Products",
    });
    expect(stepsOf(plan([row], [r]))).toEqual([
      {
        rowNumber: 2,
        kind: "update",
        id: 8,
        patch: {
          expenseCategoryLabel: "Office",
          expenseTypeLabel: "Taxi",
          comment: "Rides",
          productUnit: "IAM",
          businessUnit: "Products",
        },
      },
    ]);
  });

  it(
    "a supplier or account differing only in case matches, and the patch leaves card, supplier and account out",
    () => {
      const r = rule({ id: 9, supplier: "Uber Eats", account: "Acc-9", source: "auto" });
      const row = rowFor(r, {
        "Card Number": ` ${CARD} `,
        Supplier: " UBER EATS",
        Account: "acc-9 ",
        Comment: "Team lunch",
      });
      const steps = stepsOf(plan([row], [r]));
      expect(steps).toEqual([{ rowNumber: 2, kind: "update", id: 9, patch: { comment: "Team lunch" } }]);
    },
  );

  it("a row matching no rule becomes a create without hidden fields", () => {
    const row = rowFor(rule(), {
      Supplier: "Emirates",
      "Expense Category": "Travel",
      "Expense Type": "Airfare",
      "Sub Region": "APAC",
    });
    expect(stepsOf(plan([row], [rule()]))).toEqual([
      {
        rowNumber: 2,
        kind: "create",
        input: {
          ccNumber: CARD,
          supplier: "Emirates",
          account: null,
          amountMin: null,
          amountMax: null,
          expenseCategoryLabel: "Travel",
          expenseTypeLabel: "Airfare",
          comment: "Client visit",
          subRegion: null,
          productUnit: null,
          businessUnit: null,
          active: true,
        },
      },
    ]);
  });

  it("a Travel row with a Product Unit and no Business Unit is a create without either", () => {
    const row = rowFor(rule(), {
      Supplier: "Emirates",
      "Expense Category": "Travel",
      "Expense Type": "Airfare",
      "Business Unit": "",
    });
    const steps = stepsOf(plan([row], []));
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ kind: "create", input: { productUnit: null, businessUnit: null } });
  });

  it("a changed amount range is a create, not an update", () => {
    const r = rule({ id: 10, amountMin: 0, amountMax: 100 });
    const steps = stepsOf(plan([rowFor(r, { "Min Amount ($)": "50.00", "Max Amount ($)": "" })], [r]));
    expect(steps).toHaveLength(1);
    expect(steps[0]).toMatchObject({ kind: "create", input: { amountMin: 50, amountMax: null } });
  });

  it("active-only change gives exactly { active }", () => {
    const r = rule({ id: 11 });
    expect(stepsOf(plan([rowFor(r, { Active: "No" })], [r]))).toEqual([
      { rowNumber: 2, kind: "update", id: 11, patch: { active: false } },
    ]);
  });

  it("an active-only change keeps the units a Travel rule stores but hides", () => {
    const r = rule({ id: 13, expenseCategoryLabel: "Travel", expenseTypeLabel: "Airfare" });
    expect(stepsOf(plan([rowFor(r, { Active: "No" })], [r]))).toEqual([
      { rowNumber: 2, kind: "update", id: 13, patch: { active: false } },
    ]);
  });

  // The backend accepts a longer comment than the form, so a stored rule can hold one.
  it("a stored value the form wouldn't accept doesn't stop an unchanged or Active-only row", () => {
    const long = rule({ id: 15, comment: "x".repeat(31) });
    const other = rule({ id: 16, supplier: "Grab", comment: "y".repeat(31) });
    expect(stepsOf(plan([rowFor(long), rowFor(other, { Active: "No" })], [long, other]))).toEqual([
      { rowNumber: 2, kind: "skip", id: 15 },
      { rowNumber: 3, kind: "update", id: 16, patch: { active: false } },
    ]);
  });

  it("an over-long stored supplier and account don't stop an unchanged row", () => {
    const long = rule({ id: 17, supplier: "s".repeat(300), account: "a".repeat(300) });
    expect(stepsOf(plan([rowFor(long)], [long]))).toEqual([{ rowNumber: 2, kind: "skip", id: 17 }]);
  });

  it("an unchanged row repeated in the file is still reported", () => {
    const long = rule({ id: 15, comment: "x".repeat(31) });
    expect(errorsOf(plan([rowFor(long), rowFor(long, { Active: "No" })], [long]))).toEqual([
      "3: Same card, supplier, account and amounts as row 2.",
    ]);
  });

  it("a stored value the form wouldn't accept still stops a row that changes another value", () => {
    const long = rule({ id: 15, comment: "x".repeat(31) });
    expect(errorsOf(plan([rowFor(long, { "Sub Region": "APAC" })], [long]))).toEqual([
      "2: Comment: Use at most 30 characters.",
    ]);
  });

  it("another change to a Travel rule also clears the units it hides", () => {
    const r = rule({ id: 14, expenseCategoryLabel: "Travel", expenseTypeLabel: "Airfare" });
    expect(stepsOf(plan([rowFor(r, { Comment: "Conference" })], [r]))).toEqual([
      { rowNumber: 2, kind: "update", id: 14, patch: { comment: "Conference", productUnit: null, businessUnit: null } },
    ]);
  });

  it("accepts yes/no/true/false in any case for Active and rejects anything else", () => {
    const suppliers = ["A", "B", "C", "D", "E", "F"];
    const actives = ["yes", "NO", " True ", "false", "Y", ""];
    const rows = suppliers.map((supplier, i) => rowFor(rule(), { Supplier: supplier, Active: actives[i] }));
    expect(errorsOf(plan(rows, []))).toEqual(["6: Active: Enter Yes or No.", "7: Active: Enter Yes or No."]);

    const steps = stepsOf(plan(rows.slice(0, 4), []));
    expect(steps.map((s) => (s.kind === "create" ? s.input.active : null))).toEqual([true, false, true, false]);
  });

  it("rejects an Active cell naming a property every object has", () => {
    const rows = ["constructor", "__proto__"].map((active, i) => rowFor(rule(), { Supplier: `S${i}`, Active: active }));
    expect(errorsOf(plan(rows, []))).toEqual(["2: Active: Enter Yes or No.", "3: Active: Enter Yes or No."]);
  });

  it("rejects a blank card and a card not among the holder's own, and accepts an inactive own card", () => {
    const inactiveCard = "999999";
    const rows = [
      rowFor(rule(), { "Card Number": " " }),
      rowFor(rule(), { "Card Number": " 111111 " }),
      rowFor(rule(), { "Card Number": inactiveCard }),
    ];
    expect(errorsOf(plan(rows, [], [...OWN_CARDS, inactiveCard]))).toEqual([
      "2: Card Number: Enter the card number.",
      "3: Card Number: 111111 isn't one of your cards.",
    ]);
    expect(stepsOf(plan(rows.slice(2), [], [...OWN_CARDS, inactiveCard]))).toMatchObject([
      { kind: "create", input: { ccNumber: inactiveCard } },
    ]);
  });

  it("reports field errors under their column names", () => {
    const rows = [
      rowFor(rule(), { Supplier: "A", "Min Amount ($)": "12.345" }),
      rowFor(rule(), { Supplier: "B", "Min Amount ($)": "100", "Max Amount ($)": "50" }),
      rowFor(rule(), { Supplier: "C", "Expense Category": "", "Expense Type": "Taxi" }),
      rowFor(rule(), { Supplier: "D", "Business Unit": "" }),
      rowFor(rule(), { Supplier: "E", Comment: "x".repeat(31) }),
      rowFor(rule(), { Supplier: "" }),
    ];
    expect(errorsOf(plan(rows, []))).toEqual([
      "2: Min Amount ($): Enter 0 or more, with up to 2 decimal places.",
      "3: Min Amount ($): Must be below the maximum.",
      "4: Expense Category: Pick the expense category.",
      "5: Product Unit: Pick the Product and Business Unit.",
      "6: Comment: Use at most 30 characters.",
      "7: Supplier: Enter the supplier.",
    ]);
  });

  it("reports a repeated card, supplier, account and amount range with the earlier row number", () => {
    const rows = [
      rowFor(rule(), { Supplier: "Uber", "Min Amount ($)": "10" }),
      rowFor(rule(), { Supplier: "Lyft" }),
      rowFor(rule(), { Supplier: " uber ", "Min Amount ($)": "10.00", Comment: "Other" }),
    ];
    expect(errorsOf(plan(rows, []))).toEqual(["4: Same card, supplier, account and amounts as row 2."]);
  });

  it("any error fails the whole file with every row's errors in row order", () => {
    const r = rule({ id: 12 });
    const rows = [
      rowFor(r, { Comment: "Changed" }),
      rowFor(rule(), { Supplier: "Lyft", "Card Number": "111111", Active: "maybe" }),
      [],
      rowFor(rule(), { Supplier: "Zoom", "Max Amount ($)": "abc" }),
    ];
    expect(errorsOf(plan(rows, [r]))).toEqual([
      "3: Active: Enter Yes or No.",
      "3: Card Number: 111111 isn't one of your cards.",
      "5: Max Amount ($): Enter 0 or more, with up to 2 decimal places.",
    ]);
  });
});

describe("ruleImportCounts", () => {
  it("ruleImportCounts counts each kind", () => {
    const steps: CcRuleImportStep[] = [
      { rowNumber: 2, kind: "skip", id: 1 },
      { rowNumber: 3, kind: "update", id: 2, patch: { active: false } },
      { rowNumber: 4, kind: "skip", id: 3 },
      { rowNumber: 5, kind: "create", input: toRuleInput(ruleToForm(rule())) },
    ];
    expect(ruleImportCounts(steps)).toEqual({ create: 1, update: 1, skip: 2 });
  });
});

describe("ruleCsvFileName", () => {
  it("ruleCsvFileName uses the local date", () => {
    expect(ruleCsvFileName(new Date(2026, 0, 5, 23, 30))).toBe("autofill-rules-2026-01-05.csv");
  });
});

describe("ruleImportPreview", () => {
  it("ruleImportPreview lists creates and updates in step order and leaves skips out", () => {
    const keep = rule({ id: 1, supplier: "Keep" });
    const edit = rule({ id: 2, supplier: "Edit" });
    const steps = stepsOf(
      plan(
        [
          rowFor(keep),
          rowFor(rule({ supplier: "Fresh" })),
          rowFor(edit, { Comment: "Changed" }),
          rowFor(rule({ supplier: "Another" })),
        ],
        [keep, edit],
      ),
    );
    const rows = ruleImportPreview(steps, [keep, edit]);
    expect(rows.map((r) => [r.rowNumber, r.kind, r.supplier])).toEqual([
      [3, "create", "Fresh"],
      [4, "update", "Edit"],
      [5, "create", "Another"],
    ]);
  });

  it("ruleImportPreview shows a create's values as they will be sent", () => {
    const steps = stepsOf(
      plan(
        [
          rowFor(rule(), {
            Supplier: "  Fresh  ",
            Account: "ACC-9",
            "Min Amount ($)": "5",
            "Max Amount ($)": "20.5",
          }),
        ],
        [],
      ),
    );
    expect(ruleImportPreview(steps, [])).toEqual([
      {
        rowNumber: 2,
        kind: "create",
        ccNumber: CARD,
        supplier: "Fresh",
        account: "ACC-9",
        amountMin: 5,
        amountMax: 20.5,
        changed: [],
      },
    ]);
  });

  it("ruleImportPreview shows an update's existing card, supplier, account and range, whatever the file's case", () => {
    const r = rule({ id: 4, supplier: "Uber Eats", account: "Acc-1", amountMin: 10, amountMax: 50 });
    const steps = stepsOf(
      plan([rowFor(r, { Supplier: "UBER EATS", Account: "acc-1", Comment: "Lunch" })], [r]),
    );
    expect(ruleImportPreview(steps, [r])).toEqual([
      {
        rowNumber: 2,
        kind: "update",
        ccNumber: CARD,
        supplier: "Uber Eats",
        account: "Acc-1",
        amountMin: 10,
        amountMax: 50,
        changed: ["Comment"],
      },
    ]);
  });

  it("ruleImportPreview names an update's changed columns in column order", () => {
    const r = rule({ id: 4 });
    const rows = ruleImportPreview(
      [{ rowNumber: 2, kind: "update", id: 4, patch: { active: false, comment: "New" } }],
      [r],
    );
    expect(rows[0].changed).toEqual(["Comment", "Active"]);
  });

  it("ruleImportPreview never names the card, supplier, account or amounts as changed", () => {
    const r = rule({ id: 4, supplier: "Uber", account: "A1", amountMin: 1, amountMax: 9 });
    const steps = stepsOf(
      plan(
        [
          rowFor(r, {
            "Card Number": CARD,
            Supplier: "UBER",
            Account: "a1",
            Comment: "New",
            "Expense Type": "Meals",
            Active: "No",
          }),
        ],
        [r],
      ),
    );
    const [row] = ruleImportPreview(steps, [r]);
    expect(row.changed).toEqual(["Expense Type", "Comment", "Active"]);
    for (const name of ["Card Number", "Supplier", "Account", "Min Amount ($)", "Max Amount ($)"]) {
      expect(row.changed).not.toContain(name);
    }
  });

  it("ruleImportPreview leaves out an update whose rule isn't in the list", () => {
    const steps: CcRuleImportStep[] = [
      { rowNumber: 2, kind: "update", id: 99, patch: { comment: "x" } },
      { rowNumber: 3, kind: "create", input: toRuleInput(ruleToForm(rule())) },
    ];
    expect(ruleImportPreview(steps, [rule({ id: 1 })]).map((r) => r.rowNumber)).toEqual([3]);
  });
});
