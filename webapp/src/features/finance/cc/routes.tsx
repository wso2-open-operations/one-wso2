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

import { Navigate, Route } from "react-router";
import { ccPaths } from "./ccPaths";
import CcAdminPage from "./pages/CcAdminPage";
import CcApprovePage from "./pages/CcApprovePage";
import CcAutofillRulesPage from "./pages/CcAutofillRulesPage";
import CcDashboardPage from "./pages/CcDashboardPage";
import CcHistoryPage from "./pages/CcHistoryPage";
import CcNewTransactionsPage from "./pages/CcNewTransactionsPage";
import CcPendingPage from "./pages/CcPendingPage";
import CcSupplierNamesPage from "./pages/CcSupplierNamesPage";

/** Every Credit Card Expenses route, as one fragment for App.tsx. Each page checks its own access. */
export const ccRoutes = (
  <>
    {/* Also reached from Finance → Overview, which shows the same screen. */}
    <Route path="finance/cc/dashboard" element={<CcDashboardPage />} />
    <Route path="finance/cc/new" element={<CcNewTransactionsPage />} />
    <Route path="finance/cc/pending" element={<CcPendingPage />} />
    <Route path="finance/cc/approve" element={<CcApprovePage />} />
    <Route path="finance/cc/history" element={<CcHistoryPage />} />
    <Route path="finance/cc/autofill-rules" element={<CcAutofillRulesPage />} />
    <Route path="finance/cc/admin/statement-upload" element={<CcAdminPage />} />
    <Route path="finance/cc/admin/supplier-names" element={<CcSupplierNamesPage />} />
    <Route path="finance/cc/admin" element={<Navigate to={ccPaths.adminStatementUpload} replace />} />
    {/* Old Settings bookmarks */}
    <Route path="finance/cc/settings" element={<Navigate to={ccPaths.adminStatementUpload} replace />} />
  </>
);
