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

import type { CsvError, CsvRow } from "@utils/csv";
import { localIsoDate } from "@utils/localDate";
import {
  type CcRuleForm,
  emptyRuleForm,
  ruleFormErrors,
  ruleSave,
  ruleToForm,
  toRuleInput,
  withoutHiddenFields,
} from "./ccTaggingRuleForm";
import { sortRules } from "./ccTaggingRuleList";
import type { CcTaggingRule, CcTaggingRuleInput, CcTaggingRulePatch } from "./ccTypes";

/** The form field each CSV column holds, in the file's column order. */
const RULE_CSV_FIELDS = [
  { column: "Card Number", field: "ccNumber" },
  { column: "Supplier", field: "supplier" },
  { column: "Account", field: "account" },
  { column: "Min Amount ($)", field: "amountMin" },
  { column: "Max Amount ($)", field: "amountMax" },
  { column: "Expense Category", field: "expenseCategoryLabel" },
  { column: "Expense Type", field: "expenseTypeLabel" },
  { column: "Comment", field: "comment" },
  { column: "Sub Region", field: "subRegion" },
  { column: "Product Unit", field: "productUnit" },
  { column: "Business Unit", field: "businessUnit" },
  { column: "Active", field: "active" },
] as const satisfies readonly { column: string; field: keyof CcRuleForm }[];

/** The rules file's columns, in order. */
export const RULE_CSV_COLUMNS: readonly string[] = RULE_CSV_FIELDS.map((c) => c.column);

/** The largest rules file an import reads, in bytes. */
export const RULE_CSV_MAX_BYTES = 5 * 1024 * 1024;

/** The Active cell's text for each value. */
const ACTIVE_TEXT = { yes: "Yes", no: "No" } as const;
/** The Active cell's accepted values, lower-cased. */
const ACTIVE_VALUES: Record<string, boolean> = { yes: true, true: true, no: false, false: false };

/** The column a form field is written under. */
const columnOf = (field: keyof CcRuleForm): string =>
  RULE_CSV_FIELDS.find((c) => c.field === field)?.column ?? field;

/** The rules file's name for `date`, today by default, read as a local date. */
export function ruleCsvFileName(date?: Date): string {
  return `autofill-rules-${localIsoDate(date)}.csv`;
}

/**
 * One row of cells per rule, in `sortRules` order and `RULE_CSV_COLUMNS` order.
 * Amounts have 2 decimal places, an empty value is a blank cell, and Active is
 * `Yes` or `No`.
 */
export function rulesToCsvRows(rules: CcTaggingRule[]): string[][] {
  return sortRules(rules).map((rule) => {
    const form = ruleToForm(rule);
    return RULE_CSV_FIELDS.map(({ field }) =>
      field === "active" ? (form.active ? ACTIVE_TEXT.yes : ACTIVE_TEXT.no) : form[field],
    );
  });
}

/** What importing one row does: add a rule, change one, or leave one as it is. */
export type CcRuleImportStep =
  | { rowNumber: number; kind: "create"; input: CcTaggingRuleInput }
  | { rowNumber: number; kind: "update"; id: number; patch: CcTaggingRulePatch }
  | { rowNumber: number; kind: "skip"; id: number };

/** A rules file's steps in row order, or every error found in it. */
export type CcRuleImportPlan = { ok: true; steps: CcRuleImportStep[] } | { ok: false; errors: CsvError[] };

/** A row's step, with what was found wrong with the row. */
interface CheckedRow {
  step: CcRuleImportStep;
  errors: string[];
}

/**
 * The steps that import a rules file. A row matches the rule with the same
 * card, supplier, account and amount range, ignoring the case and surrounding
 * spaces of the text. A row matching no rule adds one without the fields its
 * category hides. A row matching a rule leaves it as it is when nothing
 * differs, and changes only Active when only Active differs. Otherwise it
 * changes the fields that differ, other than the card, supplier, account and
 * amounts, and clears the fields the category hides. A row's other values are
 * checked only when it writes them, so a stored value the form wouldn't accept
 * doesn't stop a row that leaves its rule as it is or changes only Active.
 * The file fails with every row's errors when any row has one.
 *
 * @param rows - The file's rows, read with `RULE_CSV_COLUMNS`.
 * @param ownCardNumbers - The card holder's card numbers, inactive cards included.
 * @param rules - The card holder's rules.
 */
export function planRuleImport(
  rows: CsvRow[],
  ownCardNumbers: readonly string[],
  rules: CcTaggingRule[],
): CcRuleImportPlan {
  const ownCards = new Set(ownCardNumbers.map((n) => n.trim()));
  const rulesByKey = new Map<string, CcTaggingRule>();
  for (const rule of rules) {
    const key = matchKey(ruleToForm(rule));
    if (!rulesByKey.has(key)) rulesByKey.set(key, rule);
  }

  const firstRowByKey = new Map<string, number>();
  const checked = rows.map((row): CheckedRow => {
    const { form, activeError } = rowToForm(row);
    const cardError = cardNumberError(form.ccNumber, ownCards);
    const key = cardError || amountsInvalid(form) ? null : matchKey(form);
    const match = key === null ? undefined : rulesByKey.get(key);
    const valueErrors = fieldErrors(withoutHiddenFields(form), match?.source === "auto");
    const { step, valuesChecked } = toStep(row.rowNumber, form, match, valueErrors.length > 0);
    const errors = [
      ...(activeError ? [activeError] : []),
      ...(cardError ? [cardError] : []),
      ...(valuesChecked ? valueErrors : []),
    ];
    if (key !== null) {
      const earlier = firstRowByKey.get(key);
      if (earlier === undefined) firstRowByKey.set(key, row.rowNumber);
      else errors.push(`Same card, supplier, account and amounts as row ${earlier}.`);
    }
    return { step, errors };
  });

  const errors = checked.flatMap((r) => r.errors.map((message) => ({ rowNumber: r.step.rowNumber, message })));
  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, steps: checked.map((r) => r.step) };
}

/** One rule an import will add or update, as the preview lists it. */
export interface CcRuleImportPreviewRow {
  rowNumber: number;
  kind: "create" | "update";
  ccNumber: string;
  supplier: string;
  account: string | null;
  amountMin: number | null;
  amountMax: number | null;
  /** For an update, the CSV columns whose values change, in column order. Empty for a create. */
  changed: string[];
}

/**
 * The rules an import adds or updates, in the steps' order. A rule to add shows
 * the values it is sent with. A rule to update shows the existing rule's card,
 * supplier, account and amounts, which an import never changes, and the
 * columns it changes. Skips, and updates whose rule isn't in `rules`, are left out.
 */
export function ruleImportPreview(steps: CcRuleImportStep[], rules: CcTaggingRule[]): CcRuleImportPreviewRow[] {
  const rulesById = new Map(rules.map((r) => [r.id, r]));
  return steps.flatMap((step): CcRuleImportPreviewRow[] => {
    if (step.kind === "skip") return [];
    if (step.kind === "create") {
      const { ccNumber, supplier, account, amountMin, amountMax } = step.input;
      const { rowNumber } = step;
      return [{ rowNumber, kind: "create", ccNumber, supplier, account, amountMin, amountMax, changed: [] }];
    }
    const rule = rulesById.get(step.id);
    if (!rule) return [];
    const { ccNumber, supplier, account, amountMin, amountMax } = rule;
    const changed = RULE_CSV_FIELDS.filter(({ field }) => field in step.patch).map((c) => c.column);
    return [{ rowNumber: step.rowNumber, kind: "update", ccNumber, supplier, account, amountMin, amountMax, changed }];
  });
}

/** How many steps of each kind there are. */
export function ruleImportCounts(steps: CcRuleImportStep[]): { create: number; update: number; skip: number } {
  const counts = { create: 0, update: 0, skip: 0 };
  for (const step of steps) counts[step.kind]++;
  return counts;
}

/** The row as a rule form with each cell trimmed, and the Active cell's error, if any. */
function rowToForm(row: CsvRow): { form: CcRuleForm; activeError: string | null } {
  const form = emptyRuleForm();
  let activeError: string | null = null;
  for (const { column, field } of RULE_CSV_FIELDS) {
    const cell = (row.values[column] ?? "").trim();
    if (field !== "active") {
      form[field] = cell;
      continue;
    }
    const active = ACTIVE_VALUES[cell.toLowerCase()];
    if (typeof active !== "boolean") activeError = `${column}: Enter ${ACTIVE_TEXT.yes} or ${ACTIVE_TEXT.no}.`;
    else form.active = active;
  }
  return { form, activeError };
}

/** Why the card number can't be imported, or null when it can. */
function cardNumberError(ccNumber: string, ownCards: ReadonlySet<string>): string | null {
  const column = columnOf("ccNumber");
  if (!ccNumber) return `${column}: Enter the card number.`;
  return ownCards.has(ccNumber) ? null : `${column}: ${ccNumber} isn't one of your cards.`;
}

/** Whether either amount isn't one a rule can hold, so the row can't be matched on its range. */
function amountsInvalid(form: CcRuleForm): boolean {
  const errors = ruleFormErrors(form, true);
  return Boolean(errors.amountMin || errors.amountMax);
}

/** The card, supplier, account and amount range a row or rule is matched on, ignoring text case. */
function matchKey(form: CcRuleForm): string {
  const input = toRuleInput(form);
  return JSON.stringify([
    input.ccNumber,
    input.supplier.toLowerCase(),
    (input.account ?? "").toLowerCase(),
    input.amountMin,
    input.amountMax,
  ]);
}

/**
 * The form's errors as `<column>: <message>`, in column order. The card isn't
 * checked here, and an auto rule's card, supplier and account aren't checked.
 */
function fieldErrors(form: CcRuleForm, isAuto: boolean): string[] {
  const errors = ruleFormErrors(form, isAuto);
  return RULE_CSV_FIELDS.flatMap(({ column, field }) => {
    const message = field === "ccNumber" ? undefined : errors[field];
    return message ? [`${column}: ${message}`] : [];
  });
}

/**
 * A row's step, decided as the rule dialog decides a save, and whether the row's value errors count: they do
 * for a new rule, and for a change beyond Active. The step of a row with errors that count is never sent.
 *
 * @param hasValueErrors - Whether the row's values, other than the card and Active, have errors.
 */
function toStep(
  rowNumber: number,
  form: CcRuleForm,
  match: CcTaggingRule | undefined,
  hasValueErrors: boolean,
): { step: CcRuleImportStep; valuesChecked: boolean } {
  if (!match) {
    return { step: { rowNumber, kind: "create", input: toRuleInput(withoutHiddenFields(form)) }, valuesChecked: true };
  }
  const { ccNumber, supplier, account, amountMin, amountMax } = ruleToForm(match);
  const save = ruleSave(match, { ...form, ccNumber, supplier, account, amountMin, amountMax }, hasValueErrors);
  const skip: CcRuleImportStep = { rowNumber, kind: "skip", id: match.id };
  if (save.kind === "blocked") return { step: skip, valuesChecked: true };
  // Clearing the fields a category hides can leave nothing to change.
  if (save.kind !== "update" || Object.keys(save.patch).length === 0) return { step: skip, valuesChecked: false };
  return { step: { rowNumber, kind: "update", id: match.id, patch: save.patch }, valuesChecked: false };
}
