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

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ScheduledChange } from "../api/peopleOpsTypes";

const pending = vi.hoisted(() => ({ changes: [] as ScheduledChange[], cancel: vi.fn(), fails: false, refetch: vi.fn() }));
vi.mock("../api/useScheduledChanges", () => ({
  useScheduledChanges: () =>
    pending.fails
      ? { data: undefined, isError: true, isFetching: false, refetch: pending.refetch }
      : { data: pending.changes, isError: false },
  useCancelScheduledChange: () => ({ mutateAsync: pending.cancel, isPending: false }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: PendingChangesBanner } = await import("./PendingChangesBanner");

const change = (overrides: Partial<ScheduledChange> = {}): ScheduledChange => ({
  id: 7,
  employeeId: 1,
  employeeIdentifier: "LK100003",
  effectiveDate: "2026-12-01",
  changes: { team_id: 12, manager_email: "lead@example.com" },
  expected: {},
  status: "PENDING",
  appliedOn: null,
  failureReason: null,
  createdBy: "admin@example.com",
  createdOn: "2026-11-20T10:00:00",
  ...overrides,
});

const show = (canCancel: boolean) =>
  render(
    <NotificationsProvider>
      <PendingChangesBanner employeeId="LK100003" canCancel={canCancel} />
    </NotificationsProvider>,
  );

beforeEach(() => {
  pending.changes = [change()];
  pending.cancel.mockReset();
  pending.cancel.mockResolvedValue(undefined);
  pending.fails = false;
  pending.refetch.mockReset();
});

// Without it the record reads as settled when a change is already queued —
// whoever reads it before the day would work from a value about to change.
describe("PendingChangesBanner", () => {
  it("says what will change, on which day, and who scheduled it", () => {
    show(false);
    expect(screen.getByText("Team, Lead changes on 1 Dec 2026")).toBeInTheDocument();
    expect(screen.getByText("Scheduled by admin@example.com")).toBeInTheDocument();
  });

  // Not left looking like nothing is scheduled.
  it("names a product group change the way HR does", () => {
    pending.changes = [change({ changes: { business_unit_id: 3 } })];
    show(false);
    expect(screen.getByText("Product group changes on 1 Dec 2026")).toBeInTheDocument();
  });

  it("says when it couldn't check, and asks again", async () => {
    pending.fails = true;
    show(false);
    expect(screen.getByText("Couldn't check for scheduled changes to this record.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(pending.refetch).toHaveBeenCalledTimes(1);
  });

  it("shows nothing when nothing is scheduled", () => {
    pending.changes = [];
    const { container } = show(true);
    expect(container).toBeEmptyDOMElement();
  });

  // Cancelling is the same permission as editing: admin only.
  it("offers no cancel to someone who can't edit the record", () => {
    show(false);
    expect(screen.queryByRole("button", { name: /Cancel/ })).toBeNull();
  });

  it("cancels a change once confirmed, as the People App does", async () => {
    show(true);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Cancel scheduled change?")).toBeInTheDocument();
    expect(
      screen.getByText("Team, Lead will no longer change on 1 Dec 2026. The record stays as it is."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel change" }));
    expect(pending.cancel).toHaveBeenCalledWith(7);
    expect(await screen.findByText("Scheduled change cancelled.")).toBeInTheDocument();
  });

  it("keeps it when asked to", async () => {
    show(true);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));
    expect(pending.cancel).not.toHaveBeenCalled();
  });
});
