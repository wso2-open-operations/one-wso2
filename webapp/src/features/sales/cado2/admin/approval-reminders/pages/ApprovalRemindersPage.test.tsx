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
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ApprovalRemindersPage from "./ApprovalRemindersPage";
import { Cado2ToastContext } from "@features/sales/cado2/components/toast/toastContext";

const setting = { data: undefined as unknown, error: null as unknown, isPending: true, isFetching: false, refetch: vi.fn() };
const save = {
  mutate: vi.fn(),
  reset: vi.fn(),
  isPending: false,
  error: null as unknown,
};

// Mocked so the page is tested without Asgardeo, the network or window.config.
vi.mock("@features/sales/cado2/admin/approval-reminders/api/useApprovalReminders", () => ({
  useApprovalReminders: () => setting,
  useSaveApprovalReminders: () => save,
}));

const base = { enabled: false, days: 2, emailsOn: true, configured: true, updatedByEmail: null, updatedAt: null };

beforeEach(() => {
  save.mutate.mockReset();
  Object.assign(save, { isPending: false, error: null });
});

describe("ApprovalRemindersPage (D208)", () => {
  it("turns reminders on with the shown days", async () => {
    Object.assign(setting, { isPending: false, data: base });
    render(<ApprovalRemindersPage />);
    const toggle = screen.getByRole("switch", { name: "Send reminders to approvers" });
    expect(toggle).not.toBeChecked();
    expect(screen.getByRole("combobox", { name: "Remind after" })).toHaveAttribute("aria-disabled", "true");

    await userEvent.setup().click(toggle);
    expect(save.mutate).toHaveBeenCalledWith({ enabled: true, days: 2 }, expect.anything());
  });

  it("changes the days, and turns reminders off without days", async () => {
    const user = userEvent.setup();
    Object.assign(setting, {
      isPending: false,
      data: { ...base, enabled: true, days: 3, updatedByEmail: "admin@example.com", updatedAt: "2026-12-21T10:00:00Z" },
    });
    render(<ApprovalRemindersPage />);
    expect(screen.getByText("Last changed 21 Dec 2026 · admin@example.com")).toBeInTheDocument();
    expect(screen.getByText(/another one every 3 days until they approve or return/)).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: "Remind after" }));
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: "5 days" }));
    expect(save.mutate).toHaveBeenCalledWith({ enabled: true, days: 5 }, expect.anything());

    await user.click(screen.getByRole("switch", { name: "Send reminders to approvers" }));
    expect(save.mutate).toHaveBeenLastCalledWith({ enabled: false, days: undefined }, expect.anything());
  });

  it("says when approval emails are off, or email can't be sent here", () => {
    Object.assign(setting, { isPending: false, data: { ...base, emailsOn: false } });
    const { unmount } = render(<ApprovalRemindersPage />);
    expect(screen.getByText(/Approval emails are off/)).toBeInTheDocument();
    unmount();

    Object.assign(setting, { isPending: false, data: { ...base, configured: false, emailsOn: false } });
    render(<ApprovalRemindersPage />);
    expect(screen.getByText(/isn.t set up in this environment/)).toBeInTheDocument();
    expect(screen.queryByText(/Approval emails are off/)).toBeNull();
  });

  it("says when a change is saved, in a toast", async () => {
    const toast = vi.fn();
    save.mutate.mockImplementation((input: { enabled: boolean; days?: number }, opts: { onSuccess: (v: unknown) => void }) =>
      opts.onSuccess({ ...base, enabled: input.enabled, days: input.days ?? 2 }),
    );
    Object.assign(setting, { isPending: false, data: base });
    render(
      <Cado2ToastContext.Provider value={toast}>
        <ApprovalRemindersPage />
      </Cado2ToastContext.Provider>,
    );
    await userEvent.setup().click(screen.getByRole("switch", { name: "Send reminders to approvers" }));
    expect(toast).toHaveBeenCalledWith("Reminders on: after 2 days");
  });

  it("can't be changed again while a change is saving", () => {
    Object.assign(save, { isPending: true });
    Object.assign(setting, { isPending: false, data: { ...base, enabled: true } });
    render(<ApprovalRemindersPage />);
    expect(screen.getByRole("switch", { name: "Send reminders to approvers" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Remind after" })).toHaveAttribute("aria-disabled", "true");
  });

  it("says when a change couldn't be saved", () => {
    Object.assign(save, { error: new Error("Server error") });
    Object.assign(setting, { isPending: false, data: base });
    render(<ApprovalRemindersPage />);
    expect(screen.getByText(/Couldn.t change the approval reminders/)).toBeInTheDocument();
  });

  it("shows the default 2 days when the saved days are missing or out of range", () => {
    for (const days of [null, 0, 15]) {
      Object.assign(setting, { isPending: false, data: { ...base, enabled: true, days } });
      const { unmount } = render(<ApprovalRemindersPage />);
      expect(screen.getByText(/after 2 days, its approvers get a/)).toBeInTheDocument();
      expect(screen.getByRole("combobox", { name: "Remind after" })).toHaveTextContent("2 days");
      unmount();
    }
  });
});
