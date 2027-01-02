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

// The New Joiners request: one cache entry per start-date range, and nothing
// asked for — or stored — while the dates can't be used. And one new joiner on
// their own, for a link to their documents.

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StartRange } from "../onboarding/newJoiners";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "u1" }, retry: vi.fn() }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "tok" }));
vi.mock("@api/http", async (orig) => ({ ...(await orig<typeof import("@api/http")>()), authedGet: mocks.get }));
vi.mock("@config/apiConfig", () => ({
  peopleBackendUrl: "https://people.test",
  peopleServiceUrls: {
    newJoiners: "https://people.test/new-joiners",
    newJoiner: (candidateVacancyId: number) => `https://people.test/new-joiners/${candidateVacancyId}`,
  },
}));

const { useNewJoiner, useNewJoiners } = await import("./useNewJoiners");

const ROW = { offerId: 1, firstName: "Jane", lastName: "Doe", personalEmail: "jane@example.com" };

function render(range: StartRange | null, mine = false) {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(({ range: current, mine: own }) => useNewJoiners(current, own), {
    wrapper,
    initialProps: { range, mine },
  });
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.get.mockResolvedValue([ROW]);
});

describe("useNewJoiners", () => {
  it("asks for the start dates given, and only those", async () => {
    const { result } = render({ from: "2026-11-14", to: null });
    await waitFor(() => expect(result.current.data).toEqual([ROW]));
    expect(mocks.get).toHaveBeenCalledWith("https://people.test/new-joiners?startFrom=2026-11-14", "tok");
  });

  it("asks for only the caller's own new joiners with mine, and keeps that apart from everyone", async () => {
    const { result, rerender } = render({ from: "2026-11-14", to: null }, true);
    await waitFor(() => expect(result.current.data).toEqual([ROW]));
    expect(mocks.get).toHaveBeenLastCalledWith("https://people.test/new-joiners?startFrom=2026-11-14&mine=true", "tok");
    rerender({ range: { from: "2026-11-14", to: null }, mine: false });
    await waitFor(() =>
      expect(mocks.get).toHaveBeenLastCalledWith("https://people.test/new-joiners?startFrom=2026-11-14", "tok"),
    );
    expect(mocks.get).toHaveBeenCalledTimes(2);
  });

  it("asks for nothing while the dates can't be used", async () => {
    const { result } = render(null);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.get).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();
  });

  it("keeps unusable dates apart from loading everyone", async () => {
    const { result, rerender } = render({ from: null, to: null });
    await waitFor(() => expect(result.current.data).toEqual([ROW]));
    rerender({ range: null, mine: false });
    expect(result.current.data).toBeUndefined();
  });

  it("never stores a list for unusable dates, so loading everyone still asks the server", async () => {
    // Retry runs the request even while it is disabled. With no dates to send
    // it must fail, not leave an empty list where "everyone" would find it.
    const { result, rerender } = render(null);
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.data).toBeUndefined();
    rerender({ range: { from: null, to: null }, mine: false });
    await waitFor(() => expect(mocks.get).toHaveBeenCalledWith("https://people.test/new-joiners", "tok"));
    await waitFor(() => expect(result.current.data).toEqual([ROW]));
  });
});

describe("useNewJoiner", () => {
  function renderOne(candidateVacancyId: number | null) {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return renderHook(() => useNewJoiner(candidateVacancyId), { wrapper });
  }

  it("asks for one new joiner by their application ID", async () => {
    mocks.get.mockResolvedValue(ROW);
    const { result } = renderOne(5385);
    await waitFor(() => expect(result.current.data).toEqual(ROW));
    expect(mocks.get).toHaveBeenCalledWith("https://people.test/new-joiners/5385", "tok");
  });

  it("asks for nothing with no new joiner named", async () => {
    const { result } = renderOne(null);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.get).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();
  });
});
