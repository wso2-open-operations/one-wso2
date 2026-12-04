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
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { claim } from "../testing/fixtures";
import type { RewardsCreateClaim } from "./rewardsTypes";

const authedPost = vi.fn();

vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return { ...actual, authedPost: (...args: unknown[]) => authedPost(...args) };
});
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "access-token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-1" }, retry: vi.fn() }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
  rewardsServiceUrls: {
    claims: "https://rewards.example/v1/claims",
    claimWithdrawal: (claimNo: string) => `https://rewards.example/v1/claims/${encodeURIComponent(claimNo)}/withdrawal`,
  },
}));

const { HttpError } = await import("@api/http");
const { useSubmitClaim, useWithdrawClaim } = await import("./useClaimMutations");

const body: RewardsCreateClaim = {
  clientRequestId: "6f1c0e5e-6a1d-4b0e-9a8e-0f6c2a3d9b11",
  activityId: "external-certification",
  dateCompleted: "2026-12-02",
  note: "Passed the exam on the first attempt.",
  walletAddress: "0x1111111111111111111111111111111111118F3A",
  links: ["https://example.com/badge/123"],
};

const sent = claim({ claimNo: "RW-0012", evidence: [{ ...claim().evidence[0], url: null }] });

/** A client with answers cached for every query the send invalidates, kept fresh for a minute. */
function seededClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
  client.setQueryData(["rewards", "user-1", "claims", { status: "" }], { items: [], total: 0 });
  client.setQueryData(["rewards", "user-1", "claim", "RW-0012"], { stale: "drawer copy" });
  client.setQueryData(["rewards", "user-1", "limits", 2026], []);
  client.setQueryData(["rewards", "user-1", "catalog"], { launchDate: "2026-12-01" });
  return client;
}

function providerFor(client: QueryClient) {
  return function Provider({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const isStale = (client: QueryClient, ...key: unknown[]) =>
  client.getQueryState(["rewards", "user-1", ...key])?.isInvalidated === true;

beforeEach(() => {
  authedPost.mockReset().mockResolvedValue(sent);
});

describe("useSubmitClaim", () => {
  it("POSTs the claim to /claims with the access token and gives back the claim", async () => {
    const { result } = renderHook(() => useSubmitClaim(), { wrapper: providerFor(seededClient()) });
    let answer: unknown;
    await act(async () => {
      answer = await result.current.mutateAsync(body);
    });
    expect(authedPost).toHaveBeenCalledWith("https://rewards.example/v1/claims", "access-token", body);
    expect(answer).toBe(sent);
  });

  it("marks the claim's detail, the claims lists and every year of limits stale", async () => {
    const client = seededClient();
    const { result } = renderHook(() => useSubmitClaim(), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync(body);
    });
    expect(isStale(client, "claim", "RW-0012")).toBe(true);
    expect(isStale(client, "claims", { status: "" })).toBe(true);
    expect(isStale(client, "limits", 2026)).toBe(true);
  });

  it("leaves what a send does not change alone", async () => {
    const client = seededClient();
    const { result } = renderHook(() => useSubmitClaim(), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync(body);
    });
    expect(isStale(client, "catalog")).toBe(false);
  });

  it("never copies the response into the detail cache, whose file URLs it lacks", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useSubmitClaim(), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync(body);
    });
    expect(client.getQueryData(["rewards", "user-1", "claim", "RW-0012"])).toBeUndefined();
    expect(client.getQueryCache().findAll({ queryKey: ["rewards", "user-1", "claim"] })).toHaveLength(0);
  });

  it("invalidates nothing when the send fails", async () => {
    authedPost.mockReset().mockRejectedValue(new HttpError("https://rewards.example/v1/claims", 409, "{}"));
    const client = seededClient();
    const { result } = renderHook(() => useSubmitClaim(), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync(body).catch(() => undefined);
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(isStale(client, "claims", { status: "" })).toBe(false);
    expect(isStale(client, "limits", 2026)).toBe(false);
  });

  it("does not retry a failed send", async () => {
    authedPost.mockReset().mockRejectedValue(new TypeError("Failed to fetch"));
    const { result } = renderHook(() => useSubmitClaim(), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current.mutateAsync(body).catch(() => undefined);
    });
    expect(authedPost).toHaveBeenCalledTimes(1);
  });

  it("fails on an answer that names no claim, so nothing is announced as sent", async () => {
    authedPost.mockReset().mockResolvedValue(null);
    const { result } = renderHook(() => useSubmitClaim(), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current.mutateAsync(body).catch(() => undefined);
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});

describe("useWithdrawClaim", () => {
  const withdrawn = claim({ claimNo: "RW-0012", status: "WITHDRAWN" });
  const conflict = () =>
    new HttpError(
      "https://rewards.example/v1/claims/RW-0012/withdrawal",
      409,
      JSON.stringify({ message: "The claim is no longer waiting", errorCode: "state_conflict" }),
    );

  beforeEach(() => {
    authedPost.mockReset().mockResolvedValue(withdrawn);
  });

  it("POSTs to the claim's withdrawal with the access token and gives back the claim", async () => {
    const { result } = renderHook(() => useWithdrawClaim("RW-0012"), { wrapper: providerFor(seededClient()) });
    let answer: unknown;
    await act(async () => {
      answer = await result.current.mutateAsync();
    });
    expect(authedPost).toHaveBeenCalledTimes(1);
    expect(authedPost).toHaveBeenCalledWith("https://rewards.example/v1/claims/RW-0012/withdrawal", "access-token", {});
    expect(answer).toBe(withdrawn);
  });

  it("marks the claims lists and the limits stale, and not the claim, which the answer replaces", async () => {
    const client = seededClient();
    const { result } = renderHook(() => useWithdrawClaim("RW-0012"), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(isStale(client, "claims", { status: "" })).toBe(true);
    expect(isStale(client, "limits", 2026)).toBe(true);
    expect(isStale(client, "claim", "RW-0012")).toBe(false);
    expect(isStale(client, "catalog")).toBe(false);
  });

  it("seeds the claim's detail with the answer, which is the whole claim with its signed file URLs", async () => {
    const client = seededClient();
    const { result } = renderHook(() => useWithdrawClaim("RW-0012"), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(client.getQueryData(["rewards", "user-1", "claim", "RW-0012"])).toEqual(withdrawn);
  });

  it("seeds a detail that was not cached yet, and keeps it fresh", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
    const { result } = renderHook(() => useWithdrawClaim("RW-0012"), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(client.getQueryData(["rewards", "user-1", "claim", "RW-0012"])).toEqual(withdrawn);
    expect(isStale(client, "claim", "RW-0012")).toBe(false);
  });

  it("asks again for the claim when the answer names none, so the drawer never keeps a Withdraw button", async () => {
    authedPost.mockReset().mockResolvedValue(null);
    const client = seededClient();
    const { result } = renderHook(() => useWithdrawClaim("RW-0012"), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync();
    });
    expect(isStale(client, "claim", "RW-0012")).toBe(true);
    expect(isStale(client, "claims", { status: "" })).toBe(true);
    expect(isStale(client, "limits", 2026)).toBe(true);
  });

  it("marks the same things stale when the claim was decided first (409 state_conflict)", async () => {
    authedPost.mockReset().mockRejectedValue(conflict());
    const client = seededClient();
    const { result } = renderHook(() => useWithdrawClaim("RW-0012"), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(isStale(client, "claim", "RW-0012")).toBe(true);
    expect(isStale(client, "claims", { status: "" })).toBe(true);
    expect(isStale(client, "limits", 2026)).toBe(true);
    // Nothing was answered but the refusal, so the claim is asked for, not seeded.
    expect(client.getQueryData(["rewards", "user-1", "claim", "RW-0012"])).toEqual({ stale: "drawer copy" });
  });

  it("marks nothing stale on any other failure", async () => {
    authedPost
      .mockReset()
      .mockRejectedValue(new HttpError("https://rewards.example/v1/claims/RW-0012/withdrawal", 503, "{}"));
    const client = seededClient();
    const { result } = renderHook(() => useWithdrawClaim("RW-0012"), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(isStale(client, "claim", "RW-0012")).toBe(false);
    expect(isStale(client, "claims", { status: "" })).toBe(false);
    expect(isStale(client, "limits", 2026)).toBe(false);
    expect(client.getQueryData(["rewards", "user-1", "claim", "RW-0012"])).toEqual({ stale: "drawer copy" });
  });

  it("does not retry a failed withdrawal", async () => {
    authedPost.mockReset().mockRejectedValue(new TypeError("Failed to fetch"));
    const { result } = renderHook(() => useWithdrawClaim("RW-0012"), { wrapper: providerFor(seededClient()) });
    await act(async () => {
      await result.current.mutateAsync().catch(() => undefined);
    });
    expect(authedPost).toHaveBeenCalledTimes(1);
  });
});
