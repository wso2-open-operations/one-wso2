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
import { limit } from "../testing/fixtures";

const authedGet = vi.fn();
const env = vi.hoisted(() => ({
  retryIdentity: vi.fn(),
  signedIn: true,
  configured: true,
  flag: true,
  sub: { status: "ready", sub: "user-1" } as
    | { status: "loading" }
    | { status: "ready"; sub: string }
    | { status: "error"; message: string },
}));

vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return { ...actual, authedGet: (...args: unknown[]) => authedGet(...args) };
});
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: env.signedIn }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "access-token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: env.sub, retry: env.retryIdentity }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => env.flag }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => env.configured,
  rewardsServiceUrls: {
    wallets: "https://rewards.example/v1/wallets",
    limits: "https://rewards.example/v1/users/me/limits",
    employees: "https://rewards.example/v1/employees",
  },
}));

const { useLimits } = await import("./useLimits");

/** A client that would keep any answer fresh for a minute, so only the hook's own settings can refetch. */
function newClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
}

function providerFor(client: QueryClient) {
  return function Provider({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

const limits2027 = [limit({ used: 1 })];
const LIMITS = "https://rewards.example/v1/users/me/limits";

beforeEach(() => {
  authedGet.mockReset().mockResolvedValue(limits2027);
  env.retryIdentity.mockReset();
  env.signedIn = true;
  env.configured = true;
  env.flag = true;
  env.sub = { status: "ready", sub: "user-1" };
});

describe("useLimits", () => {
  it("asks GET /users/me/limits for the year, with the access token", async () => {
    const { result } = renderHook(() => useLimits(2027), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(`${LIMITS}?year=2027`, "access-token");
    expect(result.current.data).toEqual(limits2027);
  });

  it("is cached per subject and year", async () => {
    const client = newClient();
    const { result } = renderHook(() => useLimits(2027), { wrapper: providerFor(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryCache().find({ queryKey: ["rewards", "user-1", "limits", 2027] })).toBeDefined();
  });

  it("asks for the new year when the year changes", async () => {
    const { result, rerender } = renderHook(({ year }) => useLimits(year), {
      initialProps: { year: 2026 },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    rerender({ year: 2027 });
    await waitFor(() => expect(authedGet).toHaveBeenLastCalledWith(`${LIMITS}?year=2027`, "access-token"));
    expect(authedGet).toHaveBeenCalledTimes(2);
  });

  it("asks again on every mount, however fresh the cache, because a limit must be live", async () => {
    const client = newClient();
    const first = renderHook(() => useLimits(2027), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();
    expect(authedGet).toHaveBeenCalledTimes(1);

    const second = renderHook(() => useLimits(2027), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(second.result.current.isFetching).toBe(false));
  });

  it.each([1999, 2101, 2027.5, Number.NaN])("asks nothing for year %s, which the backend refuses", async (year) => {
    const { result } = renderHook(() => useLimits(year), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });

  it.each([2000, 2100])("asks for the year %s, the edge of what the backend takes", async (year) => {
    const { result } = renderHook(() => useLimits(year), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("asks nothing before the identity is known, and shows loading meanwhile", async () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => useLimits(2027), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });

  it("shows a failed identity as its error, and refetch retries the identity", async () => {
    env.sub = { status: "error", message: "Signed in, but the identity token has no `sub` claim." };
    const { result } = renderHook(() => useLimits(2027), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isError).toBe(true);
    expect(result.current.error?.message).toMatch(/no `sub` claim/);
    await act(async () => {
      await result.current.refetch();
    });
    expect(env.retryIdentity).toHaveBeenCalledTimes(1);
  });

  it("asks nothing while the preview flag is off", async () => {
    env.flag = false;
    const { result } = renderHook(() => useLimits(2027), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });
});
