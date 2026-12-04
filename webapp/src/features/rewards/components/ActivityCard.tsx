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

import type { JSX, ReactNode } from "react";
import { Link as RouterLink } from "react-router";
import { alpha, Box, Button, Card, CardContent, Typography } from "@wso2/oxygen-ui";
import { CalendarIcon, RefreshCwIcon, UserCheckIcon } from "@wso2/oxygen-ui-icons-react";
import type { RewardsCatalogActivity } from "../api/rewardsTypes";
import { rewardsPaths } from "../rewardsPaths";
import { approverLabel, limitLabel } from "../util/catalogView";
import CoinBadge from "./CoinBadge";

interface ActivityCardProps {
  readonly activity: RewardsCatalogActivity;
  /** Where the activity sits, such as "Learning › Certifications". */
  readonly path: string;
}

/** One small fact about an activity: an icon and a few words. `info` marks the one that is not a rule. */
function Fact({ icon, children, info = false }: { icon: ReactNode; children: string; info?: boolean }): JSX.Element {
  return (
    <Typography
      component="span"
      variant="caption"
      sx={(theme) => ({
        display: "inline-flex",
        alignItems: "center",
        gap: 0.75,
        px: 1.25,
        py: 0.5,
        borderRadius: 1,
        fontWeight: 500,
        color: "text.primary",
        bgcolor: info ? alpha(theme.palette.info.main, 0.12) : theme.palette.action.hover,
      })}
    >
      {icon}
      {children}
    </Typography>
  );
}

/**
 * An activity on the shelf: where it sits, its name, its yearly limit, who approves it, what it pays, and a
 * Claim this link to the form. An automatic activity says it is added automatically and has no link.
 */
export default function ActivityCard({ activity, path }: ActivityCardProps): JSX.Element {
  const headingId = `rewards-activity-${activity.id}`;
  return (
    <Card component="article" variant="outlined" aria-labelledby={headingId} sx={{ borderRadius: 1.5 }}>
      <CardContent sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
        <Box sx={{ flex: "999 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
          <Typography variant="caption" color="text.secondary">
            {path}
          </Typography>
          <Typography id={headingId} component="h3" variant="subtitle1" sx={{ fontWeight: 600, lineHeight: 1.4 }}>
            {activity.name}
          </Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
            <Fact icon={<CalendarIcon size={13} aria-hidden="true" />}>{limitLabel(activity)}</Fact>
            <Fact
              info={activity.automatic}
              icon={
                activity.automatic ? (
                  <RefreshCwIcon size={13} aria-hidden="true" />
                ) : (
                  <UserCheckIcon size={13} aria-hidden="true" />
                )
              }
            >
              {approverLabel(activity)}
            </Fact>
          </Box>
          {activity.hint ? (
            <Typography variant="body2" color="text.secondary">
              {activity.hint}
            </Typography>
          ) : null}
        </Box>
        <Box
          sx={{
            flex: "1 1 200px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 1.5,
          }}
        >
          <CoinBadge coins={activity.coins} />
          {activity.automatic ? null : (
            <Button
              component={RouterLink}
              to={rewardsPaths.newClaim(activity.id)}
              variant="outlined"
              // The link says what it does; the description says for which activity, so a list of them tells apart.
              aria-describedby={headingId}
            >
              Claim this
            </Button>
          )}
        </Box>
      </CardContent>
    </Card>
  );
}
