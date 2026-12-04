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
import { render, screen } from "@testing-library/react";

// PageTitle comes from PerspectiveLanding, whose visibility hook pulls @asgardeo/browser
// into the module graph; stubbed as the shell tests do.
vi.mock("@components/side-rail/usePerspectiveVisibility", () => ({
  usePerspectiveVisibility: () => ({
    resolveVisible: () => true,
    isResolving: false,
    visibleLeaves: [],
    isError: false,
    retry: () => {},
  }),
}));

import NewClaimPage from "./NewClaimPage";

describe("NewClaimPage", () => {
  it("keeps its h1, says the page is coming, and names the browser tab", () => {
    render(<NewClaimPage />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "New claim" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("This page is coming in the next update.");
    expect(document.title).toMatch(/^New claim · Rewards/);
  });
});
