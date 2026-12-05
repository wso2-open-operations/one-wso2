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
import type { OrgReference } from "@features/my/api/orgTypes";
import type { OrgSelection } from "@features/my/api/useOrgReference";
import { EmployeeStatus } from "../api/peopleOpsTypes";

// The option lists are the network edge. Teams depend on the business unit
// chosen, which is what makes the lists narrow.
const lists = vi.hoisted(() => ({
  isError: false,
  selections: [] as unknown[],
}));
vi.mock("@features/my/api/useOrgReference", () => ({
  useOrgReference: (selection: OrgSelection): OrgReference => {
    lists.selections.push(selection);
    return {
      businessUnits: [
        { id: 1, label: "Engineering" },
        { id: 2, label: "Sales" },
      ],
      teams:
        selection.businessUnitId === 2
          ? [{ id: 20, label: "Channel Sales" }]
          : [
              { id: 10, label: "Platform" },
              { id: 20, label: "Channel Sales" },
            ],
      // A sub team can sit under several teams; with no team chosen, every one.
      subTeams:
        selection.teamId === 10
          ? [{ id: 31, label: "Support" }]
          : [
              { id: 30, label: "Sales" },
              { id: 31, label: "Support" },
            ],
      units: [],
      careerFunctions: [],
      designations: [{ id: 1, label: "Software Engineer" }],
      companies: [],
      offices: [],
      employmentTypes: [
        { id: 1, label: "Permanent" },
        { id: 4, label: "Internship" },
      ],
      managers: [{ email: "lead@example.com" }],
      isLoading: false,
      isError: lists.isError,
    };
  },
}));
vi.mock("../api/useLeadershipGroups", () => ({
  useLeadershipGroups: () => ({
    data: [
      { id: 7, label: "Business Leadership" },
      { id: 8, label: "Senior Leadership" },
    ],
    isLoading: false,
    isError: false,
  }),
}));

const { default: ReportFilterDialog } = await import("./ReportFilterDialog");
type Props = Parameters<typeof ReportFilterDialog>[0];

beforeEach(() => {
  lists.isError = false;
  lists.selections.length = 0;
});

const show = (props: Partial<Props> = {}) =>
  render(
    <ReportFilterDialog
      open
      onClose={vi.fn()}
      applied={{ employeeStatus: EmployeeStatus.Active }}
      onApply={vi.fn()}
      onClearAll={vi.fn()}
      {...props}
    />,
  );

async function choose(user: ReturnType<typeof userEvent.setup>, field: string | RegExp, option: string) {
  await user.click(screen.getByRole("combobox", { name: field }));
  await user.click(await screen.findByRole("option", { name: option }));
}

describe("ReportFilterDialog", () => {
  // The backend stores "Not Specified" (its column default); "Other" matched
  // nobody, and nobody could filter on Not Specified.
  it("offers the genders the backend stores", async () => {
    show();
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Gender" }));
    const options = (await screen.findAllByRole("option")).map((o) => o.textContent);
    expect(options).toEqual(["Male", "Female", "Not Specified"]);
  });

  // It filters on the designation, and the People App calls it that.
  it("labels the designation filter as the People App does", () => {
    show();
    expect(screen.getByRole("combobox", { name: "Designation" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Job role" })).toBeNull();
  });

  // The People App's "Leadership Attribute (has all selected)": the backend
  // keeps only people holding every attribute chosen.
  it("filters on leadership attributes, keeping people who hold all of them", async () => {
    const onApply = vi.fn();
    show({ onApply });
    const user = userEvent.setup();
    await choose(user, /Leadership attributes/, "Senior Leadership");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ leadershipGroupIds: [8] }));
  });

  it("says so when some options couldn't be loaded", () => {
    lists.isError = true;
    show();
    expect(screen.getByText(/Some filter options couldn't be loaded/)).toBeInTheDocument();
  });
});

// Each list narrows by the level directly above it, once that's chosen, as My
// Team does. In the People App the lists never narrowed.
describe("ReportFilterDialog org filters", () => {
  // A sub team can sit under several teams and business units, so "a business
  // unit's Sales sub team, in any team" is a filter People Ops uses.
  it("takes a business unit and a sub team with no team between them", async () => {
    const onApply = vi.fn();
    show({ onApply });
    const user = userEvent.setup();
    await choose(user, "Product group", "Engineering");
    await choose(user, "Sub team", "Sales");
    expect(lists.selections.at(-1)).toMatchObject({ businessUnitId: 1, teamId: null, subTeamId: 30 });
    await user.click(screen.getByRole("button", { name: "Apply" }));
    const applied = onApply.mock.calls[0][0] as Record<string, unknown>;
    expect(applied).toMatchObject({ businessUnitId: 1, subTeamId: 30 });
    expect(applied.teamId).toBeUndefined();
  });

  it("narrows the teams to the business unit chosen", async () => {
    show();
    const user = userEvent.setup();
    await choose(user, "Product group", "Sales");
    expect(lists.selections.at(-1)).toMatchObject({ businessUnitId: 2 });
    await user.click(screen.getByRole("combobox", { name: "Team" }));
    const teams = (await screen.findAllByRole("option")).map((o) => o.textContent);
    expect(teams).toEqual(["Channel Sales"]);
  });

  it("clears the team when the business unit changes", async () => {
    const onApply = vi.fn();
    show({ onApply, applied: { employeeStatus: EmployeeStatus.Active, businessUnitId: 1, teamId: 10 } });
    const user = userEvent.setup();
    await choose(user, "Product group", "Sales");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    const applied = onApply.mock.calls[0][0] as Record<string, unknown>;
    expect(applied.businessUnitId).toBe(2);
    expect(applied.teamId).toBeUndefined();
  });

  it("offers the managers from the shared list", async () => {
    show();
    await userEvent.setup().click(screen.getByRole("combobox", { name: "Manager email" }));
    expect(await screen.findByRole("option", { name: "lead@example.com" })).toBeInTheDocument();
  });
});

// The All Employees list's version of the dialog, as the People App's list
// has it: several employment types and statuses at once, and no leadership
// filter.
describe("ReportFilterDialog for the All Employees list", () => {
  const showForList = (props: Partial<Props> = {}) =>
    show({
      multipleEmploymentTypes: true,
      showStatusesFilter: true,
      showLeadershipFilter: false,
      applied: { employeeStatuses: [EmployeeStatus.Active], excludeFutureStartDate: true },
      ...props,
    });

  it("takes several employment types at once", async () => {
    const onApply = vi.fn();
    showForList({ onApply });
    const user = userEvent.setup();
    await choose(user, "Employment type", "Permanent");
    await choose(user, "Employment type", "Internship");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    const applied = onApply.mock.calls[0][0] as Record<string, unknown>;
    expect(applied.employmentTypeIds).toEqual([1, 4]);
    expect(applied.employmentTypeId).toBeUndefined();
  });

  it("filters on several statuses, New joiner and Left included", async () => {
    const onApply = vi.fn();
    showForList({ onApply });
    const user = userEvent.setup();
    await user.click(screen.getByRole("combobox", { name: "Employee status" }));
    const options = (await screen.findAllByRole("option")).map((o) => o.textContent);
    expect(options).toEqual(expect.arrayContaining(["New joiner", "Left"]));
    await user.click(screen.getByRole("option", { name: "Left" }));
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect((onApply.mock.calls[0][0] as { employeeStatuses: string[] }).employeeStatuses).toEqual([
      EmployeeStatus.Active,
      EmployeeStatus.Left,
    ]);
  });

  it("has no leadership filter", () => {
    showForList();
    expect(screen.queryByRole("combobox", { name: /Leadership attributes/ })).toBeNull();
  });
});
