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
import { wallet } from "../testing/fixtures";

const authedGet = vi.fn();
const env = vi.hoisted(() => ({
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
  useAsgardeoSub: () => ({ state: env.sub, retry: vi.fn() }),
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

const { useWallets, defaultWalletOf } = await import("./useWallets");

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

const own = [
  wallet(),
  wallet({ walletAddress: `0x${"2".repeat(36)}21C7`, balance: "30.00", defaultWallet: false }),
];

beforeEach(() => {
  authedGet.mockReset().mockResolvedValue(own);
  env.signedIn = true;
  env.configured = true;
  env.flag = true;
  env.sub = { status: "ready", sub: "user-1" };
});

describe("useWallets", () => {
  it("asks GET /wallets with the access token and returns the wallets, default first", async () => {
    const { result } = renderHook(() => useWallets(), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith("https://rewards.example/v1/wallets", "access-token");
    expect(result.current.data).toEqual(own);
  });

  it("is cached under the signed-in subject, so another account never sees these wallets", async () => {
    const client = newClient();
    const { result } = renderHook(() => useWallets(), { wrapper: providerFor(client) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryCache().find({ queryKey: ["rewards", "user-1", "wallets"] })).toBeDefined();
  });

  it("asks again on every mount, however fresh the cache, because a balance is money", async () => {
    const client = newClient();
    const first = renderHook(() => useWallets(), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();
    expect(authedGet).toHaveBeenCalledTimes(1);

    const second = renderHook(() => useWallets(), { wrapper: providerFor(client) });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(second.result.current.isFetching).toBe(false));
  });

  it("asks nothing while the preview flag is off", async () => {
    env.flag = false;
    const { result } = renderHook(() => useWallets(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });

  it("asks nothing before the identity is known, and shows loading meanwhile", async () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => useWallets(), { wrapper: providerFor(newClient()) });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });

  it("does not retry a 4xx", async () => {
    const { HttpError } = await import("@api/http");
    authedGet.mockReset().mockRejectedValue(new HttpError("https://rewards.example/v1/wallets", 403, "{}"));
    const client = new QueryClient();
    const { result } = renderHook(() => useWallets(), { wrapper: providerFor(client) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });
});

describe("defaultWalletOf", () => {
  it("is the wallet marked default", () => {
    const [first, second] = own;
    expect(defaultWalletOf([second, first])).toBe(first);
  });

  it("is the first wallet when none is marked", () => {
    const [, second] = own;
    const other = wallet({ walletAddress: "0xabc", defaultWallet: false });
    expect(defaultWalletOf([second, other])).toBe(second);
  });

  it("is undefined when there are no wallets", () => {
    expect(defaultWalletOf([])).toBeUndefined();
    expect(defaultWalletOf(undefined)).toBeUndefined();
  });
});
