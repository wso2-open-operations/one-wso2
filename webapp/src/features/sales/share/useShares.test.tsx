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

import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { authedDelete, authedGet, authedPost, HttpError } from "@api/http";
import { useCallShares, useCreateShare, useTurnOffShare } from "./useShares";

vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedGet: vi.fn(),
  authedPost: vi.fn(),
  authedDelete: vi.fn(),
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "tok" }));
vi.mock("../meddpicc/api/useMeddpiccData", () => ({ useMeddpiccBasis: () => ({ userSub: "user-1", ready: true }) }));
vi.mock("@config/apiConfig", () => ({
  echoServiceUrls: {
    shares: (id: number) => `/meetings/${id}/shares`,
    share: (id: number, shareId: number) => `/meetings/${id}/shares/${shareId}`,
  },
}));

function setup() {
  // retryDelay 0 so the retry rule is exercised without waiting.
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

afterEach(() => vi.clearAllMocks());

describe("useCallShares", () => {
  it("does not retry a 403: it means no tab, not try again", async () => {
    vi.mocked(authedGet).mockRejectedValue(new HttpError("/meetings/7/shares", 403, ""));
    const { wrapper } = setup();
    const { result } = renderHook(() => useCallShares(7), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
    expect(result.current.data).toBeUndefined();
  });

  it("retries a server error", async () => {
    vi.mocked(authedGet).mockRejectedValue(new HttpError("/meetings/7/shares", 500, ""));
    const { wrapper } = setup();
    const { result } = renderHook(() => useCallShares(7), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(3);
  });
});

describe("useCreateShare", () => {
  it("treats an empty answer as a failure", async () => {
    vi.mocked(authedPost).mockResolvedValue(null);
    const { wrapper } = setup();
    const { result } = renderHook(() => useCreateShare(7), { wrapper });
    const made = result.current.mutateAsync({
      recordingIds: [],
      includeTranscript: false,
      includeSmartNotes: false,
      expiresInHours: 24,
    });
    await expect(made).rejects.toMatchObject({ status: 502 });
  });
});

describe("useTurnOffShare", () => {
  it("counts a link that is already gone (404) as turned off, and refreshes the call's list", async () => {
    vi.mocked(authedDelete).mockRejectedValue(new HttpError("/meetings/7/shares/5", 404, ""));
    const { client, wrapper } = setup();
    const refresh = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useTurnOffShare(7), { wrapper });
    await expect(result.current.mutateAsync(5)).resolves.toBeUndefined();
    expect(authedDelete).toHaveBeenCalledWith("/meetings/7/shares/5", "tok");
    expect(refresh).toHaveBeenCalledWith({ queryKey: ["echo-shares", 7] });
  });

  it("passes on any other failure", async () => {
    vi.mocked(authedDelete).mockRejectedValue(new HttpError("/meetings/7/shares/5", 500, ""));
    const { wrapper } = setup();
    const { result } = renderHook(() => useTurnOffShare(7), { wrapper });
    await expect(result.current.mutateAsync(5)).rejects.toMatchObject({ status: 500 });
  });
});
