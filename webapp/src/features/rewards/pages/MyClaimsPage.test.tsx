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
import { MemoryRouter } from "react-router";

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

import MyClaimsPage from "./MyClaimsPage";

const renderAt = (path = "/rewards/claims") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <MyClaimsPage />
    </MemoryRouter>,
  );

describe("MyClaimsPage", () => {
  it("keeps its h1, says the page is coming, and names the browser tab", () => {
    renderAt();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "My claims" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("This page is coming in the next update.");
    expect(document.title).toMatch(/^My claims · Rewards/);
  });

  it("says which claim was just sent, above the note that the page is coming", () => {
    renderAt("/rewards/claims?sent=RW-0012");
    const sent = screen.getByRole("status");
    expect(sent).toHaveTextContent("Claim RW-0012 sent.");
    const coming = screen.getByRole("alert");
    expect(sent.compareDocumentPosition(coming) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("accepts a claim number of more than four digits", () => {
    renderAt("/rewards/claims?sent=RW-123456");
    expect(screen.getByRole("status")).toHaveTextContent("Claim RW-123456 sent.");
  });

  it.each([
    ["no value", "/rewards/claims?sent="],
    ["no sent at all", "/rewards/claims"],
    ["something that is not a claim number", "/rewards/claims?sent=hello"],
    ["too few digits", "/rewards/claims?sent=RW-12"],
    ["a number with text after it", "/rewards/claims?sent=RW-0012%20now"],
    ["markup", "/rewards/claims?sent=%3Cb%3ERW-0012%3C%2Fb%3E"],
  ])("shows no sent line for %s", (_what, path) => {
    renderAt(path);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByText(/sent\./)).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("This page is coming in the next update.");
  });
});
