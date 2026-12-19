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

// Authorization gate for the People Ops reports. Same three-state contract
// as useMarketingOpsGate (resolving / error / decided) so PeopleOpsShell can
// render the same careful sequence — but far simpler underneath: Marketing
// Ops has to ask its own backend's /api/me, whereas every fact this gate
// needs is already in the app-wide /user-info query, so this adds no request.
//
// Two levels, both mirroring the BACKEND, which is what enforces them:
//
// - canReadAnyEmployee — people-app's canReadAnyEmployee (service.bal):
//   ADMIN, EMPLOYEE_VIEW or RESIGNATION. It opens the org-wide forms of
//   POST /employees/search and POST /reports/employees/generate, and any
//   employee's record; everyone else gets 403. The reports and employee
//   detail pages need this.
// - isAdmin — ADMIN alone, for Master Data.
// - canHandleNewJoiners — ADMIN or RECRUITMENT, for the New Joiners page.
//
// This gate exists so an unauthorized caller sees an explanation instead of a
// failed request — it is not the security boundary and must never be treated
// as one.

import { useUserInfo } from "@api/useUserInfo";
import { capabilitiesFromPrivileges } from "@constants/appMenu";
import { describeError } from "@api/errors";

export interface PeopleOpsGate {
  /** Caller holds people-app ADMIN privilege (999). */
  isAdmin: boolean;
  /** Caller holds ADMIN, EMPLOYEE_VIEW (989) or RESIGNATION (985). */
  canReadAnyEmployee: boolean;
  /** Caller holds ADMIN or RESIGNATION — the backend's PATCH /resignation. */
  canRecordResignation: boolean;
  /** Caller holds ADMIN, SERVICE_DESK or QR_EXPORT — anyone's QR code, as the backend serves it. */
  canViewAnyQr: boolean;
  /** Caller holds ADMIN or RECRUITMENT (981) — the New Joiners page. */
  canHandleNewJoiners: boolean;
  /** The decision hasn't landed yet — render a spinner, never a denial. */
  isResolving: boolean;
  /** /user-info itself failed. Distinct from "decided: not an admin". */
  isError: boolean;
  errorMessage?: string;
  retry: () => void;
}

export function usePeopleOpsGate(): PeopleOpsGate {
  const userInfo = useUserInfo();
  const caps = capabilitiesFromPrivileges(userInfo.data?.privileges);

  return {
    isAdmin: caps.has("admin"),
    canReadAnyEmployee: caps.has("admin") || caps.has("employeeView") || caps.has("resignation"),
    canRecordResignation: caps.has("admin") || caps.has("resignation"),
    canViewAnyQr: caps.has("admin") || caps.has("serviceDesk") || caps.has("qrExport"),
    canHandleNewJoiners: caps.has("admin") || caps.has("recruitment"),
    // `isPending` rather than `isLoading`, for the same reason the Marketing
    // Ops gate documents: while the Asgardeo sub is still resolving the query
    // is disabled and merely "not fetching", which `isLoading` reports as a
    // finished check holding no privileges — i.e. a denial flash on every
    // cold load, shown to the very admins who do have access.
    //
    // Which is the opposite of what the CLAIM screens want, and the difference
    // is WHY the query is off. Disabled because the person lacks a role is
    // permanent, so `isPending` would hang forever and `isLoading` is right.
    // Disabled because identity has not resolved is a moment, so the answer is
    // still coming and `isPending` is right. One rule does not cover both.
    isResolving: userInfo.isPending,
    isError: userInfo.isError,
    // describeError never surfaces a raw response body — see @api/errors.
    errorMessage: userInfo.isError ? describeError(userInfo.error) : undefined,
    retry: () => void userInfo.refetch(),
  };
}
