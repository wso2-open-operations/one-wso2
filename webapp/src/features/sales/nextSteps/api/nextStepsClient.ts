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

import { HttpError, authedGet, authedPost } from "@api/http";
import { echoServiceUrls } from "@config/apiConfig";
import { echoRead } from "../../util/salesError";
import type { DealNextSteps, DealNextStepsSummary, NextStepsApproveRequest, NextStepsApproveResult } from "../types";

/** The contract's cap on one POST /next-steps/search. */
export const NEXT_STEPS_SEARCH_LIMIT = 200;

/** echo-backend's Next Steps routes. */
export interface NextStepsClient {
  deal(opportunityId: string): Promise<DealNextSteps>;
  approve(opportunityId: string, request: NextStepsApproveRequest): Promise<NextStepsApproveResult>;
  rejectSuggestion(opportunityId: string, suggestionId: number): Promise<DealNextSteps>;
  /** At most NEXT_STEPS_SEARCH_LIMIT ids. */
  search(opportunityIds: string[]): Promise<DealNextStepsSummary[]>;
}

/** Every route here answers a body; an empty one is a broken response. */
function required<T>(url: string, value: T | null): T {
  if (value === null) throw new HttpError(url, 502, "");
  return value;
}

export function httpNextStepsClient(getAccessToken: () => Promise<string>): NextStepsClient {
  return {
    deal: async (opportunityId) =>
      authedGet<DealNextSteps>(echoServiceUrls.nextSteps(opportunityId), await getAccessToken(), undefined, echoRead),
    approve: async (opportunityId, request) => {
      const url = echoServiceUrls.nextStepsApprove(opportunityId);
      return required(url, await authedPost<NextStepsApproveResult>(url, await getAccessToken(), request));
    },
    rejectSuggestion: async (opportunityId, suggestionId) => {
      const url = echoServiceUrls.nextStepSuggestionReject(opportunityId, suggestionId);
      return required(url, await authedPost<DealNextSteps>(url, await getAccessToken(), {}));
    },
    search: async (opportunityIds) => {
      const url = echoServiceUrls.nextStepsSearch;
      return required(
        url,
        await authedPost<DealNextStepsSummary[]>(url, await getAccessToken(), { opportunityIds }, undefined, echoRead),
      );
    },
  };
}
