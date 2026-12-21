/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import RoutedTabs, { type RoutedTabDef } from "@components/routed-tabs/RoutedTabs";
import { ccPaths } from "./ccPaths";
import { isMappingUnconfigured } from "./ccSupplierMappingForm";
import { CC_SUPPLIER_BADGE } from "./ccUiText";
import { useCcSupplierMappings } from "./useCc";

/**
 * The CC Admin tab bar. The current route decides which tab is selected. Supplier Names shows how many mappings
 * need a supplier name. Render it only for finance users: it fetches the supplier mappings.
 */
export default function CcAdminTabs() {
  const mappings = useCcSupplierMappings();
  const unconfiguredCount = mappings.data?.filter(isMappingUnconfigured).length ?? 0;
  const tabs: RoutedTabDef[] = [
    { segment: "statement-upload", label: "Statement Upload" },
    {
      segment: "supplier-names",
      label: "Supplier Names",
      badge: unconfiguredCount > 0 ? CC_SUPPLIER_BADGE.tab(unconfiguredCount) : undefined,
      badgeLoading: mappings.isLoading,
    },
  ];
  return <RoutedTabs basePath={ccPaths.admin} tabs={tabs} ariaLabel="Credit card admin" />;
}
