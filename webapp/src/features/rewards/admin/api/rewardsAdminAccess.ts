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

import type { RewardsMe } from "@features/rewards/api/rewardsTypes";

/** What a person may do in Rewards' admin screens, from Rewards' own GET /users/me. */
export interface RewardsAdminAccess {
  readonly isPeopleOps: boolean;
  readonly isCatalogManager: boolean;
  /** Read from the `house_organizer` role, not from `organizedHouseIds`. */
  readonly isHouseOrganizer: boolean;
  /** A claim names the person as its lead or organizer. They hold no group for it. */
  readonly isNamedApprover: boolean;
  /** Any of People Ops, House organizer or named approver: Approvals has something for them. */
  readonly canApprove: boolean;
  /**
   * A Catalog Manager, or People Ops, who review what the managers change: either may read the catalog's History.
   * Only a Catalog Manager may read or edit the tree.
   */
  readonly canReadCatalogHistory: boolean;
}

/**
 * The roles in an identity answer. The backend fills them from the same check that guards its routes, so the
 * screens can't drift from it. Role names match exactly. Before the answer arrives, and from a backend that
 * sends none of them, nothing is granted. Whether any admin screen opens is decided from the screens table,
 * not here.
 */
export function rewardsAdminAccess(me: RewardsMe | undefined): RewardsAdminAccess {
  const roles = me?.roles ?? [];
  const isPeopleOps = roles.includes("people_ops");
  const isCatalogManager = roles.includes("catalog_manager");
  const isHouseOrganizer = roles.includes("house_organizer");
  const isNamedApprover = me?.namedApprover === true;
  return {
    isPeopleOps,
    isCatalogManager,
    isHouseOrganizer,
    isNamedApprover,
    canApprove: isPeopleOps || isHouseOrganizer || isNamedApprover,
    canReadCatalogHistory: isPeopleOps || isCatalogManager,
  };
}
