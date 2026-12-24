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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpError } from "@api/http";
import type { IsacLeadSyncState } from "../api/isacTypes";
import LeadSalesforceSync from "./LeadSalesforceSync";

const SENDABLE: IsacLeadSyncState = {
  lead_id: 7,
  salesforce_id: "00Q7",
  status: null,
  queued_at: null,
  synced_at: null,
  error: null,
  syncable: true,
  needs_sync: true,
  pending_fields: ["phone"],
  writes_enabled: true,
};

const m = vi.hoisted(() => {
  const mutation = () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, error: null });
  return {
    state: {} as Record<string, unknown>,
    canSync: true as boolean | undefined,
    run: {} as Record<string, unknown>,
    send: mutation(),
    refresh: mutation(),
  };
});
vi.mock("../api/useIsac", () => ({
  useIsacCanSyncSalesforce: () => m.canSync,
  useIsacLeadSyncState: () => m.state,
  useIsacSyncRun: (runId: string | null) => (runId ? m.run : { data: undefined, isError: false }),
  useSendIsacLeadToSalesforce: () => m.send,
  useRefreshIsacLeadSync: () => m.refresh,
}));

beforeEach(() => {
  m.canSync = true;
  m.state = { data: SENDABLE, isError: false, isFetching: false, refetch: vi.fn() };
  m.run = { data: { status: "done", counts: { queued: 1 } }, isError: false };
  m.send.mutate = vi.fn((_id: number, opts?: { onSuccess?: (r: { run_id: string }) => void }) =>
    opts?.onSuccess?.({ run_id: "r1" }),
  );
  m.refresh.mutate = vi.fn((_v: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.());
});

describe("LeadSalesforceSync", () => {
  it("offers Retry, with ISAC's reason, when the sync state can't be read", async () => {
    const refetch = vi.fn();
    const error = new HttpError("/crm-sync/leads/7", 500, JSON.stringify({ detail: "Database unavailable" }));
    m.state = { data: undefined, isError: true, isFetching: false, error, refetch };
    render(<LeadSalesforceSync leadId={7} />);
    expect(screen.getByText("Couldn't read the Salesforce sync state. Database unavailable")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("shows Synced, not the earlier send's message, once Salesforce has applied it", async () => {
    const { rerender } = render(<LeadSalesforceSync leadId={7} />);
    await userEvent.click(screen.getByRole("button", { name: "Sync to Salesforce" }));
    m.state = { ...m.state, data: { ...SENDABLE, status: "synced", needs_sync: false, synced_at: null } };
    rerender(<LeadSalesforceSync leadId={7} />);
    expect(screen.queryByText("Sent. Salesforce will update shortly.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Synced" })).toBeDisabled();
  });

  it("says an interrupted send will be retried", async () => {
    m.run = { data: { status: "interrupted" }, isError: false };
    render(<LeadSalesforceSync leadId={7} />);
    await userEvent.click(screen.getByRole("button", { name: "Sync to Salesforce" }));
    expect(screen.getByText("The send was interrupted. It is retried automatically.")).toBeInTheDocument();
  });

  it("replaces the earlier send's message with the result of a status check", async () => {
    const { rerender } = render(<LeadSalesforceSync leadId={7} />);
    await userEvent.click(screen.getByRole("button", { name: "Sync to Salesforce" }));
    expect(screen.getByText("Sent. Salesforce will update shortly.")).toBeInTheDocument();

    m.state = { ...m.state, data: { ...SENDABLE, status: "queued", needs_sync: false, queued_at: null } };
    rerender(<LeadSalesforceSync leadId={7} />);
    await userEvent.click(screen.getByRole("button", { name: "Check status" }));

    m.state = { ...m.state, data: { ...SENDABLE, status: "failed", error: "FIELD_INTEGRITY" } };
    rerender(<LeadSalesforceSync leadId={7} />);
    expect(screen.queryByText("Sent. Salesforce will update shortly.")).not.toBeInTheDocument();
    expect(screen.getByText("Sync failed: FIELD_INTEGRITY")).toBeInTheDocument();
  });

  it("keeps Sync to Salesforce disabled for someone outside the marketing team", () => {
    m.canSync = false;
    render(<LeadSalesforceSync leadId={7} />);
    expect(screen.getByRole("button", { name: "Sync to Salesforce" })).toBeDisabled();
  });
});
