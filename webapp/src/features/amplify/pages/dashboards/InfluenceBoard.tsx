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
import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@wso2/oxygen-ui";
import type { DashboardInfluence } from "../../api/amplifyTypes";
import { useDashboardInfluence, useInfluenceExport } from "../../api/useAmplifyDashboards";
import { useAmplifyGrant } from "../../api/useAmplifyEditorAccess";
import AmplifyShell from "../../components/AmplifyShell";
import CsvDownloadButton from "../../components/CsvDownloadButton";
import { Bar, Block, BoardState, Empty, StatCard } from "../../components/DashboardParts";
import { num, percentOf, updatedStamp } from "../../util/dashboardFormat";
import { REFERRAL_LABELS } from "../../util/referral";


/**
 * The Influence board for `data.days` days: new users, answers and skips, people who named a colleague, each
 * channel's share of the answers, and the colleagues named most with their colleagues' shares.
 */
export function InfluenceBoard({ data, download }: { data: DashboardInfluence; download?: ReactNode }) {
  const asked = data.answered + data.skipped;
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Typography variant="caption" color="text.secondary">
        {updatedStamp(data.asOf)} · last {data.days} days
      </Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 2 }}>
        <StatCard label="New Amplify users" value={num(data.newUsers)} />
        <StatCard
          label="Answered the question"
          value={num(data.answered)}
          detail={asked > 0 ? `${percentOf(data.answered, asked)} of those asked · ${num(data.skipped)} skipped` : undefined}
        />
        <StatCard label="Named a colleague" value={num(data.namedColleague)} />
      </Box>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" }, gap: 2 }}>
        <Block title="What brought new users in">
          {data.answered === 0 ? (
            <Empty>No answers in this period yet.</Empty>
          ) : (
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column", gap: 1.75 }}>
              {data.channels.map((c) => (
                <Box component="li" key={c.channel} sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
                  <Box sx={{ flex: "0 0 190px" }}>{REFERRAL_LABELS[c.channel]}</Box>
                  <Bar
                    fraction={data.answered > 0 ? c.count / data.answered : 0}
                    label={`${REFERRAL_LABELS[c.channel]}: ${c.count} of ${data.answered}`}
                    color="#FF7300"
                  />
                  <Box sx={{ flex: "0 0 72px", textAlign: "right" }}>
                    {num(c.count)} · {percentOf(c.count, data.answered)}
                  </Box>
                </Box>
              ))}
            </Box>
          )}
        </Block>
        <Block title="Top influencers" action={download}>
          {data.influencers.length === 0 ? (
            <Empty>Nobody has been named in this period yet.</Empty>
          ) : (
            <>
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small" aria-label="Top influencers">
                  <TableHead>
                    <TableRow>
                      <TableCell>Person</TableCell>
                      <TableCell>Team</TableCell>
                      <TableCell align="right">Named by</TableCell>
                      <TableCell align="right">Their shares</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {data.influencers.map((i) => (
                      <TableRow key={i.employeeId}>
                        <TableCell>{i.displayName}</TableCell>
                        <TableCell>{i.team ?? "-"}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 600 }}>
                          {num(i.namedBy)}
                        </TableCell>
                        <TableCell align="right">{num(i.shares)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
              <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1.5 }}>
                Named by: colleagues who said this person brought them to Amplify. Their shares: posts those colleagues
                have amplified so far.{download && ` ${INFLUENCE_TOP_NOTE}`}
              </Typography>
            </>
          )}
        </Block>
      </Box>
    </Box>
  );
}

/** Under the table: it shows the top 10, the CSV has everyone. */
export const INFLUENCE_TOP_NOTE = "The table shows the top 10; Download CSV has everyone.";

/** The CSV's file name: the period and the board's date (UTC). */
export function influenceFileName(days: number, asOf: string): string {
  return `amplify-influence-${days}d-${asOf.slice(0, 10)}.csv`;
}

/**
 * Download CSV for the whole influencer leaderboard (GET /dashboards/influence/export), for `CAN_EXPORT` only: the
 * file carries names and emails. amplify-api checks the grant again.
 */
function InfluenceDownload({ days, asOf }: { days: number; asOf: string }) {
  const exportCsv = useInfluenceExport();
  return <CsvDownloadButton fetchCsv={() => exportCsv(days)} fileName={influenceFileName(days, asOf)} />;
}

/** The Influence page: loads GET /dashboards/influence and shows the board, or its loading and error states. */
export default function InfluencePage() {
  const q = useDashboardInfluence();
  const canExport = useAmplifyGrant("CAN_EXPORT");
  const exporter = canExport.hasAccess && !canExport.isResolving;
  return (
    <AmplifyShell title="Influence" subtitle="How new people found Amplify, and who brings colleagues along.">
      <BoardState queries={[q]}>
        {q.data && (
          <InfluenceBoard
            data={q.data}
            download={exporter ? <InfluenceDownload days={q.data.days} asOf={q.data.asOf} /> : undefined}
          />
        )}
      </BoardState>
    </AmplifyShell>
  );
}
