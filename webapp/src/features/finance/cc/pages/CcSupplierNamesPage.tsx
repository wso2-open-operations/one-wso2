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

import ErrorNotice from "@components/error-notice/ErrorNotice";
import { isCcBackendConfigured } from "@config/apiConfig";
import { FINANCE_EYEBROW } from "@constants/financeApps";
import FinanceShell from "@features/finance/components/FinanceShell";
import { Alert, Skeleton } from "@wso2/oxygen-ui";
import CcAdminTabs from "../CcAdminTabs";
import { CcSupplierMappings } from "../CcSupplierMappings";
import { ccHasAccess } from "../ccTypes";
import { useCcUserInfo } from "../useCc";

/** Finance → Credit Card Expenses → Admin → Supplier Names: finance's supplier name mappings. */
export default function CcSupplierNamesPage() {
  const userInfo = useCcUserInfo();
  const isFinance = ccHasAccess(userInfo.data, "finance");

  return (
    <FinanceShell
      eyebrow={FINANCE_EYEBROW.cc}
      title="Supplier Names"
      subtitle="Map the supplier text on card statements to standard supplier names."
      configured={isCcBackendConfigured()}
      configKey="ONE_WSO2_CC_EXPENSES_BACKEND_URL"
      fill
    >
      {isFinance && <CcAdminTabs />}

      {userInfo.isLoading ? (
        <Skeleton variant="rectangular" height={160} sx={{ borderRadius: 1.5 }} />
      ) : userInfo.isError ? (
        <ErrorNotice
          error={userInfo.error}
          onRetry={() => void userInfo.refetch()}
          retrying={userInfo.isFetching}
        >
          Couldn&apos;t check your access to this page.
        </ErrorNotice>
      ) : !isFinance ? (
        <Alert severity="info">Supplier names are limited to finance approvers.</Alert>
      ) : (
        <CcSupplierMappings />
      )}
    </FinanceShell>
  );
}
