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

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AmplifyGrant, TeamBoard } from "../api/amplifyTypes";
import { ANY_TEAM_BOARD_GRANTS, teamOptionLabel } from "../util/teamBoard";
import CelebrateTeamBoard from "./CelebrateTeamBoard";

const state = vi.hoisted(() => ({
  hasAccess: false,
  grantsAsked: [] as readonly string[],
  teamsAsked: [] as (string | undefined)[],
  groupsAsked: 0,
  // A picked team still loading: the hook keeps the previous answer as a placeholder.
  placeholderFor: undefined as string | undefined,
}));

function boardFor(team?: string): TeamBoard {
  const key = team ?? "Water/Rivers/";
  const name = key === "Land/Hills/" ? "Hills" : "Rivers";
  return {
    period: "2026-12",
    team: key,
    teamName: name,
    businessUnit: key.split("/")[0],
    headcount: 1,
    activeCount: 1,
    entries: [
      { employeeId: "e1", displayName: `${name} lead`, email: `${name.toLowerCase()}@example.com`, points: 12, teamRank: 1, houseName: null, isMe: !team },
    ],
    teamStatus: "OK",
  };
}

vi.mock("../api/useAmplifyEditorAccess", () => ({
  useAmplifyAnyGrant: (grants: readonly AmplifyGrant[]) => {
    state.grantsAsked = grants;
    return { hasAccess: state.hasAccess, isResolving: false, retry: () => undefined };
  },
}));
vi.mock("../api/useAmplifyData", () => ({
  useAmplifyTeamBoard: (team?: string) => {
    state.teamsAsked.push(team);
    if (team !== undefined && team === state.placeholderFor) {
      return {
        data: { ...boardFor(), teamStatus: "UNAVAILABLE", entries: [] },
        isPending: false,
        isError: false,
        isFetching: true,
        isPlaceholderData: true,
        refetch: () => undefined,
      };
    }
    return { data: boardFor(team), isPending: false, isError: false, isFetching: false, refetch: () => undefined };
  },
  // GET /headcount `teams`: the roster keys GET /leaderboard/team takes.
  useAmplifyDirectoryTeams: () => {
    state.groupsAsked += 1;
    return {
      isPending: false,
      isError: false,
      data: [
        { key: "Water/Rivers/", name: "Rivers", businessUnit: "Water", headcount: 1 },
        { key: "Land/Hills/", name: "Hills", businessUnit: "Land", headcount: 1 },
      ],
    };
  },
}));
vi.mock("./PersonLink", () => ({ default: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));

afterEach(() => {
  state.hasAccess = false;
  state.teamsAsked = [];
  state.groupsAsked = 0;
  state.placeholderFor = undefined;
});

describe("CelebrateTeamBoard", () => {
  it("shows an employee their own team's month, with no picker", () => {
    render(<CelebrateTeamBoard people={new Map()} />);
    expect(screen.getByRole("heading", { name: "Team leaderboard this month · Rivers" })).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Team" })).toBeNull();
    expect(state.teamsAsked.every((t) => t === undefined)).toBe(true);
    // The team list is only asked for by people who can pick.
    expect(state.groupsAsked).toBe(0);
    expect(state.grantsAsked).toEqual(["CAN_ADJUST_POINTS", "CAN_ADMIN"]);
  });

  it("lets the PO team and admins pick any team, defaulting to their own", async () => {
    state.hasAccess = true;
    render(<CelebrateTeamBoard people={new Map()} />);
    const picker = screen.getByRole("combobox", { name: "Team" });
    expect(screen.getByRole("heading", { name: "Team leaderboard this month · Rivers" })).toBeTruthy();
    fireEvent.change(picker, { target: { value: "Hil" } });
    fireEvent.click(await screen.findByRole("option", { name: "Hills (Land)" }));
    expect(screen.getByRole("heading", { name: "Team leaderboard this month · Hills" })).toBeTruthy();
    expect(state.teamsAsked.at(-1)).toBe("Land/Hills/");
    expect(screen.getByText("Hills lead")).toBeTruthy();
  });

  it("shows the picked team loading, not the previous team's status", async () => {
    state.hasAccess = true;
    state.placeholderFor = "Land/Hills/";
    render(<CelebrateTeamBoard people={new Map()} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Team" }), { target: { value: "Hil" } });
    fireEvent.click(await screen.findByRole("option", { name: "Hills (Land)" }));
    expect(screen.queryByText(/board isn't available/)).toBeNull();
    expect(screen.getByRole("combobox", { name: "Team" })).toBeTruthy();
  });

  it("names a team with its business unit", () => {
    expect(teamOptionLabel({ name: "Rivers", businessUnit: "Water" })).toBe("Rivers (Water)");
    expect(teamOptionLabel({ name: "Rivers", businessUnit: null })).toBe("Rivers");
    expect(ANY_TEAM_BOARD_GRANTS).toEqual(["CAN_ADJUST_POINTS", "CAN_ADMIN"]);
  });
});
