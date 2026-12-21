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

import { describeError } from "../util/financeError";
import type { CcSupplierMapping, CcSupplierMappingInput } from "./ccTypes";

/** The most characters a match value or a supplier name can have, as the backend allows. */
export const SUPPLIER_TEXT_MAX = 100;

/** The text with its ends trimmed and each run of whitespace collapsed into one space, as the backend stores it. */
export function tidySupplierText(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** Whether a mapping is unconfigured: it has no supplier name yet. */
export function isMappingUnconfigured(mapping: CcSupplierMapping): boolean {
  return mapping.supplierName === null;
}

/** A match value as compared for duplicates: tidied, ignoring case. */
const comparableMatchValue = (text: string) => tidySupplierText(text).toLowerCase();

/** A row being edited: an unconfigured mapping (id) or a new one (key). */
export interface CcSupplierDraft {
  /** The ID of the unconfigured mapping being configured. Unset for a new mapping. */
  id?: number;
  /** Identifies the draft among the others. */
  key: string;
  /** The match value as typed. */
  matchValue: string;
  /** The supplier name as typed. */
  supplierName: string;
}

/** A required text's problem, or null. */
function textError(text: string, label: string): string | null {
  const tidied = tidySupplierText(text);
  if (!tidied) return `${label} is required`;
  if (tidied.length > SUPPLIER_TEXT_MAX) return `Use at most ${SUPPLIER_TEXT_MAX} characters`;
  return null;
}

/** Each of a draft's fields' problem, or null. */
export interface CcSupplierDraftErrors {
  /** The match value's problem, or null. */
  matchValue: string | null;
  /** The supplier name's problem, or null. */
  supplierName: string | null;
}

/**
 * Each draft's field problems, by draft key: "Match value is required", "Supplier name is required",
 * "Use at most 100 characters", "Another row has this match value".
 *
 * A match value is compared with every other row and draft, ignoring case and extra spaces. A row being edited
 * counts with its draft's match value, not its stored one. One pass over the rows and drafts, however many drafts.
 */
export function supplierDraftErrorsByKey(
  rows: CcSupplierMapping[],
  drafts: CcSupplierDraft[],
): Map<string, CcSupplierDraftErrors> {
  const editedIds = new Set(drafts.flatMap((d) => (d.id === undefined ? [] : [d.id])));
  const matchValueCounts = new Map<string, number>();
  const count = (value: string) => matchValueCounts.set(value, (matchValueCounts.get(value) ?? 0) + 1);
  for (const row of rows) if (!editedIds.has(row.id)) count(comparableMatchValue(row.matchValue));
  const draftMatchValues = drafts.map((d) => comparableMatchValue(d.matchValue));
  for (const value of draftMatchValues) count(value);

  return new Map(
    drafts.map((draft, i) => {
      const duplicate = (matchValueCounts.get(draftMatchValues[i]) ?? 0) > 1;
      const errors = {
        matchValue:
          textError(draft.matchValue, "Match value") ?? (duplicate ? "Another row has this match value" : null),
        supplierName: textError(draft.supplierName, "Supplier name"),
      };
      return [draft.key, errors];
    }),
  );
}

/** One request of a save: configure an unconfigured mapping, or add a new one. */
export type CcSupplierSaveOp =
  | { kind: "configure"; key: string; id: number; patch: { matchValue?: string; supplierName: string } }
  | { kind: "add"; key: string; body: CcSupplierMappingInput };

/**
 * The requests that save the drafts, configurations first, then adds. A draft of an unconfigured row with both
 * fields unchanged is left out. `matchValue` is in the patch only when it changed. A draft whose row is missing from
 * `rows` sends both fields, and one whose row already has a name is always sent.
 */
export function planSupplierSave(rows: CcSupplierMapping[], drafts: CcSupplierDraft[]): CcSupplierSaveOp[] {
  const configures: CcSupplierSaveOp[] = [];
  const adds: CcSupplierSaveOp[] = [];
  for (const draft of drafts) {
    const matchValue = tidySupplierText(draft.matchValue);
    const supplierName = tidySupplierText(draft.supplierName);
    if (draft.id === undefined) {
      adds.push({ kind: "add", key: draft.key, body: { matchValue, supplierName } });
      continue;
    }
    const row = rows.find((r) => r.id === draft.id);
    const matchChanged = matchValue !== row?.matchValue;
    if (row !== undefined && isMappingUnconfigured(row) && !matchChanged && supplierName === "") continue;
    configures.push({
      kind: "configure",
      key: draft.key,
      id: draft.id,
      patch: matchChanged ? { matchValue, supplierName } : { supplierName },
    });
  }
  return [...configures, ...adds];
}

/**
 * Runs the ops one at a time and never stops on a failure. Returns the keys of the drafts that saved, and each
 * failed draft's key with the reason from `describeError`.
 */
export async function runSupplierSave(
  ops: CcSupplierSaveOp[],
  exec: (op: CcSupplierSaveOp) => Promise<unknown>,
): Promise<{ saved: string[]; failed: Record<string, string> }> {
  const saved: string[] = [];
  const failed: Record<string, string> = {};
  for (const op of ops) {
    try {
      await exec(op);
      saved.push(op.key);
    } catch (error) {
      failed[op.key] = describeError(error);
    }
  }
  return { saved, failed };
}

/** How the mapping list is narrowed. */
export interface CcSupplierListView {
  /** Matched in either field, ignoring case and surrounding spaces. */
  search: string;
  /** Whether configured mappings that are turned off are listed. Unconfigured ones are always listed. */
  showInactive: boolean;
  /** IDs of rows listed whatever the search. */
  keep?: ReadonlySet<number>;
}

/** Compares two texts A to Z, ignoring case. One collator for every sort here. */
const compareText = new Intl.Collator(undefined, { sensitivity: "base" }).compare;

/** The mappings sorted A to Z by match value, ignoring case. */
export function sortSupplierMappings(rows: CcSupplierMapping[]): CcSupplierMapping[] {
  return [...rows].sort((a, b) => compareText(a.matchValue, b.matchValue));
}

/** The rows the view lists, in the order given, split by whether they have a name. */
export function groupSupplierMappings(
  rows: CcSupplierMapping[],
  { search, showInactive, keep = new Set() }: CcSupplierListView,
): { unconfigured: CcSupplierMapping[]; configured: CcSupplierMapping[] } {
  const term = tidySupplierText(search).toLowerCase();
  const matches = rows.filter(
    (r) =>
      !term ||
      keep.has(r.id) ||
      r.matchValue.toLowerCase().includes(term) ||
      (r.supplierName ?? "").toLowerCase().includes(term),
  );
  return {
    unconfigured: matches.filter(isMappingUnconfigured),
    configured: matches.filter((r) => !isMappingUnconfigured(r) && (showInactive || r.active)),
  };
}

/**
 * The supplier names already saved on any mapping, active or not: one of each ignoring case, as spelled on the lowest
 * ID, sorted A to Z.
 */
export function supplierNameOptions(rows: CcSupplierMapping[]): string[] {
  const nameByLowerCase = new Map<string, string>();
  for (const row of [...rows].sort((a, b) => a.id - b.id)) {
    const name = row.supplierName;
    if (name !== null && !nameByLowerCase.has(name.toLowerCase())) nameByLowerCase.set(name.toLowerCase(), name);
  }
  return [...nameByLowerCase.values()].sort(compareText);
}
