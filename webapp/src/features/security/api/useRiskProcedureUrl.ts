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

import { useQuery } from "@tanstack/react-query";
import { HttpError } from "@api/http";
import { securityBackendUrl } from "@config/apiConfig";
import { useAuthApiClient } from "@features/security/grc/shim/useAuthApiClient";

interface RiskProcedureUrlResponse {
  url: string;
}

// The GRC Platform Risk Procedure document link, served by GRC_RISK_PROCEDURE_URL on the GRC
// backend (GET /api/v1/meta/risk-procedure-url) rather than frontend config.
//
// `enabled` gates the fetch. The data is `{ url }`, where `url` is "" when the
// backend has none configured.
export function useRiskProcedureUrl(enabled: boolean) {
  const authFetch = useAuthApiClient();

  return useQuery({
    queryKey: ["security", "risk-procedure-url"],
    queryFn: async (): Promise<RiskProcedureUrlResponse> => {
      const url = `${securityBackendUrl}/api/v1/meta/risk-procedure-url`;
      const res = await authFetch(url);
      if (!res.ok) throw new HttpError(url, res.status, await res.text().catch(() => ""));
      return res.json() as Promise<RiskProcedureUrlResponse>;
    },
    enabled,
    staleTime: 10 * 60 * 1000,
  });
}
