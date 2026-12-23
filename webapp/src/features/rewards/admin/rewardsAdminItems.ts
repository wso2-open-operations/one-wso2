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

import type { RewardsCatalogKind } from "@features/rewards/api/rewardsTypes";
import { withQuery } from "@features/rewards/rewardsPaths";

/** Where Rewards' admin screens live, under People Ops. */
export const REWARDS_ADMIN_PATH = "/people-ops/rewards";

/** The three lists of the Approvals screen. They are routes, so each has an address. */
export type ApprovalsTab = "mine" | "waiting" | "decided";

/** My Approvals is the Approvals screen itself; the other tabs sit beneath it. */
function approvalsTabPath(tab: ApprovalsTab): string {
  const approvals = `${REWARDS_ADMIN_PATH}/approvals`;
  return tab === "mine" ? approvals : `${approvals}/${tab}`;
}

/**
 * What the catalog's History is narrowed to: one item, named by its kind and its id together (an id is unique only
 * within a kind), or nothing, which means every change. Either alone is no filter: the page reads an address that
 * holds one as none, so the type does not let a link be made with one.
 */
export type AuditFilter =
  | { readonly entityType: RewardsCatalogKind; readonly entityId: string }
  | { readonly entityType?: undefined; readonly entityId?: undefined };

/** Every admin path. The landing at the root sends each person to the first screen they may use. */
export const rewardsAdminPaths = {
  root: REWARDS_ADMIN_PATH,
  approvals: approvalsTabPath("mine"),
  approvalsTab: approvalsTabPath,
  /**
   * One claim, opened over a tab's list. With no tab it is the backend's email link, which opens the
   * claim over My Approvals.
   */
  approval: (claimNo: string, tab: ApprovalsTab = "mine"): string =>
    `${approvalsTabPath(tab)}/${encodeURIComponent(claimNo)}`,
  /** People Operations' payments: the coins owed to approved claims. It is the address the digest email links to. */
  payments: `${REWARDS_ADMIN_PATH}/payments`,
  /** The Catalog screen's Activities tab: the tree of categories, sub-categories and activities. */
  catalog: `${REWARDS_ADMIN_PATH}/catalog`,
  /** The catalog's History, narrowed to one item (`?entityType=ACTIVITY&entityId=fire-marshal`) when given them. */
  catalogHistory: (filter: AuditFilter = {}): string =>
    withQuery(`${REWARDS_ADMIN_PATH}/catalog/history`, { entityType: filter.entityType, entityId: filter.entityId }),
} as const;

/** The People Ops rail group that holds the admin screens. */
export const REWARDS_ADMIN_GROUP_ID = "rewards-admin";

/**
 * Who an admin screen is for. CATALOG_HISTORY_READER is a Catalog Manager or People Ops: either may read the
 * catalog's History, and only the first may read or edit the tree.
 */
export type RewardsAdminNeed = "APPROVER" | "PEOPLE_OPS" | "CATALOG_MANAGER" | "CATALOG_HISTORY_READER";

export interface RewardsAdminScreen {
  /** The screen's rail row id. */
  readonly id: string;
  /** The rail row's label. */
  readonly label: string;
  /** Where the rail row and the landing send people. */
  readonly path: string;
  readonly need: RewardsAdminNeed;
}

/**
 * Every admin screen, in rail order: the one place that says who each screen
 * is for. The rail rows, the rail gate and the landing read it, and a screen's
 * routes name the same need. Each release adds the rows of the screens it ships.
 */
export const REWARDS_ADMIN_SCREENS = {
  approvals: {
    id: "rewards-admin-approvals",
    label: "Approvals",
    path: rewardsAdminPaths.approvals,
    need: "APPROVER",
  },
  payments: {
    id: "rewards-admin-payments",
    label: "Payments",
    path: rewardsAdminPaths.payments,
    need: "PEOPLE_OPS",
  },
  // People Ops open it too, to read its History: the Activities tab, where the catalog is edited, sends them there.
  catalog: {
    id: "rewards-admin-catalog",
    label: "Catalog",
    path: rewardsAdminPaths.catalog,
    need: "CATALOG_HISTORY_READER",
  },
} as const satisfies Record<string, RewardsAdminScreen>;

export type RewardsAdminScreenKey = keyof typeof REWARDS_ADMIN_SCREENS;

export interface ApprovalsTabEntry {
  readonly tab: ApprovalsTab;
  /** The tab's label. */
  readonly label: string;
  readonly need: RewardsAdminNeed;
}

/**
 * The Approvals tabs, in tab order, each with who it is for. All Waiting is the whole queue, so it is for
 * People Operations; the other two are each approver's own.
 */
export const APPROVALS_TABS: readonly ApprovalsTabEntry[] = [
  { tab: "mine", label: "My Approvals", need: REWARDS_ADMIN_SCREENS.approvals.need },
  { tab: "waiting", label: "All Waiting", need: "PEOPLE_OPS" },
  { tab: "decided", label: "Decided by Me", need: "APPROVER" },
];

/** The Catalog screen's two tabs. They are routes, so each has an address. */
export type CatalogTab = "activities" | "history";

export interface CatalogTabEntry {
  readonly tab: CatalogTab;
  /** The tab's label. */
  readonly label: string;
  /** The tab's address. */
  readonly path: string;
  readonly need: RewardsAdminNeed;
}

/**
 * The Catalog tabs, in tab order, each with who it is for. Activities is the tree, where the catalog is edited, so it
 * is for Catalog Managers. History is for whoever the Catalog screen is for: the managers, and People Ops, who read
 * it to review their changes and edit nothing.
 */
export const CATALOG_TABS: readonly CatalogTabEntry[] = [
  { tab: "activities", label: "Activities", path: rewardsAdminPaths.catalog, need: "CATALOG_MANAGER" },
  {
    tab: "history",
    label: "History",
    path: rewardsAdminPaths.catalogHistory(),
    need: REWARDS_ADMIN_SCREENS.catalog.need,
  },
];

/** Every id the Rewards admin gate answers for in the rail, the group included. */
export const REWARDS_ADMIN_ITEM_IDS: ReadonlySet<string> = new Set([
  REWARDS_ADMIN_GROUP_ID,
  ...Object.values(REWARDS_ADMIN_SCREENS).map((s) => s.id),
]);
