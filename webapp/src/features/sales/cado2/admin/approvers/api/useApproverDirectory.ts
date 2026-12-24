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

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { authedGet } from "@api/http";
import { httpRetry } from "@api/errors";
import { cado2ServiceUrls } from "@config/apiConfig";
import { useCado2Basis } from "@features/sales/cado2/api/cado2Basis";

/** How a lookup went: found people, nobody holds the role there, or it failed. */
export type ApproverLookupStatus = "FOUND" | "NONE" | "UNAVAILABLE";

/** Who holds a role: everywhere (region null), or in one region. */
export interface ApproverGroup {
  readonly region: string | null;
  readonly status: ApproverLookupStatus;
  readonly approvers: readonly string[];
}

/**
 * One approval role (D209): one group for a role that's the same everywhere,
 * one per region for a regional role (D13).
 */
export interface ApproverRole {
  readonly role: string;
  readonly roleLabel: string;
  readonly regional: boolean;
  readonly groups: readonly ApproverGroup[];
}

/** Who holds each approval role, from Asgardeo (D209), each role once. */
export interface ApproverDirectory {
  /** False when the lookup isn't set up in this environment. */
  readonly configured: boolean;
  readonly regions: readonly string[];
  /** The discount chain, in order: Regional Director → … → CEO. */
  readonly chain: readonly ApproverRole[];
  /** The other approvers: Deal Desk, Legal, … */
  readonly others: readonly ApproverRole[];
}

const DOMAIN = "admin-approvers";

export function useApproverDirectory(): UseQueryResult<ApproverDirectory, Error> {
  const { getToken, ready, key } = useCado2Basis();
  return useQuery<ApproverDirectory, Error>({
    queryKey: key(DOMAIN),
    queryFn: async () => authedGet<ApproverDirectory>(cado2ServiceUrls.adminApprovers, await getToken()),
    enabled: ready,
    retry: httpRetry,
  });
}
