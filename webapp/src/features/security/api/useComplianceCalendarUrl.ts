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

interface ComplianceCalendarUrlResponse {
  url: string;
}

// The Compliance Calendar link, served by GRC_COMPLIANCE_CALENDAR_URL on the GRC
// backend (GET /api/v1/meta/compliance-calendar-url) rather than frontend config.
//
// Unlike the User Guide and Risk Procedure links, the backend does not withhold
// this one from people with no GRC grant: every internal employee gets it. An
// external caller is refused (403), which leaves the row hidden.
//
// `enabled` gates the fetch. The data is `{ url }`, where `url` is "" when the
// backend has none configured.
export function useComplianceCalendarUrl(enabled: boolean) {
  const authFetch = useAuthApiClient();

  return useQuery({
    queryKey: ["security", "compliance-calendar-url"],
    queryFn: async (): Promise<ComplianceCalendarUrlResponse> => {
      const url = `${securityBackendUrl}/api/v1/meta/compliance-calendar-url`;
      const res = await authFetch(url);
      if (!res.ok) throw new HttpError(url, res.status, await res.text().catch(() => ""));
      return res.json() as Promise<ComplianceCalendarUrlResponse>;
    },
    enabled,
    staleTime: 10 * 60 * 1000,
  });
}
