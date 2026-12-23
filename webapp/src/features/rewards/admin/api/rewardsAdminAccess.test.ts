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
import type { RewardsMe } from "@features/rewards/api/rewardsTypes";
import { me } from "@features/rewards/testing/fixtures";
import { rewardsAdminAccess } from "./rewardsAdminAccess";

const none = {
  isPeopleOps: false,
  isCatalogManager: false,
  isHouseOrganizer: false,
  isNamedApprover: false,
  canApprove: false,
  canReadCatalogHistory: false,
};

describe("rewardsAdminAccess", () => {
  it("reads People Ops, who may approve and read the catalog's History", () => {
    expect(rewardsAdminAccess(me({ roles: ["people_ops"] }))).toEqual({
      ...none,
      isPeopleOps: true,
      canApprove: true,
      canReadCatalogHistory: true,
    });
  });

  it("reads House organizers from the role, who may approve", () => {
    expect(rewardsAdminAccess(me({ roles: ["house_organizer"], organizedHouseIds: [3] }))).toEqual({
      ...none,
      isHouseOrganizer: true,
      canApprove: true,
    });
  });

  it("does not read a House organizer from organizedHouseIds alone", () => {
    expect(rewardsAdminAccess(me({ roles: [], organizedHouseIds: [3] }))).toEqual(none);
  });

  it("lets a named approver approve with no role", () => {
    expect(rewardsAdminAccess(me({ namedApprover: true }))).toEqual({
      ...none,
      isNamedApprover: true,
      canApprove: true,
    });
  });

  it("reads a catalog manager, who may read the catalog's History but not approve", () => {
    expect(rewardsAdminAccess(me({ roles: ["catalog_manager"] }))).toEqual({
      ...none,
      isCatalogManager: true,
      canReadCatalogHistory: true,
    });
  });

  it("lets neither a House organizer nor a named approver read the catalog's History", () => {
    expect(rewardsAdminAccess(me({ roles: ["house_organizer"], organizedHouseIds: [3] })).canReadCatalogHistory).toBe(
      false,
    );
    expect(rewardsAdminAccess(me({ namedApprover: true })).canReadCatalogHistory).toBe(false);
  });

  it("reads each role the person holds together", () => {
    expect(
      rewardsAdminAccess(me({ roles: ["people_ops", "catalog_manager", "house_organizer"], namedApprover: true })),
    ).toEqual({
      isPeopleOps: true,
      isCatalogManager: true,
      isHouseOrganizer: true,
      isNamedApprover: true,
      canApprove: true,
      canReadCatalogHistory: true,
    });
  });

  it("access from an M1 /users/me grants nothing", () => {
    // M1's backend sends none of roles, organizedHouseIds and namedApprover.
    const m1 = {
      email: "sam.shopper@example.com",
      firstName: "Sam",
      lastName: "Shopper",
      hrAvailable: true,
      employeeStatus: "Active",
      canClaim: true,
      leadName: "Nimal Perera",
      house: { id: 3, name: "Phoenix" },
    };
    expect(rewardsAdminAccess(m1 as RewardsMe)).toEqual(none);
  });

  it("grants nothing before the answer arrives", () => {
    expect(rewardsAdminAccess(undefined)).toEqual(none);
  });

  it("matches role names exactly", () => {
    const wrongCase = me({ roles: ["PEOPLE_OPS"] as unknown as RewardsMe["roles"] });
    expect(rewardsAdminAccess(wrongCase)).toEqual(none);
  });
});
