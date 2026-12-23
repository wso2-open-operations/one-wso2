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

import type { JSX } from "react";
import { Link as RouterLink } from "react-router";
import { Tab, Tabs } from "@wso2/oxygen-ui";
import type { RewardsAdminAccess } from "../api/rewardsAdminAccess";
import { rewardsAdminAllows } from "../api/useRewardsAdminGate";
import { CATALOG_TABS, type CatalogTab } from "../rewardsAdminItems";

interface CatalogTabsProps {
  readonly current: CatalogTab;
  /** Who is looking: each tab shows only to the people it is for. */
  readonly access: RewardsAdminAccess;
}

/**
 * The Catalog screen's tabs, "Activities" and "History", as the person may use them: People Ops, who only read the
 * History, see that tab alone. They are routes, so each has an address of its own.
 */
export default function CatalogTabs({ current, access }: CatalogTabsProps): JSX.Element {
  return (
    <Tabs value={current} aria-label="Catalog">
      {CATALOG_TABS.filter((t) => rewardsAdminAllows(t.need, access)).map(({ tab, label, path }) => (
        <Tab key={tab} value={tab} label={label} component={RouterLink} to={path} />
      ))}
    </Tabs>
  );
}
