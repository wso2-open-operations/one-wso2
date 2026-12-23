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

// The rail's view of the Rewards admin screens, beside the other rail
// gates. Nothing here is access control: the backend re-checks every call.

import type { VisibilityAnswer } from "@components/side-rail/visibilityFold";
import { describeError } from "@api/errors";
import { isRewardsBackendConfigured } from "@config/apiConfig";
import { useRewardsUserInfo } from "@features/rewards/api/useRewardsUserInfo";
import { isOutsideWso2 } from "@features/rewards/util/rewardsError";
import {
  REWARDS_ADMIN_GROUP_ID,
  REWARDS_ADMIN_SCREENS,
  type RewardsAdminNeed,
  type RewardsAdminScreen,
} from "../rewardsAdminItems";
import { rewardsAdminAccess, type RewardsAdminAccess } from "./rewardsAdminAccess";

/** Whether an access answer lets a person use a screen that needs `need`. */
export function rewardsAdminAllows(need: RewardsAdminNeed, access: RewardsAdminAccess): boolean {
  switch (need) {
    case "APPROVER":
      return access.canApprove;
    case "PEOPLE_OPS":
      return access.isPeopleOps;
    case "CATALOG_MANAGER":
      return access.isCatalogManager;
    case "CATALOG_HISTORY_READER":
      return access.canReadCatalogHistory;
  }
}

/** The screens an access answer opens, in the screens table's order. */
export function rewardsAdminScreensFor(access: RewardsAdminAccess): readonly RewardsAdminScreen[] {
  return Object.values<RewardsAdminScreen>(REWARDS_ADMIN_SCREENS).filter((s) => rewardsAdminAllows(s.need, access));
}

/**
 * Which rail rows an access answer opens. The group shows when any of its rows does, so a role whose
 * screen hasn't shipped yet sees no empty group.
 */
export function rewardsAdminCanSee(itemId: string, access: RewardsAdminAccess): boolean {
  if (itemId === REWARDS_ADMIN_GROUP_ID) return rewardsAdminScreensFor(access).length > 0;
  const screen = Object.values<RewardsAdminScreen>(REWARDS_ADMIN_SCREENS).find((s) => s.id === itemId);
  // Fail closed: an admin id the screens table doesn't list is hidden from everyone.
  return screen ? rewardsAdminAllows(screen.need, access) : false;
}

/** The rail's answer for the Rewards admin rows. */
export interface RewardsAdminRailGate {
  /**
   * Whether a row shows. False for every row while the check is off (another
   * perspective is open, or Rewards is switched off), still running, or
   * failed. True for every row when no backend URL is configured.
   */
  canSee: (itemId: string) => boolean;
  /** Rewards' /users/me is in flight. Never true while the check is off or unconfigured. */
  isResolving: boolean;
  /** The first access check failed, with no answer to stand on; reported as "couldn't check", never as "no access". */
  isError: boolean;
  /** Why the check failed, for the rail to show. Set only when `isError` is. */
  errorMessage: string | undefined;
  /** Asks Rewards' /users/me again. */
  retry: () => void;
}

/**
 * Hidden while Rewards' /users/me is in flight, so rows never flash in for
 * someone without a role, and when the check failed (failing closed, reported
 * through isError). A 403 `not_wso2` is no failure: it answers that the person
 * has no Rewards rows, so the rows stay hidden and nothing is reported. Neither
 * is a refresh that fails while an answer is held: that answer keeps its rows.
 * With no
 * backend URL every row stays: there is nothing to ask, and each page explains
 * what is missing.
 *
 * @param enabled - Whether People Ops is the open perspective and Rewards is switched on
 */
export function useRewardsAdminRailGate(enabled: boolean): RewardsAdminRailGate {
  const me = useRewardsUserInfo(enabled);
  const configured = isRewardsBackendConfigured();
  const active = enabled && configured;
  const isResolving = active && (me.isPending || me.isLoading);
  // Rewards' refusal of someone outside WSO2 is an answer, as RewardsShell takes it: no Rewards rows, and nothing
  // to retry, so it is not a failed check.
  const outside = active && me.isError && isOutsideWso2(me.error);
  // Nor is a later check that fails while an answer is held: the answer stands, and the error is for a first check.
  const failed = active && me.isError && !outside && !me.data;
  const access = rewardsAdminAccess(me.data);
  return {
    canSee: (itemId) => {
      if (!configured) return true;
      if (!active || isResolving || failed || outside) return false;
      return rewardsAdminCanSee(itemId, access);
    },
    isResolving,
    isError: failed,
    errorMessage: failed ? describeError(me.error) : undefined,
    retry: () => void me.refetch(),
  };
}

/**
 * The gate as the rail's visibility answer. A failed check carries its message
 * and a retry that asks /users/me again. Otherwise there is no error, and retry
 * does nothing: there is nothing to recover from.
 */
export function rewardsAdminVisibility(gate: RewardsAdminRailGate): VisibilityAnswer {
  const canSee = (id: string) => gate.canSee(id);
  return gate.isError
    ? { canSee, resolving: gate.isResolving, error: gate.errorMessage, retry: gate.retry }
    : { canSee, resolving: gate.isResolving, retry: () => undefined };
}
