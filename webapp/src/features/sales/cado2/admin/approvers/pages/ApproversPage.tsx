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

import { useState, type JSX } from "react";
import { Alert, Box, Button, Chip, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { GlobeIcon, PercentIcon, RefreshCwIcon, UsersIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import PageHeader from "@features/sales/cado2/components/page-header/PageHeader";
import { useApproverDirectory } from "@features/sales/cado2/admin/approvers/api/useApproverDirectory";
import { gaps } from "@features/sales/cado2/admin/approvers/model/directoryModel";
import RoleCard from "@features/sales/cado2/admin/approvers/components/RoleCard";
import { BranchCard, BranchList, TreeItem } from "@features/sales/cado2/admin/approvers/components/TreeParts";
import { schemePalette, tint } from "@utils/schemeColors";

/**
 * CadO2 Admin → Approvers by Region (D209), as one tree: the approval
 * hierarchy splits into the discount chain (Regional Director → Area GM →
 * CRO → Chief of Staff → CFO → CEO, stepping down as a discount escalates)
 * and the other approvers. Each role appears once; a regional role (D13)
 * lists its holders region by region, so there's no tab per region. A region
 * filter narrows those to one region. People come from Asgardeo, as for the
 * approval emails; roles are assigned there, so the page is read-only.
 */
export default function ApproversPage(): JSX.Element {
  const directory = useApproverDirectory();
  const [region, setRegion] = useState<string | null>(null);

  const body = (() => {
    if (directory.error) {
      return (
        <ErrorNotice error={directory.error} onRetry={() => void directory.refetch()} retrying={directory.isFetching}>
          Couldn&apos;t load the approvers.
        </ErrorNotice>
      );
    }
    if (directory.isPending) {
      return <Skeleton variant="rounded" height={480} aria-label="Loading the approvers" />;
    }
    const d = directory.data;
    if (!d.configured) {
      return (
        <Alert severity="info">
          The approver lookup (Asgardeo) isn&apos;t set up in this environment, so the people can&apos;t be shown.
        </Alert>
      );
    }
    if (d.chain.length === 0 && d.others.length === 0) {
      return <Alert severity="info">No approval roles to show.</Alert>;
    }
    const missing = gaps([...d.chain, ...d.others], d.regions, region);
    return (
      <Stack spacing={2}>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap role="group" aria-label="Show region">
          <Typography variant="body2" color="text.secondary" sx={{ mr: 0.5 }}>
            Show:
          </Typography>
          {[null, ...d.regions].map((r) => (
            <Chip
              key={r ?? "ALL"}
              label={r ?? "All regions"}
              clickable
              aria-pressed={region === r}
              color={region === r ? "primary" : "default"}
              variant={region === r ? "filled" : "outlined"}
              onClick={() => setRegion(r)}
            />
          ))}
        </Stack>
        {missing.length > 0 ? (
          <Alert severity="warning">
            Nobody holds {missing.join("; ")}. Quotes needing them wait there until someone is assigned in Asgardeo.
          </Alert>
        ) : null}

        <Box
          sx={(t) => ({
            border: 1,
            borderColor: "divider",
            borderRadius: 2,
            p: { xs: 2, md: 3 },
            backgroundColor: schemePalette(t).background.default,
            backgroundImage: `radial-gradient(${tint(schemePalette(t).text.primary, 12)} 1px, transparent 1px)`,
            backgroundSize: "16px 16px",
          })}
        >
          {/* The root, a line down, and a bar across to the two branches. */}
          <Stack alignItems="center">
            <Stack
              direction="row"
              spacing={1.5}
              alignItems="center"
              sx={(t) => ({
                bgcolor: "background.paper",
                border: 2,
                borderColor: tint(schemePalette(t).primary.main, 60),
                borderRadius: 2,
                px: 2.5,
                py: 1.25,
                boxShadow: `0 0 0 4px ${tint(schemePalette(t).primary.main, 8)}`,
              })}
            >
              <Box sx={{ display: "flex", color: "primary.main" }}>
                <GlobeIcon size={20} />
              </Box>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  Approval hierarchy
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {region ? `Region ${region}` : "All regions"}
                </Typography>
              </Box>
            </Stack>
            <Box sx={{ width: 2, height: 20, bgcolor: "divider", display: { xs: "none", md: "block" } }} />
          </Stack>
          <Box
            sx={{
              position: "relative",
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
              rowGap: 3,
              mt: { xs: 2, md: 0 },
            }}
          >
            <Box
              sx={{
                display: { xs: "none", md: "block" },
                position: "absolute",
                top: 0,
                left: "25%",
                right: "25%",
                borderTop: 2,
                borderColor: "divider",
              }}
            />
            {[
              {
                key: "chain",
                icon: <PercentIcon size={16} />,
                title: "Discount Approval Chain",
                subtitle: `In order, as far as the discount needs · ${d.chain.length} steps`,
                roles: d.chain,
                stepped: true,
              },
              {
                key: "others",
                icon: <UsersIcon size={16} />,
                title: "Other Approvers",
                subtitle: `When a quote needs them · ${d.others.length} roles`,
                roles: d.others,
                stepped: false,
              },
            ].map((b) => (
              <Stack key={b.key} sx={{ px: { md: 2 }, minWidth: 0 }} alignItems="center">
                <Box sx={{ width: 2, height: 20, bgcolor: "divider", display: { xs: "none", md: "block" } }} />
                <Box sx={{ width: "100%", maxWidth: 520 }}>
                  <BranchCard icon={b.icon} title={b.title} subtitle={b.subtitle} />
                  <BranchList label={b.title}>
                    {b.roles.map((r, i) => (
                      <TreeItem key={r.role} step={b.stepped ? i : 0} last={b.stepped || i === b.roles.length - 1}>
                        <RoleCard role={r} regions={d.regions} region={region} step={b.stepped ? i + 1 : undefined} />
                      </TreeItem>
                    ))}
                  </BranchList>
                </Box>
              </Stack>
            ))}
          </Box>
        </Box>
      </Stack>
    );
  })();

  return (
    <Stack spacing={3} sx={{ maxWidth: 1200 }}>
      <PageHeader
        title="Approvers by Region"
        actions={
          <Button
            variant="outlined"
            size="small"
            startIcon={<RefreshCwIcon size={14} />}
            disabled={directory.isFetching}
            onClick={() => void directory.refetch()}
          >
            Refresh
          </Button>
        }
      />
      <Typography variant="body2" color="text.secondary">
        Who holds each approval role in Asgardeo: the people approval emails go to. A &ldquo;By region&rdquo; role is
        approved only by its holders in the quote&apos;s region, so it lists them region by region. To change
        someone&apos;s role, update it in Asgardeo.
      </Typography>
      {body}
    </Stack>
  );
}
