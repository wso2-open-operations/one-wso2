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
import { employee } from "../testing/fixtures";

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

const { useEmployeeSearch } = await import("./useEmployeeSearch");

/** A client that would keep any answer fresh for a minute, so only the hook's own settings can refetch. */
function newClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
}

function providerFor(client: QueryClient) {
  return function Provider({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const pause = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

const found = [employee()];
const SEARCH = "https://rewards.example/v1/employees";

beforeEach(() => {
  authedGet.mockReset().mockResolvedValue(found);
  env.retryIdentity.mockReset();
  env.signedIn = true;
  env.configured = true;
  env.flag = true;
  env.sub = { status: "ready", sub: "user-1" };
});

describe("useEmployeeSearch", () => {
  it("asks GET /employees?q= once the typing has paused for 300 ms, not before", async () => {
    const { result, rerender } = renderHook(({ q }) => useEmployeeSearch(q), {
      initialProps: { q: "" },
      wrapper: providerFor(newClient()),
    });
    rerender({ q: "kamal" });
    await pause(150);
    expect(authedGet).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(`${SEARCH}?q=kamal`, "access-token");
    expect(result.current.data).toEqual(found);
  });

  it("sends one request for a burst of typing, for the last thing typed", async () => {
    const { result, rerender } = renderHook(({ q }) => useEmployeeSearch(q), {
      initialProps: { q: "" },
      wrapper: providerFor(newClient()),
    });
    rerender({ q: "kam" });
    await pause(100);
    rerender({ q: "kama" });
    await pause(100);
    rerender({ q: "kamal" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
    expect(authedGet).toHaveBeenCalledWith(`${SEARCH}?q=kamal`, "access-token");
  });

  it.each(["", "k", "ka", "  ka  ", "   "])("asks nothing for %j, under three characters once trimmed", async (q) => {
    const { result } = renderHook(() => useEmployeeSearch(q), { wrapper: providerFor(newClient()) });
    await pause(400);
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
    expect(result.current.data).toBeUndefined();
  });

  it("asks for three characters, trimmed, and sends the query trimmed and encoded", async () => {
    const { result } = renderHook(() => useEmployeeSearch("  de silva "), { wrapper: providerFor(newClient()) });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith(`${SEARCH}?q=de%20silva`, "access-token");
  });

  it("keys the answer by the trimmed query, so a stray space reuses it", async () => {
    const client = newClient();
    const { result, rerender } = renderHook(({ q }) => useEmployeeSearch(q), {
      initialProps: { q: "kamal" },
      wrapper: providerFor(client),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryCache().find({ queryKey: ["rewards", "user-1", "employees", "kamal"] })).toBeDefined();
    rerender({ q: "kamal " });
    await pause(400);
    expect(authedGet).toHaveBeenCalledTimes(1);
  });

  it("keeps an answer for five minutes, so going back to a query asks nothing", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const first = renderHook(() => useEmployeeSearch("kamal"), { wrapper: providerFor(client) });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();
    const second = renderHook(() => useEmployeeSearch("kamal"), { wrapper: providerFor(client) });
    await pause(400);
    expect(second.result.current.data).toEqual(found);
    expect(authedGet).toHaveBeenCalledTimes(1);
    const cached = client.getQueryCache().find({ queryKey: ["rewards", "user-1", "employees", "kamal"] });
    expect(cached?.isStale()).toBe(false);
  });

  it("shows no people for a query that has been cut short again, not those of the longer one", async () => {
    const { result, rerender } = renderHook(({ q }) => useEmployeeSearch(q), {
      initialProps: { q: "kamal" },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.data).toEqual(found));
    rerender({ q: "ka" });
    expect(result.current.data).toBeUndefined();
  });

  it("keeps the previous people on show while a longer query loads, so the list never flashes empty", async () => {
    const kamal = [employee()];
    const kamala = [employee({ email: "kamala.fonseka@wso2.com", firstName: "Kamala", lastName: "Fonseka" })];
    let finishSecond!: (people: typeof kamala) => void;
    authedGet.mockReset().mockResolvedValueOnce(kamal).mockReturnValueOnce(new Promise((r) => (finishSecond = r)));
    const { result, rerender } = renderHook(({ q }) => useEmployeeSearch(q), {
      initialProps: { q: "kamal" },
      wrapper: providerFor(newClient()),
    });
    await waitFor(() => expect(result.current.data).toEqual(kamal));
    rerender({ q: "kamala" });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(2));
    expect(result.current.isFetching).toBe(true);
    expect(result.current.data).toEqual(kamal);
    finishSecond(kamala);
    await waitFor(() => expect(result.current.data).toEqual(kamala));
  });

  it("asks nothing before the identity is known, and shows loading meanwhile", async () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => useEmployeeSearch("kamal"), { wrapper: providerFor(newClient()) });
    await pause(400);
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(true);
  });

  it("shows a failed identity as its error, and refetch retries the identity", async () => {
    env.sub = { status: "error", message: "Signed in, but the identity token has no `sub` claim." };
    const { result } = renderHook(() => useEmployeeSearch("kamal"), { wrapper: providerFor(newClient()) });
    await pause(400);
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
    const { result } = renderHook(() => useEmployeeSearch("kamal"), { wrapper: providerFor(newClient()) });
    await pause(400);
    expect(authedGet).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });

  it("does not retry a 4xx", async () => {
    const { HttpError } = await import("@api/http");
    authedGet.mockReset().mockRejectedValue(new HttpError(SEARCH, 429, "{}"));
    const { result } = renderHook(() => useEmployeeSearch("kamal"), { wrapper: providerFor(new QueryClient()) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(authedGet).toHaveBeenCalledTimes(1);
  });
});
