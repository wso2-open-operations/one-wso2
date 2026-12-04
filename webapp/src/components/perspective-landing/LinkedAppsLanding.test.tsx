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

import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { MemoryRouter } from "react-router";
import LinkedAppsLanding from "./LinkedAppsLanding";

// The person's token groups.
const identity = vi.hoisted(() => ({
  current: { ready: true, groups: [] as string[], error: undefined as string | undefined, retry: () => undefined },
}));
vi.mock("@hooks/useAsgardeoGroups", () => ({ useAsgardeoGroups: () => identity.current }));

describe("LinkedAppsLanding", () => {
  beforeEach(() => {
    identity.current = { ready: true, groups: [], error: undefined, retry: () => undefined };
  });

  it("lists the perspective's configured apps, each opening in a new tab", () => {
    render(
      <LinkedAppsLanding
        perspective="customer-success"
        urls={{ "cs-tools": "https://cs-tools.example", explorecs: "https://explorecs.example", netsuite: "https://ns.example" }}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Customer Success" })).toBeInTheDocument();
    const links = within(screen.getByRole("list")).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["https://explorecs.example", "https://cs-tools.example"]);
    for (const link of links) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(link).toHaveTextContent("(opens in a new tab)");
    }
    expect(links[1]).toHaveTextContent("CS Tools");
  });

  it("routes to an app loaded inside One WSO2 and marks only the others as opening a new tab", () => {
    render(
      <MemoryRouter>
        <LinkedAppsLanding
          perspective="customer-success"
          urls={{ csm: "https://csm.example", explorecs: "https://explorecs.example" }}
          paths={{ csm: "/csm" }}
        />
      </MemoryRouter>,
    );

    const [csm, explore] = within(screen.getByRole("list")).getAllByRole("link");
    expect(csm).toHaveTextContent("CSM Portal");
    expect(csm).toHaveAttribute("href", "/csm");
    expect(csm).not.toHaveAttribute("target");
    expect(csm).not.toHaveTextContent("(opens in a new tab)");
    expect(explore).toHaveAttribute("href", "https://explorecs.example");
    expect(explore).toHaveAttribute("target", "_blank");
    expect(screen.getByText(/marked with an arrow/)).toBeInTheDocument();
  });

  it("lists an app loaded inside One WSO2 even when it has no address", () => {
    render(
      <MemoryRouter>
        <LinkedAppsLanding perspective="customer-success" urls={{}} paths={{ csm: "/csm" }} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", "/csm");
  });

  it("marks an app reachable only on the VPN", () => {
    render(<LinkedAppsLanding perspective="infra" urls={{ "guest-wifi": "https://wifi.example" }} />);
    expect(screen.getByRole("link")).toHaveTextContent("Guest WiFi (VPN)");
  });

  it("says there is nothing here when none of its apps is configured", () => {
    render(
      <MemoryRouter>
        <LinkedAppsLanding perspective="customer-success" urls={{}} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Customer Success" })).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("lists an app restricted to some groups only for their members", () => {
    const urls = { "cs-tools": "https://cs-tools.example", explorecs: "https://explorecs.example" };
    const groups = { explorecs: ["cs-team"] };
    identity.current = { ...identity.current, groups: ["everyone"] };
    const { unmount } = render(<LinkedAppsLanding perspective="customer-success" urls={urls} groups={groups} />);
    expect(within(screen.getByRole("list")).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "https://cs-tools.example",
    ]);
    unmount();

    identity.current = { ...identity.current, groups: ["everyone", "cs-team"] };
    render(<LinkedAppsLanding perspective="customer-success" urls={urls} groups={groups} />);
    expect(within(screen.getByRole("list")).getAllByRole("link")).toHaveLength(2);
  });

  it("does not say there is nothing here while the groups are still being read", () => {
    identity.current = { ...identity.current, ready: false };
    render(
      <MemoryRouter>
        <LinkedAppsLanding
          perspective="customer-success"
          urls={{ explorecs: "https://explorecs.example" }}
          groups={{ explorecs: ["cs-team"] }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Customer Success" })).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.queryByText(/nothing/i)).not.toBeInTheDocument();
  });
});
