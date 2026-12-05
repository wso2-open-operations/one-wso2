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
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPost: vi.fn(async () => 5),
}));

const { useCreateOrgChartEntity, ORG_ENTITY_CONFIG } = await import("./useOrgChartEntities");

// HR renamed "Business Unit" to "Product Group"; the Org Structure tab, its dialog and its
// head column use HR's name. The kind key stays businessUnit, like the API.
describe("the business unit entity's labels", () => {
  it("call it a product group", () => {
    expect(ORG_ENTITY_CONFIG.businessUnit).toMatchObject({
      label: "product group",
      pluralLabel: "Product groups",
      headEmailLabel: "Product group head email",
      headColumnLabel: "Product group head",
    });
  });
});

describe("saving an org entity", () => {
  // My Team's and the reports' filters read the same entities from the
  // shared org lists. Refreshing only the old report key left them showing a
  // new or renamed team as it was, for hours.
  //
  // Fetched again, not just marked stale: the app sets refetchOnMount: false,
  // so a stale list that isn't on screen would be shown as it was when next
  // opened.
  it("refetches the shared filter lists My Team and the reports use", async () => {
    const { refetch, run } = setUp();
    await run();
    expect(refetch).toHaveBeenCalledWith({ queryKey: ["people", "org"] });
  });

  // The Hierarchy tab names the same entities; it kept the old names.
  it("refetches the org hierarchy", async () => {
    const { refetch, run } = setUp();
    await run();
    expect(refetch).toHaveBeenCalledWith({ queryKey: ["people-ops", "org-hierarchy"] });
  });
});

function setUp() {
  const client = new QueryClient();
  const refetch = vi.spyOn(client, "refetchQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useCreateOrgChartEntity("team"), { wrapper });
  return { refetch, run: () => result.current.mutateAsync({ name: "Platform" }) };
}
