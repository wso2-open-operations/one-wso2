// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.

import {
  authedDelete,
  authedPatch,
  authedPatchText,
  authedPost,
  authedPostText,
  fetchWithReauth,
  HttpError,
} from "@api/http";
import { ccServiceUrls } from "@config/apiConfig";
import { useAccessToken } from "@hooks/useAccessToken";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { fileExtension, putBinaryFile } from "../util/financeReceipts";
import { type CcRuleImportStep, ruleImportCounts } from "./ccTaggingRuleCsv";
import type {
  CcAttachmentType,
  CcSupplierMapping,
  CcSupplierMappingInput,
  CcSupplierMappingPatch,
  CcTaggingRule,
  CcTaggingRuleInput,
  CcTaggingRulePatch,
  CcTransaction,
  CcTransactionUploadGroup,
} from "./ccTypes";
import { describeRuleError } from "./ccUiText";
import { CC_SUPPLIER_MAPPING_REQUEST } from "./useCc";

function invalidate(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ["cc-transactions"] }),
    qc.invalidateQueries({ queryKey: ["cc-cards"] }),
  ]);
}

// Every write above the autofill rules section reads its response as TEXT, not JSON.
//
// The backend declares these successes as `record {| *http:Ok; string body; |}`
// (types.bal:91-93, :129-131), where `body` is the HTTP payload — so a 200
// carries a bare sentence like "Successfully submitted 3 credit card
// transaction(s) for lead approval." `authedPost` runs that through JSON.parse
// and throws, which reported every successful submit, save, approve and rename
// to the reader as a failure after the work had already been done.
//
// The same misreading of Ballerina's `string body` cost us the attachment
// upload (see putBinaryFile). It comes from porting against the backend's type
// instead of the running app, which just resolves response.data.

// POST /transactions/employee-submit — a CC owner submits categorised `new`
// transactions for lead approval.
export function useCcEmployeeSubmit() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, CcTransaction[]>({
    mutationFn: async (transactions) => {
      const accessToken = await getAccessToken();
      await authedPostText(ccServiceUrls.employeeSubmit, accessToken, transactions);
    },
    onSuccess: () => invalidate(qc),
  });
}

// POST /transactions/save-draft — keep a part-finished categorisation.
//
// transaction.ts:29 maps UpdateType.tempSave to this path. The endpoint was
// already in apiConfig and nothing called it, so a reader who categorised a
// batch and left the page lost all of it: the port held the edits in component
// state and posted nothing until Submit. EditPane.tsx:444-467 saves five
// seconds after the last change instead.
//
// Deliberately no cache invalidation: a draft save must not refetch the list
// mid-edit and replace the rows being worked on.
export function useCcSaveDraft() {
  const getAccessToken = useAccessToken();
  return useMutation<void, Error, CcTransaction[]>({
    mutationFn: async (transactions) => {
      const accessToken = await getAccessToken();
      await authedPostText(ccServiceUrls.saveDraft, accessToken, transactions);
    },
  });
}

/**
 * POST /transactions/card-lead-reminder — email one card lead the unsubmitted
 * backlog of the card holders they approve for, copying the caller.
 *
 * Sends only the lead and the date range, never the message. The dashboard holds
 * its summary for five minutes, so a body built here could chase a card holder
 * who has already submitted; the backend reads the figures at send time instead.
 */
export function useCcCardLeadReminder() {
  const getAccessToken = useAccessToken();
  return useMutation<string, Error, { leadEmail: string; dateFrom?: string }>({
    mutationFn: async ({ leadEmail, dateFrom }) => {
      const accessToken = await getAccessToken();
      return authedPostText(ccServiceUrls.cardLeadReminder, accessToken, {
        leadEmail,
        dateFrom: dateFrom ?? null,
      });
    },
  });
}

// POST /transactions/save-edit — edit categorisation while still pending.
export function useCcSaveEdit() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, CcTransaction[]>({
    mutationFn: async (transactions) => {
      const accessToken = await getAccessToken();
      await authedPostText(ccServiceUrls.saveEdit, accessToken, transactions);
    },
    onSuccess: () => invalidate(qc),
  });
}

// POST /transactions/lead-approve | /transactions/finance-approve — body is
// an array of transaction ids.
export function useCcApprove(stage: "lead" | "finance") {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, number[]>({
    mutationFn: async (ids) => {
      const accessToken = await getAccessToken();
      const url = stage === "lead" ? ccServiceUrls.leadApprove : ccServiceUrls.financeApprove;
      await authedPostText(url, accessToken, ids);
    },
    onSuccess: () => invalidate(qc),
  });
}

// Attachment upload (PUT raw bytes) + delete for a transaction's receipt or
// contract. Returns the stored file name from the upload.
/**
 * PATCH /credit-cards/{id}?label= — rename a card. creditCard.ts:89-107; the
 * source's own success wording is "Successfully updated the label".
 */
export function useCcCardLabel() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, { id: number; label: string }>({
    mutationFn: async ({ id, label }) => {
      const accessToken = await getAccessToken();
      // The label rides in the query string, as the source sends it; there is
      // no body.
      await authedPatchText(ccServiceUrls.creditCardLabel(id, label), accessToken, {});
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["cc-cards"] });
    },
  });
}

export function useCcAttachment() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  const upload = useMutation<string, Error, { id: number; attachmentType: CcAttachmentType; file: File }>({
    mutationFn: async ({ id, attachmentType, file }) => {
      const accessToken = await getAccessToken();
      const url = ccServiceUrls.attachmentUpload(id, fileExtension(file), attachmentType);
      return putBinaryFile(url, accessToken, file);
    },
    onSuccess: () => invalidate(qc),
  });
  const remove = useMutation<void, Error, { id: number; attachmentType: CcAttachmentType }>({
    mutationFn: async ({ id, attachmentType }) => {
      const accessToken = await getAccessToken();
      await authedDelete(ccServiceUrls.attachment(id, attachmentType), accessToken);
    },
    onSuccess: () => invalidate(qc),
  });
  return { upload, remove };
}

// POST /transactions/process-statement — finance uploads a CSV; backend
// parses it into new/duplicate/invalid groups (raw text/csv body).
export function useCcProcessStatement() {
  const getAccessToken = useAccessToken();
  return useMutation<CcTransactionUploadGroup, Error, { bankCode: string; fileName: string; file: File }>({
    mutationFn: async ({ bankCode, fileName, file }) => {
      const accessToken = await getAccessToken();
      const url = ccServiceUrls.processStatement(bankCode, fileName);
      const res = await fetchWithReauth(
        url,
        { method: "POST", headers: { "Content-Type": "text/csv" }, body: file },
        accessToken,
      );
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new HttpError(url, res.status, body);
      }
      return (await res.json()) as CcTransactionUploadGroup;
    },
  });
}

// POST /transactions — finance saves the reviewed group, creating pending
// transactions.
export function useCcUploadTransactions() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, { bankCode: string; fileName: string; group: CcTransactionUploadGroup }>({
    mutationFn: async ({ bankCode, fileName, group }) => {
      const accessToken = await getAccessToken();
      await authedPostText(ccServiceUrls.uploadTransactions(bankCode, fileName), accessToken, group);
    },
    // The backend adds an unconfigured supplier mapping for each new supplier. That refresh isn't awaited, so a slow
    // mapping read doesn't hold back the statement's own result.
    onSuccess: () => {
      void invalidateMappings(qc);
      return invalidate(qc);
    },
  });
}

// ---- autofill rules --------------------------------------------------------
//
// These return JSON: the rule on an add or change, and nothing on a delete.

/** Refreshes what a rule change can alter: the rules, each single rule, and the badge flags on /user-info. */
function invalidateRules(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ["cc-tagging-rules"] }),
    qc.invalidateQueries({ queryKey: ["cc-tagging-rule"] }),
    qc.invalidateQueries({ queryKey: ["cc-user-info"] }),
  ]);
}

/** POST /tagging-rules — adds an autofill rule, and resolves to it. */
export function useCcCreateTaggingRule() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<CcTaggingRule | null, Error, CcTaggingRuleInput>({
    mutationFn: async (input) => authedPost<CcTaggingRule>(ccServiceUrls.taggingRules, await getAccessToken(), input),
    onSuccess: () => invalidateRules(qc),
  });
}

/** PATCH /tagging-rules/{id} — changes the fields in `patch`, and resolves to the rule. */
export function useCcUpdateTaggingRule() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<CcTaggingRule | null, Error, { id: number; patch: CcTaggingRulePatch }>({
    mutationFn: async ({ id, patch }) =>
      authedPatch<CcTaggingRule>(ccServiceUrls.taggingRule(id), await getAccessToken(), patch),
    onSuccess: () => invalidateRules(qc),
  });
}

/**
 * DELETE /tagging-rules/{id} — deletes a rule the card holder added. Also refreshes the
 * transactions, which lose their link to the rule.
 */
export function useCcDeleteTaggingRule() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, number>({
    mutationFn: async (id) => authedDelete(ccServiceUrls.taggingRule(id), await getAccessToken()),
    onSuccess: () =>
      Promise.all([invalidateRules(qc), qc.invalidateQueries({ queryKey: ["cc-transactions"] })]),
  });
}

/** What an import did: rules added, changed and left alone, and each row whose request failed. */
export interface CcRuleImportResult {
  /** Rules added. */
  created: number;
  /** Rules changed. */
  updated: number;
  /** Rows that matched a rule exactly, so nothing was sent. */
  skipped: number;
  /** Each row whose request failed, and why, in the UI's words. */
  failed: { rowNumber: number; message: string }[];
  /** Set when the import was stopped before every row was sent. */
  stopped?: {
    /** How many rows were never sent. */
    unsent: number;
    /** The row whose request had no answer yet when the import stopped: it may or may not have been applied. */
    pendingRow?: number;
  };
}

/** The steps to import, and who to tell as they are sent. */
export interface CcRuleImportVars {
  /** The import steps, in row order. */
  steps: CcRuleImportStep[];
  /** Called after each request, with the requests sent so far and the total to send (skips excluded). */
  onProgress?: (sent: number, total: number) => void;
  /** Aborting it stops the import: no further row is sent, and the result doesn't wait for a request in flight. */
  signal?: AbortSignal;
}

const STOPPED = Symbol("stopped");

/** Resolves once `signal` aborts, and never without one. */
function whenAborted(signal?: AbortSignal): Promise<typeof STOPPED> {
  return new Promise((resolve) => {
    if (signal?.aborted) resolve(STOPPED);
    signal?.addEventListener("abort", () => resolve(STOPPED), { once: true });
  });
}

/**
 * POST /tagging-rules and PATCH /tagging-rules/{id} — imports rules: sends each create and update one at a time
 * and in order, and nothing for a skip. A row that fails is recorded and the rest are still sent. Aborting
 * `signal` stops it: the rows left are not sent, and a request in flight is left to finish on its own. The
 * rules are refreshed when the import ends, whether or not rows failed, and again when a request left in flight
 * answers.
 */
export function useCcImportTaggingRules() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<CcRuleImportResult, Error, CcRuleImportVars>({
    mutationFn: async ({ steps, onProgress, signal }) => {
      const result: CcRuleImportResult = { created: 0, updated: 0, skipped: 0, failed: [] };
      const { create, update } = ruleImportCounts(steps);
      const total = create + update;
      const stop = whenAborted(signal);
      let sent = 0;
      let unsent = 0;
      let pendingRow: number | undefined;
      for (const step of steps) {
        if (step.kind === "skip") {
          result.skipped++;
          continue;
        }
        if (signal?.aborted) {
          unsent++;
          continue;
        }
        let writeStarted = false;
        const request = (async () => {
          const token = await getAccessToken();
          // Stopped while the token was fetched: the row is already reported as not sent.
          if (signal?.aborted) return;
          writeStarted = true;
          if (step.kind === "create") await authedPost(ccServiceUrls.taggingRules, token, step.input);
          else await authedPatch(ccServiceUrls.taggingRule(step.id), token, step.patch);
        })();
        const failure = request.then(
          () => null,
          (error: unknown) => ({ error }),
        );
        const outcome = await Promise.race([failure, stop]);
        if (outcome === STOPPED) {
          if (!writeStarted) {
            unsent++;
            continue;
          }
          pendingRow = step.rowNumber;
          // The write isn't cancelled, so it can land after the refresh below: refresh again once it answers.
          void failure.then(() => invalidateRules(qc));
          continue;
        }
        if (outcome) result.failed.push({ rowNumber: step.rowNumber, message: describeRuleError(outcome.error) });
        else if (step.kind === "create") result.created++;
        else result.updated++;
        sent++;
        onProgress?.(sent, total);
      }
      if (unsent > 0 || pendingRow !== undefined) result.stopped = { unsent, pendingRow };
      return result;
    },
    // Not awaited, so a slow refresh doesn't hold back the caller's result.
    onSettled: () => {
      void invalidateRules(qc);
    },
  });
}

// ---- supplier mappings -----------------------------------------------------
//
// These writes fail offline instead of pausing, so a save never waits for the connection to return.

/** Refreshes the supplier mappings. */
function invalidateMappings(qc: ReturnType<typeof useQueryClient>) {
  return qc.invalidateQueries({ queryKey: ["cc-supplier-mappings"] });
}

/** Refreshes the supplier mappings and the transactions they name. */
function invalidateMappingsAndTransactions(qc: ReturnType<typeof useQueryClient>) {
  return Promise.all([invalidateMappings(qc), qc.invalidateQueries({ queryKey: ["cc-transactions"] })]);
}

/** Shared by every supplier mapping write, so a screen can tell when any of them is running. */
export const CC_SUPPLIER_MAPPING_MUTATION_KEY = ["cc-supplier-mapping-write"] as const;

/** Options for a supplier mapping write. */
interface SupplierMappingWriteOptions {
  /**
   * Whether the write refreshes the mapping and transaction lists itself once it succeeds. Defaults to true. When off,
   * the caller refreshes with {@link useCcRefreshSupplierMappings}.
   */
  refresh?: boolean;
}

/** Refreshes the supplier mappings and the transactions they name, once a bulk save ends. */
export function useCcRefreshSupplierMappings() {
  const qc = useQueryClient();
  return useCallback(() => invalidateMappingsAndTransactions(qc), [qc]);
}

/** POST /supplier-mappings — adds an active mapping, and resolves to it. Renames matching new transactions. */
export function useCcCreateSupplierMapping({ refresh = true }: SupplierMappingWriteOptions = {}) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<CcSupplierMapping | null, Error, CcSupplierMappingInput>({
    mutationKey: CC_SUPPLIER_MAPPING_MUTATION_KEY,
    networkMode: "always",
    mutationFn: async (input) =>
      authedPost<CcSupplierMapping>(
        ccServiceUrls.supplierMappings,
        await getAccessToken(),
        input,
        undefined,
        CC_SUPPLIER_MAPPING_REQUEST,
      ),
    onSuccess: refresh ? () => invalidateMappingsAndTransactions(qc) : undefined,
  });
}

/**
 * PATCH /supplier-mappings/{id} — configures an unconfigured mapping, or enables or disables a configured one, and
 * resolves to the mapping. Configuring or enabling renames matching new transactions.
 */
export function useCcUpdateSupplierMapping({ refresh = true }: SupplierMappingWriteOptions = {}) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<CcSupplierMapping | null, Error, { id: number; patch: CcSupplierMappingPatch }>({
    mutationKey: CC_SUPPLIER_MAPPING_MUTATION_KEY,
    networkMode: "always",
    mutationFn: async ({ id, patch }) =>
      authedPatch<CcSupplierMapping>(
        ccServiceUrls.supplierMapping(id),
        await getAccessToken(),
        patch,
        undefined,
        CC_SUPPLIER_MAPPING_REQUEST,
      ),
    onSuccess: refresh ? () => invalidateMappingsAndTransactions(qc) : undefined,
  });
}

/** DELETE /supplier-mappings/{id} — deletes an unconfigured mapping. */
export function useCcDeleteSupplierMapping() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, number>({
    mutationKey: CC_SUPPLIER_MAPPING_MUTATION_KEY,
    networkMode: "always",
    mutationFn: async (id) =>
      authedDelete(ccServiceUrls.supplierMapping(id), await getAccessToken(), undefined, CC_SUPPLIER_MAPPING_REQUEST),
    onSuccess: () => invalidateMappings(qc),
    // A delete that timed out may still have happened. Not awaited, so the error shows at once.
    onError: () => {
      void invalidateMappings(qc);
    },
  });
}
