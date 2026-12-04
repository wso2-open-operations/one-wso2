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

import type { JSX } from "react";
import { alpha, Alert, Box, Typography } from "@wso2/oxygen-ui";
import type { RewardsCatalogActivity, RewardsLimit, RewardsMe } from "../api/rewardsTypes";
import { approverLine, limitLabel } from "../util/catalogView";
import { messageForCode } from "../util/rewardsError";
import CoinBadge from "./CoinBadge";

/** The limit in words and, once the caller's slots are known, how many are used in the year. */
function limitLine(activity: RewardsCatalogActivity, limit: RewardsLimit | undefined, year: number): string {
  const wording = limitLabel(activity);
  return limit ? `${wording} · ${limit.used} of ${limit.maxPerYear} used in ${year}` : wording;
}

interface EarnPanelProps {
  readonly activity: RewardsCatalogActivity;
  readonly me: RewardsMe;
  /** The caller's slots on this activity in `year`; undefined while unknown or when the activity has no limit. */
  readonly limit: RewardsLimit | undefined;
  /** The calendar year of the date completed, which the limit is counted in. */
  readonly year: number;
  /** Whether the form names an organizer. Only an activity that takes one cares; blank means People Operations. */
  readonly organizerNamed?: boolean;
}

/**
 * What the picked activity pays, who approves it and its yearly limit. A limit that is used up says so in a
 * warning, with the words of frontend-spec 5.5: the form does not send the claim then, and the backend would
 * refuse it.
 */
export default function EarnPanel({ activity, me, limit, year, organizerNamed = true }: EarnPanelProps): JSX.Element {
  const used = limit !== undefined && limit.used >= limit.maxPerYear;
  const reached = used
    ? messageForCode("limit_reached", { year, used: limit.used, max: limit.maxPerYear })
    : undefined;
  return (
    <Box
      sx={(theme) => ({
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
        p: 2,
        borderRadius: 1.5,
        border: 1,
        borderColor: alpha(theme.palette.primary.main, 0.3),
        bgcolor: alpha(theme.palette.primary.main, 0.06),
      })}
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Typography component="span" variant="body2">
            You&apos;ll earn
          </Typography>
          <CoinBadge coins={activity.coins} />
        </Box>
        <Box sx={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column", gap: 0.5 }}>
          <Typography variant="body2">
            <strong>Approved by:</strong> {approverLine(activity, me, organizerNamed)}
          </Typography>
          <Typography variant="body2">
            <strong>Limit:</strong> {limitLine(activity, limit, year)}
          </Typography>
        </Box>
      </Box>
      {reached ? <Alert severity="warning">{reached}</Alert> : null}
    </Box>
  );
}
