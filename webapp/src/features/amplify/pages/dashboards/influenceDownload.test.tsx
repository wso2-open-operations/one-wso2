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
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

const h = vi.hoisted(() => ({
  canExport: true,
  exportCsv: vi.fn(),
  saveFile: vi.fn(),
}));

const board = {
  days: 30,
  asOf: "2026-12-17T04:00:00Z",
  newUsers: 12,
  answered: 10,
  skipped: 1,
  namedColleague: 4,
  channels: [{ channel: "COLLEAGUE", count: 4, pct: 40 }],
  influencers: [{ employeeId: "e-1", displayName: "Jordan Lee", team: "Marketing", namedBy: 3, shares: 7 }],
};

vi.mock("../../api/useAmplifyDashboards", () => ({
  useDashboardInfluence: () => ({ data: board, isPending: false, isError: false, isFetching: false, error: null, refetch: vi.fn() }),
  useInfluenceExport: () => h.exportCsv,
}));
vi.mock("../../api/useAmplifyEditorAccess", () => ({
  useAmplifyGrant: () => ({ hasAccess: h.canExport, isResolving: false, retry: vi.fn() }),
}));
vi.mock("../../util/saveFile", () => ({ saveFile: h.saveFile }));
vi.mock("../../components/AmplifyShell", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));

import InfluencePage, { INFLUENCE_TOP_NOTE, influenceFileName } from "./InfluenceBoard";

describe("Influence: Download CSV", () => {
  beforeEach(() => {
    h.canExport = true;
    h.exportCsv.mockReset();
    h.saveFile.mockReset();
  });

  it("names the file after the period and the board's date", () => {
    expect(influenceFileName(30, "2026-12-17T04:00:00Z")).toBe("amplify-influence-30d-2026-12-17.csv");
  });

  it("downloads every influencer for the board's period, for CAN_EXPORT", async () => {
    const blob = new Blob(["rank,name,email,named_by,their_shares\r\n"], { type: "text/csv" });
    h.exportCsv.mockResolvedValue(blob);
    render(<InfluencePage />);
    expect(screen.getByText(new RegExp(INFLUENCE_TOP_NOTE.replace(/[.;]/g, ".")))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => expect(h.saveFile).toHaveBeenCalledWith(blob, "amplify-influence-30d-2026-12-17.csv"));
    expect(h.exportCsv).toHaveBeenCalledWith(30);
  });

  it("offers no download, and no note about it, without CAN_EXPORT", () => {
    h.canExport = false;
    render(<InfluencePage />);
    expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
    expect(screen.queryByText(/Download CSV has everyone/)).toBeNull();
    expect(screen.getByText("Jordan Lee")).toBeTruthy();
  });

  it("says why a download failed and lets the person try again", async () => {
    h.exportCsv.mockRejectedValue(new Error("network down"));
    render(<InfluencePage />);
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(h.saveFile).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Download CSV" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
