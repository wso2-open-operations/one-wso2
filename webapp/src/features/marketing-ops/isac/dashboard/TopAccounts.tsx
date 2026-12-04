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

import { Box, Link, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography } from "@wso2/oxygen-ui";
import { Link as RouterLink } from "react-router";
import type { IsacTopAccount } from "../api/isacTypes";
import { COMPANIES_PATH } from "../companies/companyFilters";
import { BuyingStageChip, CompanyName, Empty, Section } from "./DashboardParts";
import { HEAT_COLOR, intentColor } from "./dashboardFormat";

const SOURCES: { key: keyof IsacTopAccount; short: string; name: string }[] = [
  { key: "has_g2", short: "G2", name: "G2" },
  { key: "has_linkedin", short: "LI", name: "LinkedIn" },
  { key: "has_pardot", short: "P", name: "Pardot" },
  { key: "has_sf", short: "SF", name: "Salesforce" },
  { key: "has_certs", short: "C", name: "Certifications" },
];

export default function TopAccounts({ accounts }: { accounts: IsacTopAccount[] }) {
  return (
    <Section
      title="Act now · top 10 by intent"
      action={
        <Link component={RouterLink} to={COMPANIES_PATH} variant="body2">
          View all
        </Link>
      }
    >
      {accounts.length === 0 ? (
        <Empty>No scored accounts yet.</Empty>
      ) : (
        <TableContainer>
          <Table size="small" sx={{ minWidth: 640 }}>
            <TableHead>
              <TableRow>
                <TableCell>Company</TableCell>
                <TableCell align="center" title="Intent score: how likely they are to buy">
                  Intent
                </TableCell>
                <TableCell align="center" title="Awareness score: how well they know WSO2">
                  Awareness
                </TableCell>
                <TableCell>Buying stage</TableCell>
                <TableCell>Sources</TableCell>
                <TableCell>Industry</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {accounts.slice(0, 10).map((a) => {
                const present = SOURCES.filter((s) => a[s.key]);
                return (
                  <TableRow key={a.company_id} hover>
                    <TableCell sx={{ borderLeft: 3, borderLeftColor: HEAT_COLOR[a.heat_tier] ?? "divider" }}>
                      <CompanyName id={a.company_id} name={a.company_name} />
                    </TableCell>
                    <TableCell align="center" sx={{ color: intentColor(a.intent_score), fontWeight: 600 }}>
                      {a.intent_score}
                    </TableCell>
                    <TableCell align="center" sx={{ color: "text.secondary" }}>
                      {a.awareness_score}
                    </TableCell>
                    <TableCell>
                      <BuyingStageChip stage={a.buying_stage} />
                    </TableCell>
                    <TableCell>
                      <Tooltip title={present.map((s) => s.name).join(", ") || "No sources"} arrow>
                        <Box sx={{ display: "flex", gap: 0.5 }}>
                          {SOURCES.map((s) => (
                            <Box
                              key={s.key}
                              component="span"
                              sx={{
                                fontSize: 11,
                                fontWeight: 600,
                                px: 0.5,
                                borderRadius: 0.5,
                                border: 1,
                                borderColor: a[s.key] ? "primary.main" : "divider",
                                color: a[s.key] ? "primary.main" : "text.disabled",
                              }}
                            >
                              {s.short}
                            </Box>
                          ))}
                        </Box>
                      </Tooltip>
                    </TableCell>
                    <TableCell sx={{ maxWidth: 180 }}>
                      <Typography variant="body2" noWrap>
                        {a.industry || "—"}
                      </Typography>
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
