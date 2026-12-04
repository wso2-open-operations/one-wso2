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

import { useState } from "react";
import {
  Box,
  Button,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { HttpError } from "@api/http";
import type { PastLeaderboard } from "../api/amplifyTypes";
import { useAmplifyPeople, type PeopleByEmail } from "../api/useAmplifyPeople";
import { usePastLeaderboard } from "../api/usePastLeaderboard";
import { nameOrUnknown } from "../api/usePersonLookup";
import AmplifyShell, { AmplifyPanel } from "../components/AmplifyShell";
import { BoardState, MedalRank } from "../components/DashboardParts";
import TopAmplifiersPodium from "../components/TopAmplifiersPodium";
import { describeAmplifyError } from "../util/amplifyError";
import { closedMonths, monthTitle, pastLeaderboardCsv } from "../util/pastLeaderboard";

/** The directory's name for the person when it has them, the board's name otherwise. */
function nameOf(entry: { displayName: string; email: string | null }, people: PeopleByEmail): string {
  const person = entry.email ? people.get(entry.email.toLowerCase()) : undefined;
  return nameOrUnknown(person?.name, entry.displayName);
}

/** Saves text as a file through a temporary link. */
function saveText(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** The podium and the full ranked list for one closed month. */
export function PastLeaderboardBoard({ board, people }: { board: PastLeaderboard; people: PeopleByEmail }) {
  const title = monthTitle(board.month);
  const count = `${board.people.toLocaleString()} ${board.people === 1 ? "person" : "people"}`;
  return (
    <>
      <AmplifyPanel
        title={`Top amplifiers · ${title}`}
        action={
          <Button
            variant="outlined"
            size="small"
            disabled={board.entries.length === 0}
            onClick={() => saveText(pastLeaderboardCsv(board), `amplify-leaderboard-${board.month}.csv`)}
          >
            Download CSV
          </Button>
        }
      >
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          {`${title} · final · ${count}`}
        </Typography>
        {board.entries.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Nobody earned points in {title}.
          </Typography>
        ) : (
          <TopAmplifiersPodium
            amplifiers={board.entries.slice(0, 3).map((e) => {
              const person = e.email ? people.get(e.email.toLowerCase()) : undefined;
              return {
                name: nameOf(e, people),
                points: e.points,
                reachedAt: e.reachedAt,
                avatarUrl: person?.photoUrl ?? undefined,
              };
            })}
          />
        )}
      </AmplifyPanel>
      {board.entries.length > 0 && (
        <AmplifyPanel title="Full ranking">
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small" aria-label={`${title} ranking`}>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: 72 }}>Rank</TableCell>
                  <TableCell>Name</TableCell>
                  <TableCell align="right">Points</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {board.entries.map((e, i) => (
                  <TableRow key={`${e.rank}-${e.email ?? e.displayName}-${i}`}>
                    <TableCell>
                      <MedalRank rank={e.rank} />
                    </TableCell>
                    <TableCell>{nameOf(e, people)}</TableCell>
                    <TableCell align="right">{e.points.toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </AmplifyPanel>
      )}
    </>
  );
}

/**
 * Past Leaderboards (CAN_ADMIN): a closed month's final company board, the same podium as Celebrate so it can be
 * screenshotted, the full ranking below and a CSV of it. Last month is shown first; nothing before October 2026.
 */
export default function PastLeaderboardPage() {
  const months = closedMonths();
  const [month, setMonth] = useState<string | undefined>(months[0]);
  const q = usePastLeaderboard(month);
  const people = useAmplifyPeople();
  const invalidMonth = q.error instanceof HttpError && q.error.status === 400;

  return (
    <AmplifyShell
      title="Past Leaderboards"
      subtitle="The final company board of a month that has ended, as it stood at the end of that month (UTC)."
    >
      {month === undefined ? (
        <Typography variant="body2" color="text.secondary">
          No month has ended since Amplify started.
        </Typography>
      ) : (
        <>
          <TextField
            select
            label="Month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            size="small"
            sx={{ minWidth: 220, mb: 3 }}
          >
            {months.map((m) => (
              <MenuItem key={m} value={m}>
                {monthTitle(m)}
              </MenuItem>
            ))}
          </TextField>
          {invalidMonth ? (
            <ErrorNotice severity="info">{describeAmplifyError(q.error)}</ErrorNotice>
          ) : (
            <BoardState queries={[q]}>{q.data && <PastLeaderboardBoard board={q.data} people={people} />}</BoardState>
          )}
        </>
      )}
    </AmplifyShell>
  );
}
