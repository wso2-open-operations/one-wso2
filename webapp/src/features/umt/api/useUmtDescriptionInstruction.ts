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
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authedGet, authedPut } from "@api/http";
import { umtServiceUrls } from "@config/apiConfig";
import { useAccessToken } from "@hooks/useAccessToken";
import type {
  UmtBehaviorChangeRequest,
  UmtProductDescriptionRequest,
  UmtProductDetailsRequest,
  UmtUpdateSummary,
} from "./umtUpdates";

// Saves the Description and Instruction step. `behaviorChange` is null for
// the hotfix branch (which never touches those fields); otherwise both
// PUTs are sequenced inside this one mutation so a failure in either
// surfaces to the caller. Invalidation runs in onSettled (not onSuccess) so
// a second-PUT failure still refreshes the cache to reflect the first PUT's
// persisted write instead of leaving stale data on screen.
//
// The products/details PUT overwrites every field it is sent, including the
// Test PR, ignore reason and Helm Chart Tag, which this step doesn't show. So
// the save reads the update first and sends those back as they are stored
// now: values saved elsewhere since this page loaded are kept, not replaced
// with the ones this page loaded.
export function useUmtSaveDescriptionInstruction(id: string) {
  const getAccessToken = useAccessToken();
  const queryClient = useQueryClient();

  return useMutation<
    void,
    Error,
    { products: UmtProductDescriptionRequest[]; behaviorChange: UmtBehaviorChangeRequest | null }
  >({
    mutationFn: async ({ products, behaviorChange }) => {
      const accessToken = await getAccessToken();
      const stored = await authedGet<UmtUpdateSummary>(umtServiceUrls.update(id), accessToken);
      const details: UmtProductDetailsRequest[] = products.map((product) => {
        const current = stored.products?.find((p) => String(p.productId) === String(product.productId));
        return {
          ...product,
          testPr: current?.testPr ?? "",
          ignoreTestReason: current?.ignoreTestReason ?? "",
          helmChartTag: current?.helmChartTag ?? "",
        };
      });
      await authedPut(umtServiceUrls.updateProductsDetails(id), accessToken, details);
      if (behaviorChange) {
        await authedPut(umtServiceUrls.update(id), accessToken, behaviorChange);
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ["umt-update"] });
    },
  });
}
