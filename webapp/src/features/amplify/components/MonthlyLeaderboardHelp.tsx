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

import { IconButton, Tooltip } from "@wso2/oxygen-ui";
import { CircleHelpIcon } from "@wso2/oxygen-ui-icons-react";
import { isAmplifyPhase3Enabled } from "../util/phase3";

/**
 * The monthly rule, as amplify-api applies it (ADR-037): the board sums each person's points from the 1st 00:00 UTC
 * to the next 1st, so it starts from zero every month.
 */
export const MONTHLY_LEADERBOARD_NOTE =
  "This leaderboard starts again from zero on the 1st of every month (00:00 UTC). Points count only on the board for " +
  "the month you earned them; they don't carry over to next month's leaderboard.";

/**
 * Coins follow the month too (shown only where Coins are on; amplify-api V043): a month whose points reach the
 * Coins target converts in full on the conversion day of the next month; below it nothing converts, and nothing
 * carries over. The target and the date are on My points & Coins (they are admin settings).
 */
export const MONTHLY_LEADERBOARD_COINS_NOTE =
  "Coins work by the month too: when your points for a month reach the monthly Coins target, all of that month's " +
  "points become Coins early the next month. Below the target, that month's points don't become Coins, and nothing " +
  "carries over to the next month. See My points & Coins for the target and your progress.";

/** The leaderboard's "?" help: the note on hover, keyboard focus and tap; screen readers read it as the description. */
export default function MonthlyLeaderboardHelp() {
  const note = isAmplifyPhase3Enabled()
    ? `${MONTHLY_LEADERBOARD_NOTE} ${MONTHLY_LEADERBOARD_COINS_NOTE}`
    : MONTHLY_LEADERBOARD_NOTE;
  return (
    <Tooltip title={note} describeChild arrow placement="top" enterTouchDelay={0} leaveTouchDelay={8000}>
      <IconButton size="small" aria-label="How the monthly leaderboard works" sx={{ color: "text.secondary" }}>
        <CircleHelpIcon size={16} aria-hidden="true" />
      </IconButton>
    </Tooltip>
  );
}
