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

import { useMemo, useState } from "react";
import { Autocomplete, Box, Skeleton, TextField } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useAmplifyDirectoryTeams, useAmplifyTeamBoard } from "../api/useAmplifyData";
import { useAmplifyAnyGrant } from "../api/useAmplifyEditorAccess";
import type { PeopleByEmail } from "../api/useAmplifyPeople";
import { ANY_TEAM_BOARD_GRANTS, teamOptionLabel } from "../util/teamBoard";
import { TeamLeaderboardPanel } from "./LeaderboardPanels";

/**
 * The PO team's and admins' team picker: every team in the people directory (GET /headcount `teams`, the same roster
 * keys GET /leaderboard/team takes), by name, searchable.
 * Clearing it goes back to the viewer's own team.
 */
function TeamPicker({ value, onChange }: { value?: string; onChange: (team?: string) => void }) {
  const groups = useAmplifyDirectoryTeams();
  const options = useMemo(
    () => [...(groups.data ?? [])].sort((a, b) => teamOptionLabel(a).localeCompare(teamOptionLabel(b))),
    [groups.data],
  );
  const selected = options.find((t) => t.key === value) ?? null;
  return (
    <Box sx={{ mb: 2, maxWidth: 420 }}>
      <Autocomplete
        size="small"
        options={options}
        value={selected}
        loading={groups.isPending}
        getOptionLabel={teamOptionLabel}
        isOptionEqualToValue={(a, b) => a.key === b.key}
        onChange={(_e, team) => onChange(team?.key)}
        noOptionsText={groups.isError ? "Couldn't load the teams" : "No teams"}
        renderInput={(params) => <TextField {...params} label="Team" placeholder="My team (search to pick another)" />}
      />
    </Box>
  );
}

/**
 * Celebrate's team leaderboard for this month. Everyone sees their own team; the PO team and admins also get a team
 * picker to see any team's current month (amplify-api checks the grant again and audits each read of another team).
 */
export default function CelebrateTeamBoard({ people }: { people: PeopleByEmail }) {
  const canPickAnyTeam = useAmplifyAnyGrant(ANY_TEAM_BOARD_GRANTS).hasAccess;
  const [team, setTeam] = useState<string | undefined>(undefined);
  const picked = canPickAnyTeam ? team : undefined;
  const board = useAmplifyTeamBoard(picked);
  const picker = canPickAnyTeam ? <TeamPicker value={picked} onChange={setTeam} /> : undefined;

  if (board.isPending) return <Skeleton variant="rounded" height={220} />;
  // While a newly picked team loads, the previous team's answer is only a placeholder: never show its status.
  if (board.isPlaceholderData) {
    return (
      <>
        {picker}
        <Skeleton variant="rounded" height={220} />
      </>
    );
  }
  if (board.isError) {
    return (
      <>
        {picker}
        <ErrorNotice error={board.error} onRetry={() => void board.refetch()} retrying={board.isFetching}>
          Couldn&apos;t load the team leaderboard.
        </ErrorNotice>
      </>
    );
  }
  return <TeamLeaderboardPanel board={board.data} people={people} picker={picker} isMine={picked === undefined} />;
}
