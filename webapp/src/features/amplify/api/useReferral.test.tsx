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
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const put = vi.hoisted(() => vi.fn());
const get = vi.hoisted(() => vi.fn());
vi.mock("@api/http", () => ({ authedPut: put, authedGet: get }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("./useAmplifyData", () => ({
  amplifyKey: (...parts: unknown[]) => ["amplify", ...parts],
  useAmplifyQueryBasis: () => ({ userSub: "sub-1", ready: true, getAccessToken: async () => "token" }),
}));
vi.mock("@hooks/useAsgardeoSub", () => ({ foldIdentityError: <T,>(q: T) => q }));
const flag = vi.hoisted(() => ({ phase3: false }));
vi.mock("../util/phase3", () => ({ isAmplifyReferralEnabled: () => flag.phase3 }));

import { useReferralAnswer, useSaveReferral } from "./useReferral";

describe("useReferralAnswer", () => {
  it("doesn't ask the API without the amplifyReferral (or amplifyPhase3) flag, so production never shows the question", async () => {
    const qc = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    get.mockResolvedValue({ answered: false });
    renderHook(() => useReferralAnswer(), { wrapper });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(get).not.toHaveBeenCalled();
  });
});

describe("useSaveReferral", () => {
  it("hands a failed save to the caller without waiting for the answer to reload", async () => {
    const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    // An answer already loaded whose reload never finishes.
    qc.setQueryData(["amplify", "referral", "sub-1"], { answered: false });
    qc.getQueryCache().build(qc, { queryKey: ["amplify", "referral", "sub-1"], queryFn: () => new Promise(() => {}) });
    put.mockRejectedValue(new Error("down"));
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useSaveReferral(), { wrapper });
    const onError = vi.fn();
    await act(async () => {
      result.current.mutate({ channel: "SKIPPED" }, { onError });
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(onError).toHaveBeenCalled();
  });
});
