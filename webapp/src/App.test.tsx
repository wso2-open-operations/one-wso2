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

import { act, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { MemoryRouter, Outlet } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PreviewFeatureValue } from "@config/previewFeatures";
import { setSalesPreviewMembership } from "@config/salesPreview";
import { SALES_PREVIEW_PRIVILEGE } from "@features/sales/flight-deck/admin/adminPaths";

// The real route table is rendered, so that what keeps it re-rendering when the Sales preview
// membership becomes known (the "use no memo" directive on App) is what is under test. Only the
// sign-in and the page chrome around it are stood in for.
vi.setConfig({ testTimeout: 30_000 });

let privileges: number[] | undefined;
const listeners = new Set<() => void>();
const useAnswer = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => privileges,
  );
function answer(next: number[]) {
  act(() => {
    privileges = next;
    for (const listener of listeners) listener();
  });
}

vi.mock("@config/authConfig", () => ({ authConfig: { baseUrl: "https://id.example.com", clientId: "client-id" } }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-1" }, retry: () => {} }),
}));
vi.mock("@features/sales/flight-deck/admin/useEmployeePrivileges", () => ({
  useEmployeePrivileges: () => {
    const list = useAnswer();
    return { privileges: list, isResolving: list === undefined, isError: false, retry: () => {} };
  },
}));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isSmartSearchBackendConfigured: () => true,
}));
vi.mock("@features/sales/dashboard/pages/SalesOverviewPage", () => ({ default: () => <p>Sales Overview</p> }));
// Where someone with no such route ends up: a stand-in page, so the failure is the missing route.
vi.mock("@config/landingConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/landingConfig")>()),
  landingPath: () => "/sales/meetings",
}));
vi.mock("@features/sales/trackers/pages/TrackersPage", () => ({ default: () => <p>Trackers page</p> }));
vi.mock("@features/sales/pages/SalesMeetingsPage", () => ({ default: () => <p>Landing</p> }));
vi.mock("@layouts/AppLayout", () => ({ default: () => <Outlet /> }));
vi.mock("@layouts/AuthGuard", async () => {
  const { default: SalesPreviewGate } = await import("@layouts/SalesPreviewGate");
  return {
    default: () => (
      <SalesPreviewGate>
        <Outlet />
      </SalesPreviewGate>
    ),
  };
});

const { default: App } = await import("./App");

const original = window.config;

beforeEach(() => {
  privileges = undefined;
  window.config = {
    ...(original ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: { salesDashboard: "preview" as PreviewFeatureValue },
  } as Window["config"];
});

afterEach(() => {
  window.config = original;
  setSalesPreviewMembership(null);
});

describe("App's routes with a Sales feature set to \"preview\"", () => {
  it("opens a deep link to a preview page for a member, once the privileges are known", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/sales/overview"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    answer([SALES_PREVIEW_PRIVILEGE]);
    expect(await screen.findByText("Sales Overview", undefined, { timeout: 3000 })).toBeInTheDocument();
  });

  const openTrackers = (flag?: PreviewFeatureValue) => {
    window.config = {
      ...(original ?? {}),
      ONE_WSO2_PREVIEW_FEATURES: flag === undefined ? {} : { smartTrackers: flag },
    } as Window["config"];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/sales/trackers"]}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  it("opens Trackers for a member when smartTrackers is \"preview\"", async () => {
    openTrackers("preview");
    answer([SALES_PREVIEW_PRIVILEGE]);
    expect(await screen.findByText("Trackers page", undefined, { timeout: 3000 })).toBeInTheDocument();
  });

  it("opens Trackers for everyone when smartTrackers is on", async () => {
    openTrackers(true);
    expect(await screen.findByText("Trackers page", undefined, { timeout: 3000 })).toBeInTheDocument();
  });

  it("has no Trackers route while smartTrackers is off", async () => {
    openTrackers();
    answer([SALES_PREVIEW_PRIVILEGE]);
    expect(await screen.findByText("Landing", undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByText("Trackers page")).not.toBeInTheDocument();
  });
});
