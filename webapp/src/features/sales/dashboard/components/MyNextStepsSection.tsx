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

import { Link as RouterLink } from "react-router";
import { Alert, Box, Link, Skeleton, Typography } from "@wso2/oxygen-ui";
import { isEchoBackendConfigured } from "../../meddpicc/api/useMeddpiccData";
import { isNextStepsEnabled, useMyNextSteps } from "../../nextSteps/api/useNextSteps";
import { LANE_SHORT, formatDueDate } from "../../nextSteps/util/nextStepsFormat";
import { describeError, isForbidden } from "../../util/salesError";
import { dealPath } from "../../util/salesPaths";
import { dealListSx } from "../util/dealListLayout";
import OverviewCard from "./OverviewCard";
import PreviewBadge from "@components/preview-badge/PreviewBadge";

/** How many of the person's steps the card lists; the rest are on each deal's board. */
export const MY_NEXT_STEPS_LIMIT = 8;

/**
 * The signed-in person's open next steps across their deals, soonest due first, each linking
 * to its deal's Next steps tab. Shows nothing while Next Steps is off, the Echo backend is not
 * configured, or it refuses the caller, as the other Echo sections of the Overview do.
 */
export default function MyNextStepsSection() {
  const query = useMyNextSteps();
  if (!isEchoBackendConfigured() || !isNextStepsEnabled() || isForbidden(query.error)) return null;

  if (query.error) {
    return <Alert severity="error">Your next steps did not load. {describeError(query.error)}</Alert>;
  }
  if (query.isLoading || !query.data) {
    return (
      <Skeleton variant="rectangular" height={120} sx={{ borderRadius: 1.5 }} aria-label="Loading your next steps" />
    );
  }

  const steps = query.data;
  const overdue = steps.filter((s) => s.overdue).length;
  return (
    <OverviewCard
      title="My next steps"
      action={
        <Box sx={{ display: "flex", alignItems: "center" }}>
          {steps.length > 0 && (
            <Typography variant="caption" color={overdue > 0 ? "error" : "text.secondary"} sx={{ fontWeight: 600 }}>
              {steps.length} open{overdue > 0 ? ` · ${overdue} overdue` : ""}
            </Typography>
          )}
          <PreviewBadge feature="echoNextSteps" />
        </Box>
      }
    >
      {steps.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          Nothing is waiting on you. Steps you&apos;re responsible for on any deal show here.
        </Typography>
      ) : (
        <Box component="ul" sx={dealListSx}>
          {steps.slice(0, MY_NEXT_STEPS_LIMIT).map((step) => (
            <Box component="li" key={step.id}>
              <Link
                component={RouterLink}
                to={dealPath(step.opportunityId, null, "next-steps")}
                underline="hover"
                variant="body2"
                sx={{ fontWeight: 600, overflowWrap: "anywhere" }}
              >
                {step.action}
              </Link>
              <Typography variant="caption" color="text.secondary" component="div">
                {step.accountName ?? step.opportunityName ?? step.opportunityId}
                {" · "}
                {LANE_SHORT[step.lane]}
                {" · "}
                <Box
                  component="span"
                  sx={{ color: step.overdue ? "error.main" : undefined, fontWeight: step.overdue ? 600 : undefined }}
                >
                  {step.overdue ? `Overdue, ${formatDueDate(step.dueDate)}` : formatDueDate(step.dueDate)}
                </Box>
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </OverviewCard>
  );
}
