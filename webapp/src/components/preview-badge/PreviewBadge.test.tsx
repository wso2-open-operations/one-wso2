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
import { afterEach, describe, expect, it } from "vitest";
import type { PreviewFeatureValue } from "@config/previewFeatures";
import { setSalesPreviewMembership } from "@config/salesPreview";
import PreviewBadge from "./PreviewBadge";
import { PREVIEW_BADGE } from "./salesPreviewBadge";
import { SALES_PREVIEW_SURFACES, salesPreviewRailBadges } from "./salesPreviewSurfaces";

const original = window.config;
const member = { sub: "user-1", member: true };
const outsider = { sub: "user-1", member: false };

function configure(flags: Record<string, PreviewFeatureValue>) {
  window.config = { ...(original ?? {}), ONE_WSO2_PREVIEW_FEATURES: flags } as Window["config"];
}

afterEach(() => {
  window.config = original;
  setSalesPreviewMembership(null);
});

describe("PreviewBadge", () => {
  it("says Preview, and why, to a member when the feature is set to \"preview\"", () => {
    configure({ salesDashboard: "preview" });
    setSalesPreviewMembership(member);
    render(<PreviewBadge feature="salesDashboard" />);
    expect(screen.getByText("Preview")).toBeInTheDocument();
    expect(screen.getByText(PREVIEW_BADGE.reason!)).toBeInTheDocument();
  });

  it("renders nothing when the feature is on for everyone", () => {
    configure({ salesDashboard: true });
    setSalesPreviewMembership(member);
    const { container } = render(<PreviewBadge feature="salesDashboard" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for a non-member, or while the membership is unknown", () => {
    configure({ salesDashboard: "preview" });
    setSalesPreviewMembership(outsider);
    const { container, rerender } = render(<PreviewBadge feature="salesDashboard" />);
    expect(container).toBeEmptyDOMElement();
    act(() => setSalesPreviewMembership(null));
    rerender(<PreviewBadge feature="salesDashboard" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("appears once the membership is known", () => {
    configure({ flightDeck: "preview" });
    render(<PreviewBadge feature="flightDeck" />);
    expect(screen.queryByText("Preview")).toBeNull();
    act(() => setSalesPreviewMembership(member));
    expect(screen.getByText("Preview")).toBeInTheDocument();
  });

  it("renders nothing on a feature outside Sales", () => {
    configure({ amplify: "preview" });
    setSalesPreviewMembership(member);
    const { container } = render(<PreviewBadge feature="amplify" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("is drawn in the neutral info tone", () => {
    expect(PREVIEW_BADGE.tone).toBe("info");
  });
});

describe("salesPreviewRailBadges", () => {
  it("badges every rail row and tab of a feature a member sees as a preview", () => {
    configure({ flightDeck: "preview", echoNextSteps: "preview", salesDashboard: true });
    const badges = salesPreviewRailBadges(member);
    const expected = [...SALES_PREVIEW_SURFACES.flightDeck.railIds, ...SALES_PREVIEW_SURFACES.echoNextSteps.tabIds];
    expect(Object.keys(badges).sort()).toEqual([...expected].sort());
    for (const id of expected) expect(badges[id]).toBe(PREVIEW_BADGE);
  });

  it("badges nothing for a non-member, while unknown, or for a feature on for everyone", () => {
    configure({ flightDeck: "preview", salesDashboard: true });
    expect(salesPreviewRailBadges(outsider)).toEqual({});
    expect(salesPreviewRailBadges(null)).toEqual({});
    configure({ flightDeck: true });
    expect(salesPreviewRailBadges(member)).toEqual({});
  });
});
