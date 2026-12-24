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
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ShieldAlertIcon } from "@wso2/oxygen-ui-icons-react";

// The shim is the only thing that talks to the network here, same seam
// useSecurityGate.test.tsx mocks at.
const authFetch = vi.fn();
vi.mock("@features/security/grc/shim/useAuthApiClient", () => ({
  useAuthApiClient: () => authFetch,
}));
vi.mock("@config/apiConfig", () => ({ securityBackendUrl: "https://example.invalid" }));

let activePerspective = {
  key: "security",
  label: "Security and Compliance",
  icon: ShieldAlertIcon,
  path: "/security",
  forwardsToFirstItem: true,
  sections: [{ id: "sec-app-risk-hub", label: "Risk Hub", icon: ShieldAlertIcon, children: [] }],
};
vi.mock("@context/perspective/PerspectiveContext", () => ({
  useActivePerspective: () => activePerspective,
}));
// Mocked at the hook seam rather than rendered for real: usePerspectiveVisibility
// pulls in a dozen+ feature gates (finance, leave, marketing...) that have
// nothing to do with this row — see useUserGuideUrl.test.tsx for the gate the
// User Guide row actually depends on.
vi.mock("./usePerspectiveVisibility", () => ({
  usePerspectiveVisibility: () => ({ resolveVisible: () => true }),
}));

import SideRail from "./SideRail";

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}

function renderSideRail(initialPath = "/", collapsed = false) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <SideRail collapsed={collapsed} />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return queryClient;
}

// Resolves once the named queries have each reached the given status, so a
// negative assertion afterwards is made after the answers arrived rather than
// before they could.
async function settled(queryClient: QueryClient, expected: Record<string, "success" | "error">) {
  for (const [name, status] of Object.entries(expected)) {
    await waitFor(() => expect(queryClient.getQueryState(["security", name])?.status).toBe(status));
  }
}

function jsonOnce(body: unknown) {
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);
}

// The "User Guide" row is fetched from the GRC backend (useUserGuideUrl)
// rather than carried in the Security perspective's own registry data — see
// that hook's own test for the fetch itself, and perspectives.ts's comment
// on why it isn't a section there. This covers the integration: that SideRail
// only asks while Security and Compliance is active, and only shows the row
// once that answer is a real URL.
describe("SideRail's User Guide row", () => {
  afterEach(() => {
    authFetch.mockReset();
  });

  it("shows once the backend resolves a configured URL, while on Security and Compliance", async () => {
    authFetch.mockImplementation((url: string) =>
      url.includes("risk-procedure") ? jsonOnce({ url: "" }) : jsonOnce({ url: "https://example.com/user-guide" }),
    );
    renderSideRail();

    const link = await screen.findByRole("link", { name: /User Guide/i });
    expect(link.getAttribute("href")).toBe("https://example.com/user-guide");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("shows Risk Management (the Risk Procedure) under SOP-Governance when that URL is configured", async () => {
    authFetch.mockImplementation((url: string) =>
      jsonOnce({
        url: url.includes("risk-procedure") ? "https://example.com/risk-procedure" : "https://example.com/user-guide",
      }),
    );
    renderSideRail();

    // The group starts closed; open it to reach its rows.
    fireEvent.click(await screen.findByText("SOP-Governance"));
    const link = await screen.findByRole("link", { name: /Risk Management/i });
    expect(link.getAttribute("href")).toBe("https://example.com/risk-procedure");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(screen.getByRole("link", { name: /User Guide/i })).toBeTruthy();
    expect(screen.queryByText("Risk Procedure")).toBeNull();
  });

  it("shows Compliance under SOP-Governance for someone with no GRC link at all", async () => {
    authFetch.mockImplementation((url: string) =>
      jsonOnce({ url: url.endsWith("/compliance-url") ? "https://example.com/compliance" : "" }),
    );
    renderSideRail();

    fireEvent.click(await screen.findByText("SOP-Governance"));
    const link = await screen.findByRole("link", { name: /^Compliance(?! Calendar)/ });
    expect(link.getAttribute("href")).toBe("https://example.com/compliance");
    expect(screen.queryByText("Risk Management")).toBeNull();
    expect(screen.queryByText("User Guide")).toBeNull();
  });

  it("shows the Calendar row on its own, for someone with no GRC link at all", async () => {
    authFetch.mockImplementation((url: string) =>
      jsonOnce({ url: url.includes("compliance-calendar") ? "https://example.com/calendar" : "" }),
    );
    renderSideRail();

    const link = await screen.findByRole("link", { name: /^Calendar$/i });
    expect(link.getAttribute("href")).toBe("https://example.com/calendar");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(screen.queryByText("User Guide")).toBeNull();
  });

  it("pins the Compliance Calendar beside the User Guide for someone with GRC access", async () => {
    authFetch.mockImplementation((url: string) =>
      jsonOnce({
        url: url.includes("compliance-calendar") ? "https://example.com/calendar" : "https://example.com/doc",
      }),
    );
    renderSideRail();

    const calendar = await screen.findByRole("link", { name: /^Calendar$/i });
    const guide = screen.getByRole("link", { name: /User Guide/i });
    // Same list as the User Guide, drawn after it — not the lead row above the groups.
    expect(calendar.closest("ul")).toBe(guide.closest("ul"));
    expect(guide.compareDocumentPosition(calendar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("hides the Calendar row when the backend refuses the caller (external)", async () => {
    authFetch.mockImplementation((url: string) =>
      url.includes("compliance-calendar")
        ? Promise.resolve({ ok: false, status: 403, text: () => Promise.resolve("") } as Response)
        : jsonOnce({ url: "" }),
    );
    const queryClient = renderSideRail();

    await settled(queryClient, {
      "compliance-calendar-url": "error",
      "user-guide-url": "success",
      "risk-procedure-url": "success",
    });
    expect(screen.queryByText("Calendar")).toBeNull();
  });

  it.each(["User Guide", "Calendar"])(
    "clicking %s leaves the current route alone",
    async (name) => {
      authFetch.mockImplementation(() => jsonOnce({ url: "https://example.com/doc" }));
      renderSideRail("/security/risk/add");

      // The row's label, not its wrapping anchor: the select handler sits on
      // the button inside the anchor, so a click on the anchor never reaches it.
      fireEvent.click(await screen.findByText(name));

      expect(screen.getByTestId("location").textContent).toBe("/security/risk/add");
    },
  );

  describe("SOP-Governance rows", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    // Both rows are real anchors in the expanded rail, so the click already opens
    // the tab; running window.open as well would open it twice.
    it.each(["Compliance", "Risk Management"])(
      "clicking %s in the expanded rail leaves the route alone and does not call window.open",
      async (name) => {
        const open = vi.spyOn(window, "open").mockReturnValue(null);
        authFetch.mockImplementation((url: string) =>
          jsonOnce({
            url: url.endsWith("/compliance-url") ? "https://example.com/compliance" : "https://example.com/doc",
          }),
        );
        renderSideRail("/security/risk/add");

        fireEvent.click(await screen.findByText("SOP-Governance"));
        fireEvent.click(await screen.findByText(name));

        expect(screen.getByTestId("location").textContent).toBe("/security/risk/add");
        expect(open).not.toHaveBeenCalled();
      },
    );

    // The collapsed rail's flyout draws the row without its anchor, so the
    // selection itself has to open the link.
    it("opens the link with window.open when picked from the collapsed rail's flyout", async () => {
      const open = vi.spyOn(window, "open").mockReturnValue(null);
      authFetch.mockImplementation((url: string) =>
        jsonOnce({ url: url.endsWith("/compliance-url") ? "https://example.com/compliance" : "" }),
      );
      renderSideRail("/security/risk/add", true);

      fireEvent.click(await screen.findByLabelText("SOP-Governance"));
      fireEvent.click(await screen.findByText("Compliance"));

      expect(open).toHaveBeenCalledWith("https://example.com/compliance", "_blank", "noopener,noreferrer");
      expect(screen.getByTestId("location").textContent).toBe("/security/risk/add");
    });
  });

  // The Risk Procedure no longer has a row in the pinned list, so it alone must
  // not open that list.
  it("draws no empty pinned list when only the Risk Procedure URL is configured", async () => {
    authFetch.mockImplementation((url: string) =>
      jsonOnce({ url: url.includes("risk-procedure") ? "https://example.com/risk-procedure" : "" }),
    );
    const queryClient = renderSideRail();

    await settled(queryClient, {
      "user-guide-url": "success",
      "risk-procedure-url": "success",
      "compliance-url": "success",
      "compliance-calendar-url": "success",
    });
    fireEvent.click(await screen.findByText("SOP-Governance"));
    await screen.findByRole("link", { name: /Risk Management/i });

    const emptyLists = Array.from(document.querySelectorAll("ul")).filter((ul) => !ul.querySelector("li"));
    expect(emptyLists).toHaveLength(0);
  });

  it("stays hidden when the backend has no URL configured", async () => {
    authFetch.mockImplementation(() => jsonOnce({ url: "" }));
    const queryClient = renderSideRail();

    await settled(queryClient, {
      "user-guide-url": "success",
      "risk-procedure-url": "success",
      "compliance-url": "success",
      "compliance-calendar-url": "success",
    });
    expect(screen.queryByText("User Guide")).toBeNull();
    expect(screen.queryByText("SOP-Governance")).toBeNull();
    expect(screen.queryByText("Calendar")).toBeNull();
  });

  it("never fetches, and never shows the row, on a different perspective", async () => {
    activePerspective = { ...activePerspective, key: "finance", label: "Finance" };
    try {
      renderSideRail();
      // No row to await, so this asserts the negative directly: give any
      // stray fetch a tick to have fired before checking it didn't.
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(authFetch).not.toHaveBeenCalled();
      expect(screen.queryByText("User Guide")).toBeNull();
    } finally {
      activePerspective = { ...activePerspective, key: "security", label: "Security and Compliance" };
    }
  });
});
