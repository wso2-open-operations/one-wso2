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

import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ApproversPage from "./ApproversPage";
import type { ApproverGroup, ApproverRole } from "../api/useApproverDirectory";

const directory = { data: undefined as unknown, error: null as unknown, isPending: true, isFetching: false, refetch: vi.fn() };

// Mocked so the page is tested without Asgardeo, the network or window.config.
vi.mock("@features/sales/cado2/admin/approvers/api/useApproverDirectory", () => ({
  useApproverDirectory: () => directory,
}));

const group = (region: string | null, approvers: string[], status = "FOUND"): ApproverGroup =>
  ({ region, status, approvers }) as ApproverGroup;
const role = (code: string, roleLabel: string, regional: boolean, groups: ApproverGroup[]): ApproverRole => ({
  role: code,
  roleLabel,
  regional,
  groups,
});

const data = {
  configured: true,
  regions: ["NA", "EU"],
  chain: [
    role("REGIONAL_DIRECTOR", "Regional Director", true, [group("NA", ["rd.na@example.com"]), group("EU", ["rd.eu@example.com"])]),
    role("AREA_GM", "Area GM", true, [group("NA", ["gm.one@example.com", "gm.two@example.com"]), group("EU", [], "NONE")]),
    role("CRO", "CRO", false, [group(null, ["cro@example.com"])]),
    role("CFO", "CFO", false, [group(null, [], "UNAVAILABLE")]),
  ],
  others: [role("DEAL_DESK", "Deal Desk", false, [group(null, ["dd1@example.com", "dd2@example.com"])])],
};

describe("ApproversPage (D209)", () => {
  it("draws one tree: the chain in steps, each role once, a regional role region by region", () => {
    Object.assign(directory, { isPending: false, data });
    render(<ApproversPage />);

    expect(screen.queryByRole("tab")).toBeNull();
    const chain = screen.getByRole("list", { name: "Discount Approval Chain" });
    const items = within(chain).getAllByRole("listitem");
    expect(items.map((i) => i.getAttribute("aria-label"))).toEqual(["Regional Director", "Area GM", "CRO", "CFO"]);
    expect(within(items[0]).getByText("Step 1")).toBeInTheDocument();
    expect(within(items[0]).getByText("By region")).toBeInTheDocument();
    expect(within(items[0]).getByText("rd.na@example.com")).toBeInTheDocument();
    expect(within(items[0]).getByText("rd.eu@example.com")).toBeInTheDocument();
    expect(within(items[1]).getByText("Nobody in EU. Assign it in Asgardeo.")).toBeInTheDocument();
    expect(within(items[2]).getByText("All regions")).toBeInTheDocument();
    expect(within(items[3]).getByText("Couldn't load the people right now.")).toBeInTheDocument();

    const others = screen.getByRole("list", { name: "Other Approvers" });
    expect(within(others).getByText("dd1@example.com")).toBeInTheDocument();
    expect(within(others).getByText("dd2@example.com")).toBeInTheDocument();
    // The gaps, up front.
    expect(screen.getByText(/Nobody holds Area GM in EU\./)).toBeInTheDocument();
  });

  it("narrows the regional roles to one region", async () => {
    Object.assign(directory, { isPending: false, data });
    render(<ApproversPage />);
    await userEvent.setup().click(screen.getByRole("button", { name: "NA" }));

    expect(screen.getByRole("button", { name: "NA" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("rd.na@example.com")).toBeInTheDocument();
    expect(screen.queryByText("rd.eu@example.com")).toBeNull();
    expect(screen.getByText("cro@example.com")).toBeInTheDocument();
    expect(screen.queryByText(/Nobody holds Area GM/)).toBeNull();
    expect(screen.getByText("Region NA")).toBeInTheDocument();
  });

  it("says when the lookup isn't set up here, or there's nothing to show", () => {
    Object.assign(directory, { isPending: false, data: { configured: false, regions: [], chain: [], others: [] } });
    const { unmount } = render(<ApproversPage />);
    expect(screen.getByText(/isn.t set up in this environment/)).toBeInTheDocument();
    unmount();

    Object.assign(directory, { isPending: false, data: { configured: true, regions: [], chain: [], others: [] } });
    render(<ApproversPage />);
    expect(screen.getByText("No approval roles to show.")).toBeInTheDocument();
  });

  it("doesn't break on a role with no groups, or a card that would be empty: it says nobody holds it", async () => {
    Object.assign(directory, {
      isPending: false,
      data: {
        configured: true,
        regions: ["NA", "AFRICA"],
        chain: [
          role("REGIONAL_DIRECTOR", "Regional Director", true, [group("NA", ["rd.na@example.com"])]),
          role("AREA_GM", "Area GM", true, [group("NA", []), group("AFRICA", ["gm.af@example.com"])]),
          role("CFO", "CFO", false, []),
        ],
        others: [],
      },
    });
    render(<ApproversPage />);
    const items = within(screen.getByRole("list", { name: "Discount Approval Chain" })).getAllByRole("listitem");
    expect(within(items[0]).getByText("Nobody in AFRICA. Assign it in Asgardeo.")).toBeInTheDocument();
    expect(within(items[1]).getByText("Nobody in NA. Assign it in Asgardeo.")).toBeInTheDocument();
    expect(within(items[2]).getByText("Nobody holds this role. Assign it in Asgardeo.")).toBeInTheDocument();
    expect(screen.getByText(/Nobody holds Regional Director in AFRICA; Area GM in NA; CFO\./)).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole("button", { name: "AFRICA" }));
    expect(within(items[0]).getByText("Nobody in AFRICA. Assign it in Asgardeo.")).toBeInTheDocument();
    expect(within(items[1]).getByText("gm.af@example.com")).toBeInTheDocument();
  });

  it("shows each person's initials", () => {
    Object.assign(directory, { isPending: false, data });
    render(<ApproversPage />);
    const rd = within(screen.getByRole("list", { name: "Discount Approval Chain" })).getAllByRole("listitem")[0];
    expect(within(rd).getByText("RN")).toBeInTheDocument();
  });
});
