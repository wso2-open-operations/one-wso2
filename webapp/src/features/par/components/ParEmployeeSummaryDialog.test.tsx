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
import type { ParEmployeeSummary } from "../api/types";

type SummaryQuery = {
  data?: ParEmployeeSummary[];
  isLoading: boolean;
  isError: boolean;
  isSuccess: boolean;
  isFetching: boolean;
  error: Error | null;
  refetch: () => void;
};
let summaryQuery: SummaryQuery;
const askedFor: { email?: string; enabled?: boolean } = {};

vi.mock("../api/useParAdmin", () => ({
  useParEmployeeSummary: (email: string, enabled: boolean) => {
    askedFor.email = email;
    askedFor.enabled = enabled;
    return summaryQuery;
  },
}));
vi.mock("@features/leave/api/useLeaveData", () => ({
  useLeaveEmployees: () => ({
    data: [
      {
        firstName: "Lina",
        lastName: "Lead",
        workEmail: "lina@example.com",
        employeeThumbnail: "",
        employeeStatus: null,
      },
      {
        firstName: "Asha",
        lastName: "Admin",
        workEmail: "asha@example.com",
        employeeThumbnail: "",
        employeeStatus: null,
      },
    ],
  }),
}));
vi.mock("../api/useEmployeeThumbnails", () => ({ useEmployeeThumbnails: () => () => undefined }));

const { default: ParEmployeeSummaryDialog } = await import("./ParEmployeeSummaryDialog");

const succeeded = (data: ParEmployeeSummary[]): SummaryQuery => ({
  data,
  isLoading: false,
  isError: false,
  isSuccess: true,
  isFetching: false,
  error: null,
  refetch: vi.fn(),
});

const openCycle: ParEmployeeSummary = {
  parCycleId: 10,
  parCycleName: "2026 H2",
  parCycleStatus: "OPEN",
  parCycleStartDate: "2026-07-01",
  parCycleEndDate: "2026-12-31",
  parEmployeeStatus: "SHARED",
  parLeadStatus: "DRAFT",
  parLeadEmail: "lina@example.com",
  parSharedBy: null,
  parUpdatedOn: "2026-12-01 08:00:00.000000",
};
const closedCycle: ParEmployeeSummary = {
  parCycleId: 9,
  parCycleName: "2026 H1",
  parCycleStatus: "CLOSED",
  parCycleStartDate: "2026-01-01",
  parCycleEndDate: "2026-06-30",
  parEmployeeStatus: "SHARED",
  parLeadStatus: "SHARED",
  parLeadEmail: "lina@example.com",
  parSharedBy: "asha@example.com",
  parUpdatedOn: "2026-03-05 14:30:00.000000",
};

function renderDialog(open = true) {
  render(
    <ParEmployeeSummaryDialog
      open={open}
      onClose={vi.fn()}
      employeeEmail="emma@example.com"
      employeeName="Emma Employee"
    />,
  );
}

const cardOf = (cycleName: string) => screen.getByText(cycleName).closest(".MuiCard-root") as HTMLElement;

describe("ParEmployeeSummaryDialog", () => {
  beforeEach(() => {
    summaryQuery = succeeded([openCycle, closedCycle]);
  });

  it("asks for nothing while closed", () => {
    renderDialog(false);
    expect(askedFor).toEqual({ email: "emma@example.com", enabled: false });
  });

  it("asks for the employee's summary while open", () => {
    renderDialog();
    expect(askedFor).toEqual({ email: "emma@example.com", enabled: true });
    expect(screen.getByText("Employee PAR Summary")).toBeTruthy();
    expect(screen.getByText("Emma Employee")).toBeTruthy();
    expect(screen.getByText("emma@example.com")).toBeTruthy();
  });

  it("lists each cycle, the open one marked Active, with when each PAR was completed and who shared it", () => {
    renderDialog();
    const names = screen.getAllByText(/^2026 H[12]$/).map((n) => n.textContent);
    expect(names).toEqual(["2026 H2", "2026 H1"]);
    expect(within(cardOf("2026 H2")).getByText("Active")).toBeTruthy();
    expect(within(cardOf("2026 H1")).queryByText("Active")).toBeNull();
    expect(screen.getByText(/Jul 1, 2026/)).toBeTruthy();
    expect(screen.getByText(/Dec 31, 2026/)).toBeTruthy();

    expect(screen.getByText("PAR Awaiting Completion")).toBeTruthy();
    expect(screen.getByText("Completed on: Mar 5, 2026, 02:30 PM")).toBeTruthy();
    expect(screen.getByText("PAR Shared By")).toBeTruthy();
    expect(screen.getByText("Asha Admin")).toBeTruthy();
  });

  it("lists the newest cycle first whatever order the backend sends", () => {
    summaryQuery = succeeded([closedCycle, openCycle]);
    renderDialog();
    expect(screen.getAllByText(/^2026 H[12]$/).map((n) => n.textContent)).toEqual(["2026 H2", "2026 H1"]);
  });

  it("names no person, and shows no photo, for a rating the system gave after a missed deadline", () => {
    summaryQuery = succeeded([{ ...closedCycle, parSharedBy: "SYSTEM" }]);
    renderDialog();
    expect(within(cardOf("2026 H1")).getByText("Auto-assigned (deadline missed)")).toBeTruthy();
    expect(screen.queryByText("SYSTEM")).toBeNull();
    expect(within(cardOf("2026 H1")).queryByText("A")).toBeNull();
  });

  it("names the lead when a shared PAR doesn't say who shared it", () => {
    summaryQuery = succeeded([{ ...closedCycle, parSharedBy: null }]);
    renderDialog();
    expect(screen.getByText("Lina Lead")).toBeTruthy();
  });

  it("says so when the employee has no PARs", () => {
    summaryQuery = succeeded([]);
    renderDialog();
    expect(screen.getByText("No PAR History Available")).toBeTruthy();
    expect(screen.getByText("No performance review cycles found for this employee.")).toBeTruthy();
  });

  it("says so when the summary can't be loaded", () => {
    summaryQuery = {
      isLoading: false,
      isError: true,
      isSuccess: false,
      isFetching: false,
      error: new Error("boom"),
      refetch: vi.fn(),
    };
    renderDialog();
    expect(screen.getByText("Error occurred while retrieving employee PAR summary")).toBeTruthy();
  });
});
