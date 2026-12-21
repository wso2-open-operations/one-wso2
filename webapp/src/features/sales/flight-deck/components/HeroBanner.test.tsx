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
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { HomeBanner } from "../layout/homeLayout";
import HeroBanner from "./HeroBanner";

const external: HomeBanner = { visible: true, text: "PQC is here", tag: "New", linkLabel: "See how", kind: "external", url: "https://example.com/pqc?x=1" };

describe("the hero banner", () => {
  it("shows the tag and message, and a link that opens in a new tab without giving the page away", () => {
    render(<HeroBanner banner={external} />);
    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByText("PQC is here")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /See how/ });
    expect(link).toHaveAttribute("href", "https://example.com/pqc?x=1");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("uses standard words for the link when none were given", () => {
    render(<HeroBanner banner={{ ...external, linkLabel: undefined }} />);
    expect(screen.getByRole("link", { name: /Learn more/ })).toBeInTheDocument();
  });

  it("opens a Flight Deck page through its Flight Deck address, and a content through its own link", () => {
    const { unmount } = render(<HeroBanner banner={{ visible: true, text: "Page", kind: "page", pagePath: "/products/api" }} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/sales/flight-deck/library/page?path=%2Fproducts%2Fapi");
    unmount();
    render(<HeroBanner banner={{ visible: true, text: "Content", kind: "material", material: { contentId: 4, title: "Deck", link: "https://example.com/deck", type: "pdf" } }} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "https://example.com/deck");
  });

  it("shows nothing when it is switched off, when what it opens is gone, or when it has nothing to open", () => {
    const { container, rerender } = render(<HeroBanner banner={{ ...external, visible: false }} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<HeroBanner banner={{ ...external, available: false }} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<HeroBanner banner={{ visible: true, text: "No target", kind: "page" }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
