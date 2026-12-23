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
import {
  type AuditFilter,
  APPROVALS_TABS,
  CATALOG_TABS,
  REWARDS_ADMIN_GROUP_ID,
  REWARDS_ADMIN_ITEM_IDS,
  REWARDS_ADMIN_PATH,
  REWARDS_ADMIN_SCREENS,
  rewardsAdminPaths,
} from "./rewardsAdminItems";

describe("rewardsAdminPaths", () => {
  it("roots the admin screens under People Ops", () => {
    expect(REWARDS_ADMIN_PATH).toBe("/people-ops/rewards");
    expect(rewardsAdminPaths.root).toBe("/people-ops/rewards");
    expect(rewardsAdminPaths.approvals).toBe("/people-ops/rewards/approvals");
    expect(rewardsAdminPaths.payments).toBe("/people-ops/rewards/payments");
    expect(rewardsAdminPaths.catalog).toBe("/people-ops/rewards/catalog");
  });

  it("gives each Approvals tab its own address, My Approvals being the Approvals screen itself", () => {
    expect(rewardsAdminPaths.approvalsTab("mine")).toBe("/people-ops/rewards/approvals");
    expect(rewardsAdminPaths.approvalsTab("waiting")).toBe("/people-ops/rewards/approvals/waiting");
    expect(rewardsAdminPaths.approvalsTab("decided")).toBe("/people-ops/rewards/approvals/decided");
  });

  it("opens a claim over My Approvals by default, which is the address in the backend's email", () => {
    expect(rewardsAdminPaths.approval("RW-0012")).toBe("/people-ops/rewards/approvals/RW-0012");
  });

  it("opens a claim over the tab it was opened from", () => {
    expect(rewardsAdminPaths.approval("RW-0012", "waiting")).toBe("/people-ops/rewards/approvals/waiting/RW-0012");
    expect(rewardsAdminPaths.approval("RW-0012", "decided")).toBe("/people-ops/rewards/approvals/decided/RW-0012");
  });

  it("encodes the claim number", () => {
    expect(rewardsAdminPaths.approval("RW 0012/x")).toBe("/people-ops/rewards/approvals/RW%200012%2Fx");
  });
});

describe("rewardsAdminPaths.catalogHistory", () => {
  it("is the catalog's History address, which sits beneath the catalog", () => {
    expect(rewardsAdminPaths.catalogHistory()).toBe("/people-ops/rewards/catalog/history");
    expect(rewardsAdminPaths.catalogHistory({})).toBe("/people-ops/rewards/catalog/history");
  });

  it("narrows the history to one item by its kind and id", () => {
    expect(rewardsAdminPaths.catalogHistory({ entityType: "ACTIVITY", entityId: "fire-marshal" })).toBe(
      "/people-ops/rewards/catalog/history?entityType=ACTIVITY&entityId=fire-marshal",
    );
  });

  it("takes a kind and an id together, or neither: the page reads a filter of one as none", () => {
    const filter = (value: AuditFilter) => value;
    // The compiler is the test: each @ts-expect-error fails `tsc -b` if the line below it starts to compile.
    // @ts-expect-error a kind alone is no filter
    filter({ entityType: "CATEGORY" });
    // @ts-expect-error an id alone is no filter
    filter({ entityId: "safety" });
    // @ts-expect-error the History's link takes the same: a kind alone
    rewardsAdminPaths.catalogHistory({ entityType: "CATEGORY" });
    // @ts-expect-error the History's link takes the same: an id alone
    rewardsAdminPaths.catalogHistory({ entityId: "safety" });

    // What does compile: both, or neither.
    expect(rewardsAdminPaths.catalogHistory(filter({ entityType: "CATEGORY", entityId: "safety" }))).toBe(
      "/people-ops/rewards/catalog/history?entityType=CATEGORY&entityId=safety",
    );
    expect(rewardsAdminPaths.catalogHistory(filter({}))).toBe("/people-ops/rewards/catalog/history");
  });
});

describe("APPROVALS_TABS", () => {
  it("makes My Approvals for whoever the Approvals screen is for, so the two cannot disagree", () => {
    const mine = APPROVALS_TABS.find((t) => t.tab === "mine");
    expect(mine?.need).toBe(REWARDS_ADMIN_SCREENS.approvals.need);
  });

  it("lists the tabs in order, each with who it is for", () => {
    expect(APPROVALS_TABS.map((t) => [t.tab, t.label, t.need])).toEqual([
      ["mine", "My Approvals", "APPROVER"],
      ["waiting", "All Waiting", "PEOPLE_OPS"],
      ["decided", "Decided by Me", "APPROVER"],
    ]);
  });
});

describe("REWARDS_ADMIN_SCREENS", () => {
  it("lists Approvals, for anyone who may approve", () => {
    expect(REWARDS_ADMIN_SCREENS.approvals).toEqual({
      id: "rewards-admin-approvals",
      label: "Approvals",
      path: "/people-ops/rewards/approvals",
      need: "APPROVER",
    });
  });

  it("lists Payments after Approvals, for People Operations, at the address the digest email links to", () => {
    expect(REWARDS_ADMIN_SCREENS.payments).toEqual({
      id: "rewards-admin-payments",
      label: "Payments",
      path: "/people-ops/rewards/payments",
      need: "PEOPLE_OPS",
    });
  });

  it("lists Catalog after Payments, for whoever may read its History: catalog managers and People Operations", () => {
    expect(REWARDS_ADMIN_SCREENS.catalog).toEqual({
      id: "rewards-admin-catalog",
      label: "Catalog",
      path: "/people-ops/rewards/catalog",
      need: "CATALOG_HISTORY_READER",
    });
    expect(Object.keys(REWARDS_ADMIN_SCREENS)).toEqual(["approvals", "payments", "catalog"]);
  });
});

describe("CATALOG_TABS", () => {
  it("lists the tabs in order, each with its address and who it is for", () => {
    expect(CATALOG_TABS.map((t) => [t.tab, t.label, t.path, t.need])).toEqual([
      ["activities", "Activities", "/people-ops/rewards/catalog", "CATALOG_MANAGER"],
      ["history", "History", "/people-ops/rewards/catalog/history", "CATALOG_HISTORY_READER"],
    ]);
  });

  it("keeps the editor for catalog managers, and makes History for whoever the Catalog screen is for", () => {
    const tab = (name: string) => CATALOG_TABS.find((t) => t.tab === name);
    expect(tab("activities")?.need).toBe("CATALOG_MANAGER");
    expect(tab("history")?.need).toBe(REWARDS_ADMIN_SCREENS.catalog.need);
  });
});

describe("REWARDS_ADMIN_ITEM_IDS", () => {
  it("holds the group and every row", () => {
    expect(REWARDS_ADMIN_GROUP_ID).toBe("rewards-admin");
    expect(REWARDS_ADMIN_ITEM_IDS.has(REWARDS_ADMIN_GROUP_ID)).toBe(true);
    for (const screen of Object.values(REWARDS_ADMIN_SCREENS)) {
      expect(REWARDS_ADMIN_ITEM_IDS.has(screen.id)).toBe(true);
    }
    expect(REWARDS_ADMIN_ITEM_IDS.size).toBe(1 + Object.keys(REWARDS_ADMIN_SCREENS).length);
  });
});
