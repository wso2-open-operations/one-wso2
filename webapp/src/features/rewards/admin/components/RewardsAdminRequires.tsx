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

import type { JSX, ReactNode } from "react";
import { Navigate } from "react-router";
import { useRewardsUserInfo } from "@features/rewards/api/useRewardsUserInfo";
import { rewardsAdminAccess } from "../api/rewardsAdminAccess";
import { rewardsAdminAllows } from "../api/useRewardsAdminGate";
import { rewardsAdminPaths, type RewardsAdminNeed } from "../rewardsAdminItems";

interface RewardsAdminRequiresProps {
  /** Who this route is for. */
  readonly need: RewardsAdminNeed;
  /**
   * Where someone who can't use it is sent: the admin landing unless given. The Catalog's Activities tab sends
   * People Ops on to its History, whose own check turns away anyone else.
   */
  readonly otherwise?: string;
  readonly children: ReactNode;
}

/**
 * One admin route's role check. Someone who reaches a screen they can't use is
 * sent to the admin landing, which picks a screen they can, or where
 * `otherwise` says; nothing is only hidden. It renders inside
 * RewardsAdminShell, so the answer is already in and the person has at least
 * one screen to land on.
 */
export default function RewardsAdminRequires({
  need,
  otherwise = rewardsAdminPaths.root,
  children,
}: RewardsAdminRequiresProps): JSX.Element {
  const me = useRewardsUserInfo();
  if (!rewardsAdminAllows(need, rewardsAdminAccess(me.data))) {
    return <Navigate to={otherwise} replace />;
  }
  return <>{children}</>;
}
