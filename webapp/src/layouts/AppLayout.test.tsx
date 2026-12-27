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

import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { OxygenUIThemeProvider } from "@wso2/oxygen-ui";

// The shell's own parts are covered by their tests; here they only mark where they render.
vi.mock("@components/top-bar/TopBar", () => ({ default: () => <div data-testid="top-bar" /> }));
vi.mock("@components/side-rail/SideRail", () => ({ default: () => <nav data-testid="side-rail" /> }));
vi.mock("@components/footer/AppFooter", () => ({ default: () => <footer data-testid="footer" /> }));
vi.mock("@components/waffle/WaffleOverlay", () => ({ default: () => null }));
vi.mock("@features/tour/TourDriver", () => ({ default: () => null }));
vi.mock("@features/tour/TourGuide", () => ({ default: () => null }));
vi.mock("@features/tour/TourPrompt", () => ({ default: () => null }));
vi.mock("@features/tour/TourProvider", () => ({ TourProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@features/debug/AuthDebugPanel", () => ({ default: () => null }));
vi.mock("@context/idle-timeout/IdleTimeoutProvider", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@components/session-expiry/SessionExpiryWatcher", () => ({ default: () => null }));

import AppLayout from "./AppLayout";

function renderAt(url: string) {
  render(
    <OxygenUIThemeProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="*" element={<div data-testid="page" />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </OxygenUIThemeProvider>,
  );
}

describe("AppLayout side rail", () => {
  it("shows no app's rail on the search results page; the top bar and footer stay", () => {
    renderAt("/search?q=legal");
    expect(screen.queryByTestId("side-rail")).not.toBeInTheDocument();
    expect(screen.getByTestId("top-bar")).toBeInTheDocument();
    expect(screen.getByTestId("footer")).toBeInTheDocument();
    expect(screen.getByTestId("page")).toBeInTheDocument();
  });

  it("shows the rail on an app's page", () => {
    renderAt("/legal/nda");
    expect(screen.getByTestId("side-rail")).toBeInTheDocument();
  });

  it("keeps the rail and the footer on a loaded app's page", () => {
    renderAt("/csm/cases");
    expect(screen.getByTestId("side-rail")).toBeInTheDocument();
    expect(screen.getByTestId("footer")).toBeInTheDocument();
    expect(screen.getByTestId("page")).toBeInTheDocument();
  });
});
