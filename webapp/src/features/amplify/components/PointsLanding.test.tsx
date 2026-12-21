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
import { fireEvent, render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({
  board: {} as { data?: unknown; isPending: boolean; isError: boolean; isFetching: boolean; error: unknown; refetch: () => void },
}));
vi.mock("../api/useAmplifyData", () => ({ useAmplifyLeaderboard: () => h.board }));
vi.mock("../api/usePersonLookup", () => ({
  UNKNOWN_EMPLOYEE: "Unknown employee",
  usePersonLookup: () => (p: { email?: string }) =>
    p.email === "jane@choreolabs.test"
      ? { name: "Jane Doe", photoUrl: null, team: "Engineering", businessUnit: null, location: "Colombo" }
      : { name: "Unknown employee", photoUrl: null, team: null, businessUnit: null, location: null },
}));
vi.mock("@components/error-notice/ErrorNotice", () => ({
  default: ({ children, onRetry }: { children: unknown; onRetry: () => void }) => (
    <div role="alert">
      {children as string}
      <button onClick={onRetry}>Retry</button>
    </div>
  ),
}));

import PointsLanding from "./PointsLanding";

const ok = (company: unknown[]) => ({
  data: { topN: 10, company, me: {}, teamStatus: "OK" },
  isPending: false,
  isError: false,
  isFetching: false,
  error: null,
  refetch: vi.fn(),
});

beforeEach(() => {
  h.board = ok([
    { employeeId: "e-9", displayName: "Jane Doe", email: "jane@choreolabs.test", points: 1240, rank: 1 },
    { employeeId: "e-4", displayName: "Sam Silva", email: "sam@choreolabs.test", points: 85, rank: 2 },
  ]);
});

describe("PointsLanding", () => {
  it("lists the top amplifiers with rank, name, team and points, and opens one on click", () => {
    const onPick = vi.fn();
    render(<PointsLanding onPick={onPick} />);
    const jane = screen.getByRole("button", { name: "Open Jane Doe's points" });
    expect(jane.textContent).toContain("1");
    expect(jane.textContent).toContain("Engineering · Colombo");
    expect(jane.textContent).toContain("1,240 pts");
    fireEvent.click(jane);
    expect(onPick).toHaveBeenCalledWith({ employeeId: "e-9", displayName: "Jane Doe", email: "jane@choreolabs.test" });
  });

  it("falls back to the leaderboard's name and the email for someone not in the directory", () => {
    render(<PointsLanding onPick={vi.fn()} />);
    const sam = screen.getByRole("button", { name: "Open Sam Silva's points" });
    expect(sam.textContent).toContain("sam@choreolabs.test");
  });

  it("says so when no one has points yet", () => {
    h.board = ok([]);
    render(<PointsLanding onPick={vi.fn()} />);
    expect(screen.getByText("No one has earned points yet.")).toBeTruthy();
  });

  it("offers a retry when the leaderboard fails", () => {
    h.board = { data: undefined, isPending: false, isError: true, isFetching: false, error: new Error("x"), refetch: vi.fn() };
    render(<PointsLanding onPick={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toContain("Couldn't load the top amplifiers.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(h.board.refetch).toHaveBeenCalled();
  });

  it("explains what can be fixed here", () => {
    render(<PointsLanding onPick={vi.fn()} />);
    for (const title of ["Reverse an activity", "Add or remove points", "Clear what needs action"]) {
      expect(screen.getByText(title)).toBeTruthy();
    }
  });
});
