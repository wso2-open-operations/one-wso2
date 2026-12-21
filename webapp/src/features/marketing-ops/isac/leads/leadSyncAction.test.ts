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

import { describe, expect, it } from "vitest";
import type { IsacLeadSyncState } from "../api/isacTypes";
import { SF_SYNC_DENIED, WRITES_OFF_TIP, syncAction } from "./leadSyncAction";

const base: IsacLeadSyncState = {
  lead_id: 1,
  salesforce_id: "00Q1",
  status: null,
  queued_at: null,
  synced_at: null,
  error: null,
  syncable: true,
  needs_sync: true,
  pending_fields: ["phone", "title"],
  writes_enabled: true,
};
const state = (over: Partial<IsacLeadSyncState>) => ({ ...base, ...over });

describe("syncAction", () => {
  it("offers to send the pending fields", () => {
    expect(syncAction(base, true)).toMatchObject({ action: "send", tip: "Send enriched phone, title to the Salesforce Lead" });
  });

  it("offers nothing for a lead without a Salesforce id", () => {
    expect(syncAction(state({ salesforce_id: null }), true).action).toBeNull();
  });

  it("shows Synced once Salesforce has the latest values", () => {
    expect(syncAction(state({ status: "synced", needs_sync: false }), true)).toMatchObject({
      label: "Synced",
      action: null,
      status: { tone: "success" },
    });
  });

  it("offers a status check while a send is queued", () => {
    expect(syncAction(state({ status: "queued", needs_sync: false }), true)).toMatchObject({
      label: "Check status",
      action: "check",
    });
  });

  it("explains why there is nothing to send", () => {
    const a = syncAction(state({ syncable: false, skip_reason: "already_filled_in_salesforce" }), true);
    expect(a.action).toBeNull();
    expect(a.tip).toMatch(/only fills empty fields/);
  });

  it("offers a retry after a failure, with the error", () => {
    expect(syncAction(state({ status: "failed", error: "FIELD_INTEGRITY" }), true)).toMatchObject({
      label: "Retry sync",
      action: "send",
      status: { text: "Sync failed: FIELD_INTEGRITY", tone: "error" },
    });
  });

  it("offers no send while lead writes are switched off, but still a status check", () => {
    expect(syncAction(state({ writes_enabled: false }), true)).toMatchObject({ action: null, tip: WRITES_OFF_TIP });
    expect(syncAction(state({ writes_enabled: false, status: "queued", needs_sync: false }), true).action).toBe("check");
  });

  it("offers no send to someone outside the marketing team, but still a status check", () => {
    expect(syncAction(state({}), false)).toMatchObject({ action: null, tip: SF_SYNC_DENIED });
    expect(syncAction(state({ status: "queued", needs_sync: false }), false).action).toBe("check");
  });

  it("offers no send, and no denial, while access is still unknown", () => {
    expect(syncAction(state({}), undefined)).toMatchObject({ action: null, tip: "" });
  });
});
