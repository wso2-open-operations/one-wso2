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

import { useCallback, useRef, useState } from "react";
import { authedDelete, authedPostForm, HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { messageFor, messageForCode } from "../util/rewardsError";
import { useRewardsBasis } from "./rewardsBasis";
import type { RewardsEvidenceUpload } from "./rewardsTypes";

/** What the backend takes (backend-spec 6.1): at most three files, each at most 5 MiB, a PDF, JPG or PNG. */
export const MAX_EVIDENCE_FILES = 3;
export const MAX_EVIDENCE_BYTES = 5_242_880;
/** The file chooser's `accept` list, which is also the list of extensions the form checks. */
export const EVIDENCE_ACCEPT = ".pdf,.jpg,.jpeg,.png";

const EXTENSIONS = EVIDENCE_ACCEPT.split(",");
const CONTENT_TYPES = ["application/pdf", "image/jpeg", "image/png"];

/** "5 MB": the limit as people say it. */
const LIMIT_MB = `${MAX_EVIDENCE_BYTES / 1_048_576} MB`;

// The copy has no row for a file that is too big: the backend answers 413 with no code. The other two refusals
// reuse the rows of the error copy table (frontend-spec 5.5) for the same rules.
const TOO_BIG = `That file is over ${LIMIT_MB}. Use a smaller one.`;
const NO_ID = "The upload did not finish. Try again.";

/** One file of the form. `id` is the backend's, present once `status` is "done". */
export interface UploadItem {
  /** Names the item in the form; the backend's `id` only exists after the upload. */
  readonly localId: string;
  readonly name: string;
  readonly size: number;
  readonly status: "uploading" | "done" | "failed";
  readonly id?: string;
  /** Why a failed upload failed, in Rewards' words, never a raw response. */
  readonly error?: string;
}

/** A picked file that was turned away before any request, and why. */
export interface UploadRefusal {
  readonly name: string;
  readonly message: string;
}

/** What {@link useEvidenceUpload} gives the form. */
export interface EvidenceUploads {
  readonly items: readonly UploadItem[];
  /** The files the last pick turned away. A pick that all got in, or a removal, clears them. */
  readonly refusals: readonly UploadRefusal[];
  /** Check each file and upload the ones that pass, at once, one request each. */
  add(files: readonly File[]): void;
  /** Drop an item, and delete its stored file when it had one. */
  remove(localId: string): void;
  /** Send a failed item's file again. */
  retry(localId: string): void;
  /** The backend ids of the finished uploads and nothing else: what the claim may send. */
  readonly doneIds: string[];
  /** Uploads still running. */
  readonly pending: number;
  /** Uploads that failed and are neither retried nor removed. */
  readonly failed: number;
}

type Outcome = { readonly status: "done"; readonly id: string } | { readonly status: "failed"; readonly error: string };

/** Whether the extension or the kind the browser reports is one of the three; the backend judges the bytes. */
function isEvidenceKind(file: File): boolean {
  const name = file.name.toLowerCase();
  return EXTENSIONS.some((ext) => name.endsWith(ext)) || CONTENT_TYPES.includes(file.type.toLowerCase());
}

/** Why a picked file cannot join the `taken` files already in the form, or null when it can. Nothing is sent for it. */
function refusalOf(file: File, taken: number): string | null {
  if (!isEvidenceKind(file)) return messageForCode("unsupported_file") ?? "Use a PDF, JPG or PNG.";
  if (file.size > MAX_EVIDENCE_BYTES) return TOO_BIG;
  if (taken >= MAX_EVIDENCE_FILES) return messageForCode("upload_limit") ?? "Remove a file you no longer need.";
  return null;
}

/** A 413 has no error code to map, so it is read by its status. */
function uploadError(err: unknown): string {
  return err instanceof HttpError && err.status === 413 ? TOO_BIG : messageFor(err);
}

function settled(item: UploadItem, outcome: Outcome): UploadItem {
  const { localId, name, size } = item;
  return outcome.status === "done"
    ? { localId, name, size, status: "done", id: outcome.id }
    : { localId, name, size, status: "failed", error: outcome.error };
}

/**
 * The files of the New claim form. A file is checked before anything is sent (type, 5 MB, three in all), then
 * uploaded at once with its own request (POST /evidence), in parallel with the others. Each item has its own
 * status, so one failure leaves the rest alone and offers Retry. Only finished uploads are in `doneIds`.
 *
 * Nothing is deleted when the form goes away: the backend clears uploads that no claim took after a day. Removing
 * an item that was stored deletes it, so a file the claimant took back is gone.
 */
export function useEvidenceUpload(): EvidenceUploads {
  const { getToken } = useRewardsBasis();
  const [items, setItems] = useState<readonly UploadItem[]>([]);
  const [refusals, setRefusals] = useState<readonly UploadRefusal[]>([]);
  // The newest list, kept beside the state so a call made before the next render (three files dropped at once, an
  // upload landing as another is removed) works from the list the last call left, not from a stale one.
  const latest = useRef<readonly UploadItem[]>([]);
  const files = useRef(new Map<string, File>());
  const serial = useRef(0);

  const commit = useCallback((next: readonly UploadItem[]) => {
    latest.current = next;
    setItems(next);
  }, []);

  /** Delete a stored file nothing refers to. A failure is left alone: the backend clears it within a day. */
  const discard = useCallback(
    async (id: string) => {
      try {
        await authedDelete(rewardsServiceUrls.evidenceFile(id), await getToken());
      } catch {
        // Nothing sends this id any more, so the form has nothing to tell the claimant.
      }
    },
    [getToken],
  );

  const settle = useCallback(
    (localId: string, outcome: Outcome) => {
      // Only a failed item can be retried, so only it needs its file kept.
      if (outcome.status === "done") files.current.delete(localId);
      if (!latest.current.some((item) => item.localId === localId)) {
        // Removed while it was still going up: the file landed after nobody wanted it.
        if (outcome.status === "done") void discard(outcome.id);
        return;
      }
      commit(latest.current.map((item) => (item.localId === localId ? settled(item, outcome) : item)));
    },
    [commit, discard],
  );

  const upload = useCallback(
    async (localId: string, file: File): Promise<void> => {
      try {
        const form = new FormData();
        form.append("file", file, file.name);
        const stored = await authedPostForm<RewardsEvidenceUpload>(rewardsServiceUrls.evidence, await getToken(), form);
        if (!stored?.id) throw new Error(NO_ID);
        settle(localId, { status: "done", id: stored.id });
      } catch (err) {
        settle(localId, { status: "failed", error: uploadError(err) });
      }
    },
    [getToken, settle],
  );

  const add = useCallback(
    (picked: readonly File[]) => {
      if (picked.length === 0) return;
      let list = latest.current;
      const refused: UploadRefusal[] = [];
      const started: Array<readonly [string, File]> = [];
      for (const file of picked) {
        const message = refusalOf(file, list.length);
        if (message) {
          refused.push({ name: file.name, message });
          continue;
        }
        serial.current += 1;
        const localId = `evidence-${serial.current}`;
        files.current.set(localId, file);
        list = [...list, { localId, name: file.name, size: file.size, status: "uploading" }];
        started.push([localId, file]);
      }
      setRefusals(refused);
      if (started.length === 0) return;
      commit(list);
      for (const [localId, file] of started) void upload(localId, file);
    },
    [commit, upload],
  );

  const remove = useCallback(
    (localId: string) => {
      const item = latest.current.find((i) => i.localId === localId);
      if (!item) return;
      files.current.delete(localId);
      commit(latest.current.filter((i) => i.localId !== localId));
      setRefusals([]);
      if (item.status === "done" && item.id) void discard(item.id);
    },
    [commit, discard],
  );

  const retry = useCallback(
    (localId: string) => {
      const item = latest.current.find((i) => i.localId === localId);
      const file = files.current.get(localId);
      if (!item || item.status !== "failed" || !file) return;
      commit(
        latest.current.map((i) =>
          i.localId === localId ? { localId, name: i.name, size: i.size, status: "uploading" } : i,
        ),
      );
      void upload(localId, file);
    },
    [commit, upload],
  );

  const doneIds = items.flatMap((item) => (item.status === "done" && item.id ? [item.id] : []));
  const pending = items.filter((item) => item.status === "uploading").length;
  const failed = items.filter((item) => item.status === "failed").length;
  return { items, refusals, add, remove, retry, doneIds, pending, failed };
}
