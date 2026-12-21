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

import type { IsacLeadSyncState } from "../api/isacTypes";
import { formatDateTime } from "../lib/leadFormat";

export type SyncActionKind = "send" | "check" | null;

export interface SyncAction {
  label: string;
  action: SyncActionKind;
  tip: string;
  status: { text: string; tone: "success" | "warning" | "error" } | null;
}

const SKIP_TIPS: Record<string, string> = {
  already_filled_in_salesforce: "Salesforce already has a value in every enriched field. ISAC only fills empty fields.",
  salesforce_lookup_failed: "Couldn't check the lead's current values in Salesforce. Try again later.",
  not_in_salesforce: "This lead is no longer in Salesforce.",
};

export const WRITES_OFF_TIP = "Sending leads to Salesforce is switched off in this environment.";
export const SF_SYNC_DENIED = "Sending to Salesforce is limited to the marketing team (a Marketing Ops group).";

/** What the lead's Salesforce button offers, given its sync state and whether the caller may send. */
export function syncAction(s: IsacLeadSyncState, canSync: boolean | undefined): SyncAction {
  const failed = s.status === "failed"
    ? { text: `Sync failed${s.error ? `: ${s.error}` : ""}`, tone: "error" as const }
    : null;
  const fields = s.pending_fields.join(", ");
  let result: SyncAction = {
    label: "Sync to Salesforce",
    action: "send",
    tip: fields ? `Send enriched ${fields} to the Salesforce Lead` : "",
    status: null,
  };

  if (!s.salesforce_id) {
    result = { ...result, action: null, tip: "This lead has no Salesforce Lead Id." };
  } else if (s.status === "synced" && !s.needs_sync) {
    return {
      label: "Synced",
      action: null,
      tip: "Salesforce has the latest enriched fields.",
      status: { text: `Synced ${formatDateTime(s.synced_at)}`, tone: "success" },
    };
  } else if (s.status === "queued" && !s.needs_sync) {
    return {
      label: "Check status",
      action: "check",
      tip: "Ask whether Salesforce has applied the update.",
      status: { text: `Queued ${formatDateTime(s.queued_at)}`, tone: "warning" },
    };
  } else if (!s.syncable) {
    result = {
      ...result,
      action: null,
      tip: SKIP_TIPS[s.skip_reason ?? ""] ?? "No enriched fields to send yet.",
      status: failed,
    };
  } else if (failed) {
    result = { ...result, label: "Retry sync", status: failed };
  } else if (s.status) {
    result = {
      ...result,
      tip: "Enriched fields changed since the last sync.",
      status: { text: "Changed since last sync", tone: "warning" },
    };
  }

  if (result.action === "send" && s.writes_enabled === false) {
    result = { ...result, action: null, tip: WRITES_OFF_TIP };
  } else if (result.action === "send" && !canSync) {
    result = { ...result, action: null, tip: canSync === false ? SF_SYNC_DENIED : "" };
  }
  return result;
}
