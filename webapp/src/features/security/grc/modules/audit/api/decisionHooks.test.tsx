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

import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { commentsQueryKey } from "./useComments";
import { useReviewEvidence } from "./useReviewEvidence";
import { useValidateEvidence } from "./useValidateEvidence";
import { usePopulationReview } from "./usePopulationReview";
import { usePopulationValidate } from "./usePopulationValidate";

vi.mock("@features/security/grc/shim/useAuthApiClient", () => ({
  useAuthApiClient: () => vi.fn().mockResolvedValue({ ok: true, json: async () => ({ status: "ok" }) }),
}));

const hooks = [
  ["useReviewEvidence", useReviewEvidence],
  ["useValidateEvidence", useValidateEvidence],
  ["usePopulationReview", usePopulationReview],
  ["usePopulationValidate", usePopulationValidate],
] as const;

describe.each(hooks)("%s", (_name, useHook) => {
  it("refreshes the comments thread after a decision", async () => {
    const client = new QueryClient();
    const spy = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useHook(), { wrapper });
    result.current.mutate({ auditId: 1, controlId: 2, decision: "REJECT", comment: "x" } as never);
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith(expect.objectContaining({ queryKey: commentsQueryKey(1, 2) })),
    );
  });
});
