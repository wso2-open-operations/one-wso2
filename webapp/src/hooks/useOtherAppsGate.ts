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

import { useMemo } from "react";
import type { VisibilityAnswer } from "@components/side-rail/visibilityFold";
import { otherAppGroups } from "@config/apiConfig";
import { otherAppItemAllowed, restrictedOtherAppItemIds } from "@constants/otherApps";
import { useAsgardeoGroups, type AsgardeoGroups } from "@hooks/useAsgardeoGroups";

/** Which linked apps the signed-in person may see, from `ONE_WSO2_OTHER_APP_GROUPS`. */
export interface OtherAppsGate {
  /**
   * May the linked app with this rail or Ask Novera id (`other-app-<app id>`)
   * be shown? True for any other id, and for an app with no groups set. An app
   * with groups stays hidden while the token is read and when it can't be.
   */
  canSee: (itemId: string) => boolean;
  /** True while the groups an app is restricted to are still being read. */
  isResolving: boolean;
}

/**
 * The gate for the given groups and the person's token groups. Kept apart from
 * the hook so it can be tested without a signed-in session.
 *
 * Fails closed: a restricted app is shown only once the groups have been read
 * and one of them matches. A failed read is not an error here; the restricted
 * apps just stay hidden.
 *
 * @param identity - The person's groups, as `useAsgardeoGroups` returns them.
 * @param groups - App id → the groups that may see it; defaults to `ONE_WSO2_OTHER_APP_GROUPS`.
 * @returns The gate.
 */
export function otherAppsGate(
  identity: Pick<AsgardeoGroups, "ready" | "error"> & { groups: readonly string[] },
  groups: Readonly<Record<string, readonly string[]>> = otherAppGroups,
): OtherAppsGate {
  const restricted = restrictedOtherAppItemIds(groups);
  const known = identity.ready && !identity.error;
  return {
    canSee: (itemId) => !restricted.has(itemId) || (known && otherAppItemAllowed(itemId, identity.groups, groups)),
    isResolving: restricted.size > 0 && !identity.ready,
  };
}

/** Stands in for the groups while they are unknown, so the memo below keeps its answer. */
const NO_GROUPS: readonly string[] = [];

/**
 * Which linked apps the signed-in person may see, from the id_token's `groups`.
 * The same gate is returned until the groups change, so a caller may memoise
 * on `canSee`.
 *
 * @returns The gate.
 */
export function useOtherAppsGate(): OtherAppsGate {
  const { ready, error, groups } = useAsgardeoGroups();
  // `useAsgardeoGroups` hands back a fresh empty array on every render until
  // the groups are known; only the known list is worth recomputing for.
  const known = ready && !error ? groups : NO_GROUPS;
  return useMemo(() => otherAppsGate({ ready, error, groups: known }), [ready, error, known]);
}

/**
 * The gate as the rail's visibility fold takes it. No `error`: a failed read
 * leaves the restricted links hidden (see `otherAppsGate`).
 *
 * @param gate - The person's gate.
 * @returns The fold's answer.
 */
export function otherAppsVisibility(gate: OtherAppsGate): VisibilityAnswer {
  return { canSee: gate.canSee, resolving: gate.isResolving, retry: () => undefined };
}
