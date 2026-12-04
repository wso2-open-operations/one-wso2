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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

vi.mock("@api/http", () => ({ authedGet: vi.fn(), fetchWithReauth: vi.fn(), HttpError: class extends Error {} }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "sub-1" }, retry: vi.fn() }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@config/apiConfig", () => ({
  amplifyServiceUrls: { leaderboardMonth: (m: string) => `/admin/leaderboard/months/${encodeURIComponent(m)}` },
  isAmplifyBackendConfigured: () => true,
}));

import { authedGet } from "@api/http";
import { usePastLeaderboard } from "./usePastLeaderboard";

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("usePastLeaderboard", () => {
  beforeEach(() => {
    vi.mocked(authedGet).mockReset();
  });

  it("asks nothing until a month is picked", async () => {
    const { result } = renderHook(() => usePastLeaderboard(undefined), { wrapper });
    await act(async () => undefined);
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });

  it("asks for the month's board", async () => {
    vi.mocked(authedGet).mockResolvedValueOnce({ month: "2026-11", people: 0, entries: [] });
    const { result } = renderHook(() => usePastLeaderboard("2026-11"), { wrapper });
    await waitFor(() => expect(authedGet).toHaveBeenCalledWith("/admin/leaderboard/months/2026-11", "token"));
    await waitFor(() => expect(result.current.data?.month).toBe("2026-11"));
  });
});
