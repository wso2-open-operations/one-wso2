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
import { Box, CircularProgress, Link, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useIsacFollows } from "../api/useIsac";
import { isacErrorMessage } from "../lib/isacError";
import { COMPANIES_PATH } from "../companies/companyFilters";
import { formatDate } from "../lib/leadFormat";
import { CompanyName, CompanyStageChip, Empty, Section } from "./DashboardParts";
import { COMPANY_STAGES, HEAT_COLOR, intentColor, movedUp, timeAgo } from "./dashboardFormat";

export default function FollowedAccounts() {
  const follows = useIsacFollows();
  const rows = follows.data ?? [];

  return (
    <Section title={`Accounts you follow${rows.length ? ` · ${rows.length}` : ""}`}>
      {follows.isPending ? (
        <CircularProgress size={20} />
      ) : follows.isError ? (
        <ErrorNotice onRetry={() => void follows.refetch()} retrying={follows.isFetching}>
          Couldn't load the accounts you follow. {isacErrorMessage(follows.error)}
        </ErrorNotice>
      ) : rows.length === 0 ? (
        <Empty>
          You aren't following any accounts yet. Open one and click Follow to see it here and get an email when its
          stage moves up.{" "}
          <Link component={RouterLink} to={COMPANIES_PATH}>
            Browse companies
          </Link>
        </Empty>
      ) : (
        <TableContainer>
          <Table size="small" sx={{ minWidth: 640 }}>
            <TableHead>
              <TableRow>
                <TableCell>Company</TableCell>
                <TableCell>Stage</TableCell>
                <TableCell>Last move</TableCell>
                <TableCell align="center" title="Intent score: how likely they are to buy">
                  Intent
                </TableCell>
                <TableCell>Industry</TableCell>
                <TableCell align="right">Followed</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((f) => {
                const up = movedUp(f.previous_stage, f.funnel_stage);
                return (
                  <TableRow key={f.company_id} hover>
                    <TableCell sx={{ borderLeft: 3, borderLeftColor: HEAT_COLOR[f.heat_tier ?? ""] ?? "divider" }}>
                      <CompanyName id={f.company_id} name={f.canonical_name} />
                    </TableCell>
                    <TableCell>
                      <CompanyStageChip stage={f.funnel_stage} />
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      {f.previous_stage && f.stage_changed_on ? (
                        <Typography variant="body2" component="span">
                          {up !== null && (
                            <Box component="span" sx={{ color: up ? "success.main" : "error.main", mr: 0.5 }}>
                              {up ? "▲" : "▼"}
                            </Box>
                          )}
                          {COMPANY_STAGES[f.previous_stage]?.label ?? f.previous_stage} →{" "}
                          {f.funnel_stage ? (COMPANY_STAGES[f.funnel_stage]?.label ?? f.funnel_stage) : "—"}
                          <Box component="span" sx={{ color: "text.secondary" }}>
                            {" "}
                            · {formatDate(f.stage_changed_on)}
                          </Box>
                        </Typography>
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          No recent move
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell align="center" sx={{ color: intentColor(f.intent_score), fontWeight: 600 }}>
                      {f.intent_score ?? "—"}
                    </TableCell>
                    <TableCell sx={{ maxWidth: 180 }}>
                      <Typography variant="body2" noWrap>
                        {f.industry || "—"}
                      </Typography>
                    </TableCell>
                    <TableCell align="right" sx={{ color: "text.secondary" }}>
                      {timeAgo(f.followed_at) || "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Section>
  );
}
