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
import { Avatar, Box, Chip, Stack, Typography } from "@wso2/oxygen-ui";
import type { ApproverGroup, ApproverRole } from "@features/sales/cado2/admin/approvers/api/useApproverDirectory";
import { regionsWith, shownGroups } from "@features/sales/cado2/admin/approvers/model/directoryModel";
import { initialsOf } from "@features/sales/cado2/utils/initials";
import { schemePalette, textTint, tint } from "@utils/schemeColors";

/** One person who holds the role. */
function Person({ email, regional }: { readonly email: string; readonly regional: boolean }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
      <Avatar
        sx={(t) => ({
          width: 22,
          height: 22,
          fontSize: 10,
          fontWeight: 600,
          bgcolor: tint(schemePalette(t)[regional ? "secondary" : "primary"].main, 15),
          color: regional ? "secondary.main" : "primary.main",
        })}
        aria-hidden
      >
        {initialsOf(email)}
      </Avatar>
      <Typography variant="body2" sx={{ userSelect: "text", wordBreak: "break-all" }}>
        {email}
      </Typography>
    </Stack>
  );
}

/** Who holds the role (in a region), or why nobody is shown. */
function GroupPeople({ group, regional }: { readonly group: ApproverGroup; readonly regional: boolean }): JSX.Element {
  if (group.status === "NONE") {
    return (
      <Typography variant="body2" color="warning.main">
        Nobody holds this role{group.region ? ` in ${group.region}` : ""}. Assign it in Asgardeo.
      </Typography>
    );
  }
  if (group.status === "UNAVAILABLE") {
    return (
      <Typography variant="body2" color="text.secondary">
        Couldn&apos;t load the people right now.
      </Typography>
    );
  }
  return (
    <Stack spacing={0.5}>
      {group.approvers.map((e) => (
        <Person key={e} email={e} regional={regional} />
      ))}
    </Stack>
  );
}

/** A role's card: its name, whether it's by region, and who holds it. */
export default function RoleCard({
  role,
  regions,
  region,
  step,
}: {
  readonly role: ApproverRole;
  /** Every region, for a regional role's groups. */
  readonly regions: readonly string[];
  /** The region shown, or null for all. */
  readonly region: string | null;
  readonly step?: number;
}): JSX.Element {
  const groups = shownGroups(role, regions, region);
  const byRegion = groups.some((g) => g.region !== null);
  return (
    <Box
      role="listitem"
      aria-label={role.roleLabel}
      sx={{ bgcolor: "background.paper", border: 1, borderColor: "divider", borderRadius: 1.5, px: 2, py: 1.25 }}
    >
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.75 }} flexWrap="wrap" useFlexGap>
        {step ? (
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            Step {step}
          </Typography>
        ) : null}
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {role.roleLabel}
        </Typography>
        <Chip
          size="small"
          variant="outlined"
          color={role.regional ? "primary" : "default"}
          label={role.regional ? "By region" : "All regions"}
          sx={role.regional ? (t) => ({ color: textTint(t, schemePalette(t).primary.main, 55) }) : undefined}
        />
      </Stack>
      {byRegion ? (
        <Stack spacing={0.75}>
          {groups.filter((g) => g.status === "FOUND").map((g) => (
            <Stack key={g.region} direction="row" spacing={1.5} alignItems="flex-start">
              <Typography
                variant="caption"
                sx={{ fontWeight: 600, minWidth: 52, pt: 0.4, color: "text.secondary" }}
                aria-label={`Region ${g.region ?? ""}`}
              >
                {g.region}
              </Typography>
              <Box sx={{ minWidth: 0 }}>
                <GroupPeople group={g} regional />
              </Box>
            </Stack>
          ))}
          {/* The regions with nobody, or that couldn't be read, on one line each. */}
          {regionsWith(groups, "NONE").length > 0 ? (
            <Typography variant="body2" color="warning.main">
              Nobody in {regionsWith(groups, "NONE").join(", ")}. Assign it in Asgardeo.
            </Typography>
          ) : null}
          {regionsWith(groups, "UNAVAILABLE").length > 0 ? (
            <Typography variant="body2" color="text.secondary">
              Couldn&apos;t load {regionsWith(groups, "UNAVAILABLE").join(", ")} right now.
            </Typography>
          ) : null}
        </Stack>
      ) : (
        <GroupPeople group={groups[0]} regional={false} />
      )}
    </Box>
  );
}
