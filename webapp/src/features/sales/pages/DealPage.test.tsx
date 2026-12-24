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

import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { RadioIcon } from "@wso2/oxygen-ui-icons-react";

// The MEDDPICC backend is the in-memory double, as in DealView.test.tsx.
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isEchoBackendConfigured: () => true,
}));
vi.mock("@features/sales/meddpicc/api/meddpiccClient", async (importOriginal) => {
  const { mockMeddpiccClient } = await import("@features/sales/meddpicc/testing/mockStore");
  return {
    ...(await importOriginal<typeof import("@features/sales/meddpicc/api/meddpiccClient")>()),
    httpMeddpiccClient: () => mockMeddpiccClient,
  };
});
// Next Steps answers one board, whichever deal is asked for.
vi.mock("@features/sales/nextSteps/api/nextStepsClient", async (importOriginal) => {
  const { deal } = await import("@features/sales/nextSteps/testing/fixtures");
  return {
    ...(await importOriginal<typeof import("@features/sales/nextSteps/api/nextStepsClient")>()),
    httpNextStepsClient: () => ({ deal: async () => deal() }),
  };
});
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-under-test" }, retry: () => {} }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showSuccess: vi.fn(), showError: vi.fn(), showWarning: vi.fn() }),
}));
// The Sales shell: an allowed caller, and the visibility hook stubbed for the reason
// SalesShell.test.tsx gives.
vi.mock("@components/side-rail/usePerspectiveVisibility", () => ({
  usePerspectiveVisibility: () => ({ resolveVisible: () => true, isResolving: false, visibleLeaves: [], isError: false, retry: () => {} }),
}));
vi.mock("@context/perspective/PerspectiveContext", () => ({
  useActivePerspective: () => ({ key: "sales", label: "Sales", icon: RadioIcon, access: true, path: "/sales" }),
}));
vi.mock("../api/useSalesData", () => ({
  isSalesBackendConfigured: () => true,
  useSalesUserInfo: () => ({ isPending: false, isLoading: false, isError: false, error: null, refetch: vi.fn() }),
}));

import { render, screen, within } from "@testing-library/react";
import { RailBadgeProvider } from "@components/side-rail/RailBadgeProvider";
import { setSalesPreviewMembership } from "@config/salesPreview";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router";
import DealPage from "./DealPage";
import { dealPath } from "../util/salesPaths";

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <RailBadgeProvider>{children}</RailBadgeProvider>
    </QueryClientProvider>
  );
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/sales/deals/:opportunityId" element={<DealPage />} />
      </Routes>
    </MemoryRouter>,
    { wrapper },
  );
}

describe("DealPage", { timeout: 20000 }, () => {
  it("is the deal's own page: named in the title, with a way back to the list", async () => {
    renderAt(dealPath("006MOCK0000MERI"));
    expect(await screen.findByRole("heading", { name: "Meridian Bank – integration platform" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Opportunities" })).toHaveAttribute("href", "/sales/deals");
    expect(screen.getByRole("tab", { name: /^MEDDPICC/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("button", { name: /^Approve all/ })).toBeInTheDocument();
  });

  it("opens on the Activity tab from ?tab=activity, and switches tabs in place", async () => {
    renderAt(dealPath("006MOCK0000MERI", null, "activity"));
    expect(await screen.findByRole("list", { name: /^Opportunity journey/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Approve all/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("tab", { name: /^MEDDPICC/ }));
    expect(await screen.findByRole("button", { name: /^Approve all/ })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: /^Opportunity journey/ })).not.toBeInTheDocument();
  });

  it("opens on the Next steps tab from ?tab=next-steps while the flag is on", async () => {
    const saved = window.config;
    window.config = { ...(saved ?? {}), ONE_WSO2_PREVIEW_FEATURES: { echoNextSteps: true } } as Window["config"];
    try {
      renderAt(dealPath("006MOCK0000MERI", null, "next-steps"));
      expect(await screen.findByRole("region", { name: "In Salesforce" })).toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "Next steps" })).toHaveAttribute("aria-selected", "true");
    } finally {
      window.config = saved;
    }
  });

  describe("the Next steps tab's Preview badge", () => {
    const saved = window.config;
    afterEach(() => {
      window.config = saved;
      setSalesPreviewMembership(null);
    });
    const open = async (flag: true | "preview", member?: boolean) => {
      window.config = { ...(saved ?? {}), ONE_WSO2_PREVIEW_FEATURES: { echoNextSteps: flag } } as Window["config"];
      if (member !== undefined) setSalesPreviewMembership({ sub: "user-under-test", member });
      renderAt(dealPath("006MOCK0000MERI", null, "next-steps"));
      return screen.findByRole("tab", { name: /^Next steps/ });
    };

    it("marks the tab for a member of the preview group, and names it in the tab's label", async () => {
      const tab = await open("preview", true);
      expect(tab).toHaveAttribute("aria-label", expect.stringContaining("preview"));
      expect(within(tab).getByText("Preview")).toBeInTheDocument();
    });

    it("leaves it off for someone outside the preview group, who has no tab", async () => {
      window.config = { ...(saved ?? {}), ONE_WSO2_PREVIEW_FEATURES: { echoNextSteps: "preview" } } as Window["config"];
      setSalesPreviewMembership({ sub: "user-under-test", member: false });
      renderAt(dealPath("006MOCK0000MERI", null, "next-steps"));
      expect(await screen.findByRole("button", { name: /^Approve all/ })).toBeInTheDocument();
      expect(screen.queryByRole("tab", { name: /^Next steps/ })).not.toBeInTheDocument();
    });

    it("shows no badge when the feature is released to everyone with true", async () => {
      const tab = await open(true, true);
      expect(tab.getAttribute("aria-label")).not.toContain("preview");
      expect(within(tab).queryByText("Preview")).not.toBeInTheDocument();
    });
  });

  it("has no Next steps tab while the flag is off, and opens MEDDPICC from its address", async () => {
    renderAt(dealPath("006MOCK0000MERI", null, "next-steps"));
    expect(await screen.findByRole("button", { name: /^Approve all/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /^MEDDPICC/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("tab", { name: "Next steps" })).not.toBeInTheDocument();
  });

  it("opens filtered to a Letter from ?letter=, and ignores one that isn't a Letter", async () => {
    const { unmount } = renderAt(dealPath("006MOCK0000MERI", "E"));
    expect(await screen.findByText("Showing Economic Buyer across every stage")).toBeInTheDocument();
    unmount();

    renderAt("/sales/deals/006MOCK0000MERI?letter=ZZ");
    // An invalid Letter is ignored: the page opens on the current stage.
    expect(await screen.findByRole("button", { name: /^Technical Proof, current stage/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText(/across every stage/)).not.toBeInTheDocument();
  });

  it("opens on the Ask AI tab from ?tab=ask, and keeps the conversation across tabs", async () => {
    const user = userEvent.setup();
    renderAt(dealPath("006MOCK0000MERI", null, "ask"));
    await user.click(await screen.findByRole("button", { name: "Summarise where this opportunity stands." }));

    await user.click(screen.getByRole("tab", { name: /^MEDDPICC/ }));
    await user.click(screen.getByRole("tab", { name: "Ask AI" }));

    expect(screen.getByRole("log", { name: "Conversation about this opportunity" })).toHaveTextContent("Summarise where this opportunity stands.");
  });

  it("builds deal paths, escaping the id", () => {
    expect(dealPath("006A")).toBe("/sales/deals/006A");
    expect(dealPath("006A", "DC")).toBe("/sales/deals/006A?letter=DC");
    expect(dealPath("a/b")).toBe("/sales/deals/a%2Fb");
    expect(dealPath("006A", null, "activity")).toBe("/sales/deals/006A?tab=activity");
    // A Letter only filters the MEDDPICC tab, so it is not carried to the Activity tab.
    expect(dealPath("006A", "DC", "activity")).toBe("/sales/deals/006A?tab=activity");
  });
});
