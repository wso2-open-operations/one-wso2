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

// The review queue's link to one list: `?submission=<id>` opens that list (the reviewers'
// email links there), opening a list from the queue puts it in the URL, and Back
// returns to the queue and takes it out again.

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import type { ReactNode } from "react";

vi.mock("../../components/MarketingOpsShell", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@constants/marketingOpsApps", () => ({ MARKETING_OPS_EYEBROW: { events: {} } }));
vi.mock("../components/LeadImport", () => ({ default: () => null }));
vi.mock("../components/MySubmissions", () => ({ default: () => null }));
vi.mock("../components/SubmissionWorkspace", () => ({ default: () => null }));
vi.mock("../components/Review", () => ({
  ReviewQueue: ({ onOpen }: { onOpen: (id: string) => void }) => (
    <button onClick={() => onOpen("sub-2")}>Queue</button>
  ),
  ReviewDetail: ({ id, onBack }: { id: string; onBack: () => void }) => (
    <button onClick={onBack}>Detail {id}</button>
  ),
}));

import { EventsReviewPage } from "./EventsPages";

function Search() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

const renderAt = (...urls: string[]) =>
  render(
    <MemoryRouter initialEntries={urls} initialIndex={urls.length - 1}>
      <EventsReviewPage />
      <Search />
    </MemoryRouter>,
  );

describe("review queue link to one list", () => {
  it("opens the list named in the link", () => {
    renderAt("/marketing-ops/events/review?submission=sub-1");
    expect(screen.getByRole("button", { name: "Detail sub-1" })).toBeInTheDocument();
  });

  it("shows the queue without one", () => {
    renderAt("/marketing-ops/events/review");
    expect(screen.getByRole("button", { name: "Queue" })).toBeInTheDocument();
  });

  it("puts a list opened from the queue in the URL, and Back steps back to the queue", () => {
    renderAt("/marketing-ops/events/review?view=all");
    fireEvent.click(screen.getByRole("button", { name: "Queue" }));
    expect(screen.getByRole("button", { name: "Detail sub-2" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("?view=all&submission=sub-2");

    fireEvent.click(screen.getByRole("button", { name: "Detail sub-2" }));
    expect(screen.getByRole("button", { name: "Queue" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/^\/marketing-ops\/events\/review\?view=all$/);
  });

  it("replaces a list opened from a link with the queue, rather than leaving the page", () => {
    renderAt("/elsewhere", "/marketing-ops/events/review?submission=sub-1");
    fireEvent.click(screen.getByRole("button", { name: "Detail sub-1" }));
    expect(screen.getByRole("button", { name: "Queue" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/^\/marketing-ops\/events\/review$/);
  });
});
