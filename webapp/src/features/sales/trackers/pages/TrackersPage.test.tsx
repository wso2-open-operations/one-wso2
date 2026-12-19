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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import type { ReactNode } from "react";
import type { Tracker, TrackerCalls, TrackerList } from "../types";

const tracker = (over: Partial<Tracker>): Tracker => ({
  id: 1,
  name: "Kong",
  type: "COMPETITOR",
  active: true,
  keywords: ["Kong"],
  exclusions: ["Hong Kong"],
  canEdit: true,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  ...over,
});

const state: { list: TrackerList; calls: TrackerCalls } = {
  list: { trackers: [], canManage: true },
  calls: { tracker: tracker({}), count: 0, coveredSince: null, calls: [] },
};
const update = vi.fn(async () => tracker({}));

vi.mock("../../components/SalesShell", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("../../api/useSalesData", () => ({ isSalesBackendConfigured: () => true }));
vi.mock("../../echoCalls/api/useEchoCalls", () => ({
  useCallFilterOptions: () => ({ data: { owners: [], regions: [] } }),
}));
vi.mock("../api/useTrackers", () => ({
  useTrackerList: () => ({ data: state.list, isLoading: false, error: null, refetch: vi.fn() }),
  useTrackerCalls: () => ({ data: state.calls, isLoading: false, error: null }),
  useUpdateTracker: () => ({ mutateAsync: update, isPending: false }),
  useDeleteTracker: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateTracker: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import TrackersPage from "./TrackersPage";

const renderPage = () =>
  render(
    <MemoryRouter>
      <TrackersPage />
    </MemoryRouter>,
  );

beforeEach(() => {
  update.mockClear();
  state.list = { trackers: [tracker({}), tracker({ id: 2, name: "Pricing", type: "TOPIC", keywords: ["pricing"], exclusions: [] })], canManage: true };
  state.calls = { tracker: tracker({}), count: 0, coveredSince: "2026-11-03T12:00:00Z", calls: [] };
});

describe("TrackersPage", () => {
  it("lists the trackers in one list, with no team or private split", () => {
    renderPage();
    expect(screen.getByRole("region", { name: "Trackers" })).toBeInTheDocument();
    expect(screen.queryByText(/My trackers/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Team trackers/)).not.toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Trackers" })).getByText("Pricing")).toBeInTheDocument();
  });

  it("shows what the tracker ignores and how far back it covers", () => {
    renderPage();
    expect(screen.getByText(/Ignored when part of “Hong Kong”/)).toBeInTheDocument();
    expect(screen.getByText(/Covers calls since 03\/11\/2026/)).toBeInTheDocument();
  });

  it("offers New, Edit, Switch off and Delete to an admin only", async () => {
    renderPage();
    expect(screen.getByRole("button", { name: "New" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Switch off" }));
    expect(update).toHaveBeenCalledWith({ id: 1, change: { active: false } });
  });

  it("hides the controls from everyone else", () => {
    state.list = { trackers: [tracker({ canEdit: false })], canManage: false };
    renderPage();
    expect(screen.queryByRole("button", { name: "New" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
  });

  it("asks for exclusions in the edit dialog", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Ignore when part of")).toHaveValue("Hong Kong");
  });
});
