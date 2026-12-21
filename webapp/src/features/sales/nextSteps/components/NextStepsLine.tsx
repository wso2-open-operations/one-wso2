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

import { Box, Typography } from "@wso2/oxygen-ui";
import type { DealNextStepsSummary, NextStepLaneSummary } from "../types";
import { LANE_SHORT, personName } from "../util/nextStepsFormat";
import VerdictChip from "./VerdictChip";

/** What a lane's badge says on hover: its owner, the verdict's reason, and its open steps. */
function laneReason(lane: NextStepLaneSummary): string {
  const parts = [personName(lane.owner)];
  if (lane.reason) parts.push(lane.reason);
  if (lane.openTasks > 0) {
    parts.push(`${lane.openTasks} open${lane.overdueTasks > 0 ? `, ${lane.overdueTasks} overdue` : ""}`);
  }
  return parts.join(" · ");
}

/**
 * A deal's Next Steps in one line, for a list row: the Account Manager's Next Step as it
 * reads in Salesforce, then a badge per lane that applies with Echo's verdict on it.
 */
export default function NextStepsLine({ summary }: { summary: DealNextStepsSummary }) {
  const am = summary.lanes.find((l) => l.lane === "AM");
  const lanes = summary.lanes.filter((l) => l.applies);
  return (
    <Box sx={{ mt: 0.5, minWidth: 0 }}>
      <Typography
        variant="caption"
        component="div"
        sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
        title={am?.value ?? undefined}
      >
        <Box component="span" sx={{ fontWeight: 600 }}>
          Next step:
        </Box>{" "}
        <Box component="span" sx={{ color: am?.value ? "text.primary" : "text.disabled" }}>
          {am?.value ?? "None in Salesforce"}
        </Box>
      </Typography>
      <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", mt: 0.25 }} onClick={(event) => event.stopPropagation()}>
        {lanes.map((lane) => (
          <VerdictChip
            key={lane.lane}
            prefix={LANE_SHORT[lane.lane]}
            verdict={lane.verdict}
            reason={laneReason(lane)}
          />
        ))}
      </Box>
    </Box>
  );
}
