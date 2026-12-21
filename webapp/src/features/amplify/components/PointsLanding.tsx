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

import type { ReactNode } from "react";
import { Avatar, Box, ButtonBase, Skeleton, Typography } from "@wso2/oxygen-ui";
import { CircleAlertIcon, PlusIcon, Undo2Icon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import type { AmplifyPersonMatch } from "../api/amplifyTypes";
import { useAmplifyLeaderboard } from "../api/useAmplifyData";
import { UNKNOWN_EMPLOYEE, usePersonLookup } from "../api/usePersonLookup";
import { initialsOf, num } from "../util/dashboardFormat";
import { AMPLIFY_RADIUS } from "../util/radius";

/** The three things a PO does on Points & corrections, shown before a person is picked. */
const FIX_TIPS: readonly { title: string; text: string; icon: ReactNode }[] = [
  {
    title: "Reverse an activity",
    text: "A post deleted from LinkedIn, or counted twice? Open the person and press Reverse on that row.",
    icon: <Undo2Icon size={20} aria-hidden />,
  },
  {
    title: "Add or remove points",
    text: "An event bonus, or a mistake to fix. Every change needs a reason, and the person sees it.",
    icon: <PlusIcon size={20} aria-hidden />,
  },
  {
    title: "Clear what needs action",
    text: "Points Amplify couldn't check wait in Action required before they become Coins.",
    icon: <CircleAlertIcon size={20} aria-hidden />,
  },
];

const cardSx = { border: "1px solid", borderColor: "divider", borderRadius: AMPLIFY_RADIUS, p: 2.5, minWidth: 0 } as const;

/**
 * Points & corrections before a person is picked: the top amplifiers (GET /leaderboard, all time), each one click
 * from their points, and what the PO team can fix here.
 */
export default function PointsLanding({ onPick }: { onPick: (p: AmplifyPersonMatch) => void }) {
  return (
    <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 3fr) minmax(0, 2fr)" } }}>
      <TopAmplifiers onPick={onPick} />
      <Box component="section" aria-label="What you can fix here" sx={cardSx}>
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: 16, mb: 1.5 }}>
          What you can fix here
        </Typography>
        <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 2 }}>
          {FIX_TIPS.map((t) => (
            <Box component="li" key={t.title} sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
              <Box
                sx={{
                  color: "primary.main",
                  bgcolor: "action.hover",
                  borderRadius: "50%",
                  width: 36,
                  height: 36,
                  display: "grid",
                  placeItems: "center",
                  flexShrink: 0,
                }}
              >
                {t.icon}
              </Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {t.title}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {t.text}
                </Typography>
              </Box>
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}

function TopAmplifiers({ onPick }: { onPick: (p: AmplifyPersonMatch) => void }) {
  const board = useAmplifyLeaderboard();
  const lookup = usePersonLookup();
  const entries = board.data?.company ?? [];

  return (
    <Box component="section" aria-label="Top amplifiers" sx={cardSx}>
      <Typography component="h2" sx={{ fontWeight: 700, fontSize: 16 }}>
        Top amplifiers
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Most points of all time. Pick someone to see and correct their points, or search above for anyone else.
      </Typography>
      {board.isPending ? (
        <Skeleton variant="rounded" height={240} />
      ) : board.isError ? (
        <ErrorNotice error={board.error} onRetry={() => void board.refetch()} retrying={board.isFetching}>
          Couldn&apos;t load the top amplifiers.
        </ErrorNotice>
      ) : entries.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No one has earned points yet.
        </Typography>
      ) : (
        <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
          {entries.map((e) => {
            const who = lookup({ employeeId: e.employeeId, email: e.email, displayName: e.displayName });
            const name = who.name !== UNKNOWN_EMPLOYEE ? who.name : e.displayName || e.email;
            const where = [who.team, who.location].filter(Boolean).join(" · ");
            return (
              <Box component="li" key={e.employeeId}>
                <ButtonBase
                  onClick={() => onPick({ employeeId: e.employeeId, displayName: e.displayName, email: e.email })}
                  aria-label={`Open ${name}'s points`}
                  sx={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    px: 1,
                    py: 1,
                    borderRadius: 1.5,
                    textAlign: "left",
                    "&:hover": { bgcolor: "action.hover" },
                    "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main" },
                  }}
                >
                  <Typography variant="body2" color="text.secondary" sx={{ width: 24, textAlign: "right", flexShrink: 0 }}>
                    {e.rank}
                  </Typography>
                  <Avatar src={who.photoUrl ?? undefined} alt="" sx={{ width: 36, height: 36, fontSize: 14 }}>
                    {initialsOf(name)}
                  </Avatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                      {name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap component="div">
                      {where || e.email}
                    </Typography>
                  </Box>
                  <Typography variant="body2" sx={{ fontWeight: 700, flexShrink: 0 }}>
                    {num(e.points)} pts
                  </Typography>
                </ButtonBase>
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}
