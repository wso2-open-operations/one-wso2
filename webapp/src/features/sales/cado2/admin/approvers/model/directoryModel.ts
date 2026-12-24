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

import type { ApproverGroup, ApproverRole } from "@features/sales/cado2/admin/approvers/api/useApproverDirectory";

/** Nobody holds the role (in the region). */
const nobody = (region: string | null): ApproverGroup => ({ region, status: "NONE", approvers: [] });

/** A lookup that found no one is the same as nobody holding the role. */
const settled = (g: ApproverGroup): ApproverGroup =>
  g.status === "FOUND" && g.approvers.length === 0 ? nobody(g.region) : g;

/**
 * The groups a role's card shows (D209), never none: a regional role has one
 * per region shown (every region, or the filtered one), and a region the
 * answer leaves out counts as nobody there; any other role has its one group,
 * or nobody when the answer has none.
 */
export function shownGroups(role: ApproverRole, regions: readonly string[], region: string | null): ApproverGroup[] {
  if (role.regional) {
    const wanted = region ? [region] : regions;
    const groups = wanted.map((r) => settled(role.groups.find((g) => g.region === r) ?? nobody(r)));
    if (groups.length > 0) return groups;
  }
  const first = role.groups[0];
  return [first ? settled(first) : nobody(null)];
}

/** The regions whose groups ended so. */
export function regionsWith(groups: readonly ApproverGroup[], status: ApproverGroup["status"]): string[] {
  return groups.filter((g) => g.status === status && g.region).map((g) => g.region as string);
}

/**
 * The roles nobody holds in the regions shown, for the warning at the top:
 * "Regional Director in AFRICA", or the role alone when it's the same
 * everywhere.
 */
export function gaps(roles: readonly ApproverRole[], regions: readonly string[], region: string | null): string[] {
  return roles.flatMap((r) => {
    const none = shownGroups(r, regions, region).filter((g) => g.status === "NONE");
    if (none.length === 0) return [];
    const where = regionsWith(none, "NONE");
    return [where.length > 0 ? `${r.roleLabel} in ${where.join(", ")}` : r.roleLabel];
  });
}
