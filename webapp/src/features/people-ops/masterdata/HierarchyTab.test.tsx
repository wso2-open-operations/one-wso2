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

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { OrgChartBusinessUnit, OrgChartTeam } from "../api/peopleOpsTypes";

const team = (overrides: Partial<OrgChartTeam>): OrgChartTeam => ({
  id: 10,
  name: "Platform",
  headEmail: "",
  isActive: true,
  mappingId: 100,
  mappingHeadEmail: "",
  mappingIsActive: true,
  subTeams: [
    {
      id: 20,
      name: "Runtime",
      headEmail: "",
      isActive: true,
      mappingId: 200,
      mappingHeadEmail: "",
      mappingIsActive: true,
      units: [],
    },
  ],
  ...overrides,
});

const tree: OrgChartBusinessUnit[] = [
  {
    id: 1,
    name: "Engineering",
    headEmail: "",
    isActive: true,
    activeEmployeeCount: 5,
    teams: [
      team({}),
      team({ id: 11, name: "Retired Team", isActive: false, mappingId: 101, subTeams: [] }),
      team({ id: 12, name: "Moved Team", mappingIsActive: false, mappingId: 102, subTeams: [] }),
    ],
  },
  { id: 2, name: "Old BU", headEmail: "", isActive: false, activeEmployeeCount: 0, teams: [] },
];

const updateMapping = vi.fn(async () => null);
vi.mock("../api/useOrgHierarchy", () => ({
  useOrgHierarchy: () => ({ data: tree, isPending: false, isError: false, refetch: vi.fn() }),
  useCreateMapping: () => ({ mutateAsync: vi.fn() }),
  useUpdateMapping: () => ({ mutateAsync: updateMapping }),
}));
vi.mock("../api/useOrgChartEntities", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/useOrgChartEntities")>()),
  useOrgChartEntities: () => ({ data: [], isPending: false, isError: false }),
  useEmployeesBasicInfo: () => ({ data: [], isPending: false, isLoading: false, isError: false }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: HierarchyTab } = await import("./HierarchyTab");

const show = () =>
  render(
    <NotificationsProvider>
      <HierarchyTab />
    </NotificationsProvider>,
  );

// As in the People App, a deactivated business unit or a deactivated team,
// sub team or unit can't be opened or edited from here — reactivate it on its
// own tab first. Inactive only under this parent is a placement setting, and
// stays editable.
describe("HierarchyTab and deactivated entities", () => {
  it("won't open a deactivated business unit", () => {
    show();
    expect(screen.queryByRole("button", { name: /Old BU/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Engineering/ })).toBeInTheDocument();
  });

  it("says why, and where to change it", async () => {
    show();
    await userEvent.setup().hover(screen.getByText("Old BU"));
    expect(
      await screen.findByText(
        "This product group is deactivated. To make changes, reactivate it on the Product groups tab first.",
      ),
    ).toBeInTheDocument();
  });

  it("won't open or edit a deactivated team", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /Engineering/ }));
    expect(screen.queryByRole("button", { name: /^Retired Team/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit Retired Team" })).toBeNull();
  });

  it("still edits a team that's only inactive in this business unit", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: /Engineering/ }));
    expect(screen.getByRole("button", { name: "Edit Moved Team" })).toBeInTheDocument();
  });
});

// The People App closes the branch you just switched off, rather than leaving
// its sub teams on screen under a team that's no longer active here.
describe("HierarchyTab frame", () => {
  it("is on white, not the page's grey", () => {
    show();
    let frame: HTMLElement | null = screen.getByText("Product groups");
    while (frame && getComputedStyle(frame).display !== "grid") frame = frame.parentElement;
    expect(getComputedStyle(frame!).backgroundColor).toBe("rgb(255, 255, 255)");
  });
});

describe("HierarchyTab after switching off the selected team here", () => {
  it("clears the selection below it", async () => {
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Engineering/ }));
    await user.click(screen.getByRole("button", { name: /^Platform/ }));
    expect(screen.getByRole("button", { name: /^Runtime/ })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit Platform" }));
    await user.click(screen.getByRole("switch", { name: /Active here/ }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(updateMapping).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Runtime/ })).toBeNull());
  });
});
