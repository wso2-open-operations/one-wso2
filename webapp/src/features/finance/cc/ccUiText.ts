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
import type { CcRuleImportResult } from "./useCcMutations";

/**
 * What the card-expense screens say when an action succeeds.
 *
 * Errors aren't listed: each failure shows its cause from `describeError` instead of a fixed message.
 *
 * Pinned word for word by `ccUiText.test.ts`, so a change to any message is deliberate.
 */
export const CC_SNACK = {
  success: {
    updateCardLabel: "Successfully updated the label",
    saveEdit: "Successfully saved the edited transaction",
    uploadAttachment: "Successfully uploaded the attachment",
    removeAttachment: "Successfully removed the attachment",
    submitTransaction: "Successfully submitted the transaction",
    approveSubmission: "Successfully approved the submission",
    processBankStatement: "Successfully processed the bank statement",
    uploadNewTransactions: "Successfully saved the new transactions",
  },
} as const;

/** What the Autofill Rules screen says when a rule change succeeds. */
export const CC_RULE_SNACK = {
  created: "Rule added",
  updated: "Rule updated",
  deleted: "Rule deleted",
} as const;

/** What the Supplier Names tab says when a mapping change succeeds, or when only part of a save does. */
export const CC_SUPPLIER_SNACK = {
  saved: "Supplier names saved",
  partlySaved: (saved: number, failed: number) => `${saved} saved, ${failed} failed`,
  enabled: "Mapping enabled",
  disabled: "Mapping disabled",
  deleted: "Mapping deleted",
} as const;

/** The warnings shown before a change that renames the supplier on new transactions. */
export const CC_SUPPLIER_WARNING = {
  save: "Saving renames the supplier on new transactions that match. This cannot be undone.",
  enable: "Enabling renames the supplier on new transactions that match. This cannot be undone.",
} as const;

/** The unconfigured supplier mappings badge: a word on the Admin rail row, the count on the Supplier Names tab. */
export const CC_SUPPLIER_BADGE = {
  rail: { label: "New", reason: "Some supplier mappings need a supplier name" },
  tab: (count: number) => ({
    label: String(count),
    reason:
      count === 1 ? "1 supplier mapping needs a supplier name" : `${count} supplier mappings need a supplier name`,
  }),
} as const;

/** Label and reason for the Autofill Rules rail badge, for outdated and for unconfigured rules. */
export const CC_RULE_BADGE = {
  fix: { label: "Fix", reason: "Some autofill rules have outdated values" },
  new: { label: "New", reason: "Some autofill rules need setting up" },
} as const;

/** What the Import Rules dialog says at each step. */
export const CC_RULE_IMPORT = {
  title: "Import Rules",
  checking: "Checking the file…",
  loadFailed: "Couldn't check the file against your rules.",
  errorsIntro: "Fix these rows and import again. No rules were changed.",
  nothingToChange: "Nothing to change. The file matches your rules.",
  importing: (sent: number, total: number) => `Importing ${sent} of ${total}…`,
  failedIntro: "These rows weren't imported:",
  toAdd: (count: number) => `To add (${count})`,
  toUpdate: (count: number) => `To update (${count})`,
  previewColumns: {
    card: "Card",
    supplier: "Supplier",
    account: "Account",
    range: "Amount Range ($)",
    changes: "Changes",
  },
  importFailed: "The import failed. Some rules may have changed.",
  pendingRow: (rowNumber: number) => `Row ${rowNumber} may have been imported.`,
  stoppedHint: "Import the file again to finish.",
} as const;

/** Joins counts as "2 to add · 10 unchanged", leaving out a zero count unless it's always shown. */
function joinCounts(parts: { count: number; text: string; always?: boolean }[]): string {
  return parts
    .filter((part) => part.always || part.count > 0)
    .map((part) => `${part.count} ${part.text}`)
    .join(" · ");
}

/** "2 to add · 1 to update · 10 unchanged", leaving out zero counts other than unchanged. */
export function describeRuleImportPlan(c: { create: number; update: number; skip: number }): string {
  return joinCounts([
    { count: c.create, text: "to add" },
    { count: c.update, text: "to update" },
    { count: c.skip, text: "unchanged", always: true },
  ]);
}

/** "2 added · 1 updated · 10 unchanged · 1 failed · 3 not sent", leaving out zero counts other than unchanged. */
export function describeRuleImportResult(r: CcRuleImportResult): string {
  return joinCounts([
    { count: r.created, text: "added" },
    { count: r.updated, text: "updated" },
    { count: r.skipped, text: "unchanged", always: true },
    { count: r.failed.length, text: "failed" },
    { count: r.stopped?.unsent ?? 0, text: "not sent" },
  ]);
}

/** A rules file's problem as "Row 4: <message>", or the message alone for the whole file (no row number). */
export function describeRuleImportProblem(problem: { rowNumber: number | null; message: string }): string {
  return problem.rowNumber === null ? problem.message : `Row ${problem.rowNumber}: ${problem.message}`;
}

/** The text of `to`, capitalised as the text it replaces is. */
const casedLike = (from: string, to: string) => (/^[A-Z]/.test(from) ? to[0].toUpperCase() + to.slice(1) : to);

/**
 * A server message in the UI's words. The backend says "tagging rule", and "auto tagging rule" for a rule the
 * system added, which the UI calls a system rule.
 */
export function ruleWording(message: string): string {
  return message
    .replace(/\b(an?) auto[- ]tagging rule/gi, (_, article: string) => casedLike(article, "a system rule"))
    .replace(/\bauto[- ]tagging rule/gi, (m) => casedLike(m, "system rule"))
    .replace(/\btagging rule/gi, (m) => casedLike(m, "rule"));
}

/** Why a rule request failed: the server's own message where it sent one, in the UI's words. */
export function describeRuleError(error: unknown): string {
  return ruleWording(describeError(error));
}

/** An ISO date as the reminder dialog spells it: "19 May 2026". */
function spellIsoDate(iso: string): string {
  // Field by field, not `new Date(iso)`: that reads a bare ISO date as UTC
  // midnight, which is the day before west of Greenwich.
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("en-UK", { day: "2-digit", month: "short", year: "numeric" }).format(
    new Date(year, month - 1, day),
  );
}

/**
 * The reminder confirmation's title, and its sentence as `before`, `recipient`
 * and `after` — every word of it, split only so the recipient can be set apart
 * from the rest when it is rendered.
 *
 * @param lead - The card lead the reminder would go to.
 * @param dateFrom - Start of the window the mail is scoped to; absent for all time.
 */
export function describeReminderConfirmation(
  lead: { leadName: string; leadEmail: string },
  dateFrom?: string,
): { title: string; before: string; recipient: string; after: string } {
  // `dateFrom` is what the request carries, so the window named here cannot be
  // one the mail was not scoped to.
  const period = dateFrom
    ? `unsubmitted transactions from ${spellIsoDate(dateFrom)} onwards`
    : "every unsubmitted transaction on record";
  // Copied card holders are named as a group: that list is resolved from the
  // backlog at send time and never reaches this screen.
  return {
    title: "Send this reminder?",
    before: "An email goes to",
    recipient: lead.leadName ? `${lead.leadName} (${lead.leadEmail})` : lead.leadEmail,
    after: `about ${period}, copying the card holders with outstanding items.`,
  };
}
