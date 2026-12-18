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

import type { AmplifyGrant, GroupBoardEntry } from "../api/amplifyTypes";

/** Who may look at any team's board: the PO team and admins, the grants amplify-api checks on `?team=`. */
export const ANY_TEAM_BOARD_GRANTS: readonly AmplifyGrant[] = ["CAN_ADJUST_POINTS", "CAN_ADMIN"];

/** A team in the picker: its name, and its business unit when the directory has one. */
export function teamOptionLabel(team: Pick<GroupBoardEntry, "name" | "businessUnit">): string {
  return team.businessUnit ? `${team.name} (${team.businessUnit})` : team.name;
}
