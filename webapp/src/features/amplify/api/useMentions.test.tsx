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

// The tagging reads and the consent write (ADR-052): what they ask, what they cache, and identity failures.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

const h = vi.hoisted(() => ({
  identity: { status: "ready", sub: "sub-1" } as { status: string; sub?: string; message?: string },
  retryIdentity: vi.fn(),
}));
vi.mock("@api/http", () => ({ authedGet: vi.fn(), authedPut: vi.fn() }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", async (orig) => ({
  foldIdentityError: (await orig<typeof import("@hooks/useAsgardeoSub")>()).foldIdentityError,
  useAsgardeoSub: () => ({ state: h.identity, retry: h.retryIdentity }),
}));
vi.mock("@config/apiConfig", () => ({
  amplifyServiceUrls: { mentionConsent: "/me/mention-consent", mentions: "/mentions" },
  isAmplifyBackendConfigured: () => true,
}));

import { authedGet, authedPut } from "@api/http";
import { useMentionConsent, useMentionSuggestions, useSetMentionConsent } from "./useMentions";
import { amplifyKey } from "./useAmplifyData";

let qc: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  vi.mocked(authedGet).mockReset();
  vi.mocked(authedPut).mockReset();
  h.identity = { status: "ready", sub: "sub-1" };
  h.retryIdentity.mockReset();
});

describe("useMentionConsent", () => {
  it("reads the caller's decision", async () => {
    vi.mocked(authedGet).mockResolvedValueOnce({ allowed: true, decidedAt: null, version: 2 });
    const { result } = renderHook(() => useMentionConsent(), { wrapper });
    await waitFor(() => expect(result.current.data?.version).toBe(2));
    expect(authedGet).toHaveBeenCalledWith("/me/mention-consent", "token");
  });

  it("reads an identity failure as an error that retries identity, not as loading forever", async () => {
    h.identity = { status: "error", message: "no sub" };
    const { result } = renderHook(() => useMentionConsent(), { wrapper });
    expect(result.current.isError).toBe(true);
    expect(result.current.isPending).toBe(false);
    await act(async () => {
      await result.current.refetch();
    });
    expect(h.retryIdentity).toHaveBeenCalledTimes(1);
    expect(authedGet).not.toHaveBeenCalled();
  });
});

describe("useSetMentionConsent", () => {
  it("sends the version it read and caches the saved decision", async () => {
    const saved = { allowed: true, decidedAt: "2026-12-11T00:00:00Z", version: 1 };
    vi.mocked(authedPut).mockResolvedValueOnce(saved);
    const { result } = renderHook(() => useSetMentionConsent(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ allowed: true, version: 0 });
    });
    expect(authedPut).toHaveBeenCalledWith("/me/mention-consent", "token", { allowed: true, version: 0 });
    expect(qc.getQueryData(amplifyKey("mention-consent", "sub-1"))).toEqual(saved);
  });

  it("reads the decision again after a failed save (a version conflict, say)", async () => {
    vi.mocked(authedPut).mockRejectedValueOnce(new Error("409"));
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useSetMentionConsent(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ allowed: false, version: 3 }).catch(() => {});
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: amplifyKey("mention-consent", "sub-1") });
  });
});

describe("useMentionSuggestions", () => {
  it("asks /mentions with the trimmed, encoded query", async () => {
    vi.mocked(authedGet).mockResolvedValueOnce({ items: [{ ref: "org", kind: "ORGANIZATION", displayName: "Choreo Labs" }] });
    const { result } = renderHook(() => useMentionSuggestions(" Jane & co "), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(1));
    expect(authedGet).toHaveBeenCalledWith("/mentions?q=Jane%20%26%20co", "token");
  });

  it("asks nothing without a query", () => {
    renderHook(() => useMentionSuggestions(null), { wrapper });
    renderHook(() => useMentionSuggestions("   "), { wrapper });
    expect(authedGet).not.toHaveBeenCalled();
  });

  it("reads an identity failure as an error", () => {
    h.identity = { status: "error", message: "no sub" };
    const { result } = renderHook(() => useMentionSuggestions("ja"), { wrapper });
    expect(result.current.isError).toBe(true);
  });
});
