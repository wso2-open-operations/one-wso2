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
import { Box, Card, Chip, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import PersonCell from "@features/people-ops/components/PersonCell";
import type { Employee } from "../api/types";
import { DASH, display, formatProfileDate, fullName, serviceLength } from "../api/derive";
import { employeeStatusMeta } from "../my-team/util/employeeStatus";
import FieldGrid, { type FieldDef } from "./FieldGrid";
import { withFieldHistory, type FieldHistoryRenderer } from "./fieldHistory";
import { employmentKind } from "@features/people-ops/employees/generalInfo";

/** An agreement end date the employee's current type doesn't use — kept from an earlier one. */
const AGREEMENT_FROM_EARLIER_CONTRACT = "Agreement end date (earlier contract)";

// The audit column(s) behind each field that has a history icon on someone
// else's record — the People App's set. Name, Job band, Continuous service
// date, Length of service and Subordinates have none there, so none here.
// Designation shows three columns at once, so its icon covers all three.
const AUDIT_FIELDS: Record<string, string | readonly string[]> = {
  "Employee ID": "employee_id",
  "Work email": "work_email",
  EPF: "epf",
  Designation: ["designation_id", "secondary_job_title", "job_role"],
  "External designation": "external_designation",
  "Product group": "business_unit_id",
  Team: "team_id",
  "Sub team": "sub_team_id",
  Unit: "unit_id",
  "Leadership attributes": "leadership_group",
  Company: "company_id",
  Office: "office_id",
  "Work location": "work_location",
  "Employment type": "employment_type_id",
  House: "house_id",
  "Employee status": "employee_status",
  "Start date": "start_date",
  "Probation end date": "probation_end_date",
  "Agreement end date": "agreement_end_date",
  [AGREEMENT_FROM_EARLIER_CONTRACT]: "agreement_end_date",
  Lead: "manager_email",
  "Additional leads": "additional_manager",
};

// Renders the field grid the people-app profile shows for General
// information, in people-app's order and with its rules for which fields
// appear at all. Values come straight from the Employee DTO. When the DTO
// is absent we distinguish two states: (a) still loading — render a
// skeleton grid so the layout doesn't jump; (b) finished but no data —
// render an explicit "unavailable" state so the page doesn't look stuck.
export default function GeneralInfo({
  employee,
  isLoading,
  fieldHistory,
  action,
}: {
  employee?: Employee;
  isLoading?: boolean;
  /** Each field's history control, on someone else's record; absent on your own. */
  fieldHistory?: FieldHistoryRenderer;
  /** A control in the card's top-right corner — People Ops' Edit. */
  action?: ReactNode;
}) {
  if (!employee) {
    return (
      <Card variant="outlined" sx={{ p: 2 }}>
        {isLoading ? <FieldGridSkeleton rows={6} /> : <UnavailableNotice />}
      </Card>
    );
  }

  const employmentType = display(employee.employmentType);
  const house = display(employee.house);
  const status = display(employee.employeeStatus);
  const statusMeta = employeeStatusMeta(employee.employeeStatus);

  // people-app shows these four only when there is something to say, rather
  // than as a row of dashes: most people have no external designation,
  // continuous service date or agreement end date, and a probation end date
  // that has passed is history, not information.
  const optional = (show: boolean, field: FieldDef): FieldDef[] => (show ? [field] : []);

  const fields: FieldDef[] = [
    { label: "Employee ID", value: display(employee.employeeId) },
    { label: "Name", value: fullName(employee) },
    { label: "Work email", value: display(employee.workEmail) },
    { label: "EPF", value: display(employee.epf) },

    { label: "Designation", value: display(employee.designation) },
    ...optional(Boolean(employee.externalDesignation), {
      label: "External designation",
      value: display(employee.externalDesignation),
    }),
    { label: "Job band", value: display(employee.jobBand) },
    { label: "Product group", value: display(employee.businessUnit) },
    { label: "Team", value: display(employee.team) },
    { label: "Sub team", value: display(employee.subTeam) },
    // "N/A" rather than "—", as the People App had it:
    // most people belong to no unit, so it's not a missing value.
    { label: "Unit", value: employee.unit?.trim() ? employee.unit : "N/A" },
    { label: "Leadership attributes", value: leadershipChips(employee.leadershipGroups), span: 2 },

    { label: "Company", value: display(employee.company) },
    { label: "Office", value: display(employee.office) },
    { label: "Work location", value: display(employee.workLocation) },
    ...(employmentType !== DASH
      ? [{ label: "Employment type", value: employmentType, chip: { label: employmentType, color: "primary" as const } }]
      : [{ label: "Employment type", value: DASH }]),
    ...(house !== DASH
      ? [{ label: "House", value: house, chip: { label: house, color: "primary" as const } }]
      : [{ label: "House", value: DASH }]),
    // Coloured as the profile header colours it, so the two never disagree.
    ...(status !== DASH
      ? [{ label: "Employee status", value: status, chip: statusMeta }]
      : [{ label: "Employee status", value: DASH }]),

    { label: "Start date", value: formatProfileDate(employee.startDate) },
    ...optional(Boolean(employee.continuousServiceDate), {
      label: "Continuous service date",
      value: formatProfileDate(employee.continuousServiceDate),
    }),
    {
      label: "Length of service",
      // Capped at the final day of employment, so a leaver's tenure stops
      // when they left instead of counting on to today.
      value: serviceLength(
        employee.continuousServiceDate ?? employee.startDate,
        undefined,
        employee.finalDayOfEmployment,
      ),
    },
    ...optional(isTodayOrLater(employee.probationEndDate), {
      label: "Probation end date",
      value: formatProfileDate(employee.probationEndDate),
    }),
    // Kept from an earlier contract when the type changed: labelled so, so a
    // Permanent employee isn't read as being on a contract.
    ...optional(Boolean(employee.agreementEndDate), {
      label: employmentKind(employee.employmentType).hasAgreementEndDate
        ? "Agreement end date"
        : AGREEMENT_FROM_EARLIER_CONTRACT,
      value: formatProfileDate(employee.agreementEndDate),
    }),

    // 1 + 2 + 1 = the grid's four columns, so these three share one row. The
    // additional leads get the double width because there can be several,
    // one per line.
    { label: "Lead", value: <PersonCell email={employee.managerEmail} placeholder={DASH} /> },
    { label: "Additional leads", value: leadList(employee.additionalManagerEmails), span: 2 },
    { label: "Subordinates", value: display(employee.subordinateCount) },
  ];

  return (
    <Card variant="outlined" sx={{ p: 2, position: "relative" }}>
      {action && <Box sx={{ position: "absolute", top: 8, right: 8, zIndex: 1 }}>{action}</Box>}
      <FieldGrid fields={withFieldHistory(fields, AUDIT_FIELDS, fieldHistory)} />
    </Card>
  );
}

// Both of these arrive as one comma-joined string, not a list.
function splitList(raw: string | null | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

// One person per line, each named and pictured the way people-app's
// PeopleChipList shows them.
function leadList(raw: string | null | undefined): ReactNode {
  const emails = splitList(raw);
  if (emails.length === 0) return DASH;
  return (
    <Stack spacing={0.75}>
      {emails.map((email) => (
        <PersonCell key={email} email={email} />
      ))}
    </Stack>
  );
}

function leadershipChips(raw: string | null | undefined): ReactNode {
  const names = splitList(raw);
  if (names.length === 0) return DASH;
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
      {names.map((name) => (
        <Chip key={name} label={name} size="small" />
      ))}
    </Box>
  );
}

// people-app's isPresentOrFuture: a date-only value compared by calendar
// day in the viewer's own time zone, so the end date itself still counts.
// ISO YYYY-MM-DD strings sort as dates, which makes this a string compare.
function isTodayOrLater(iso: string | null | undefined, now: Date = new Date()): boolean {
  if (!iso) return false;
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return iso.slice(0, 10) >= today;
}

function FieldGridSkeleton({ rows }: { rows: number }) {
  return (
    <Stack spacing={1.5}>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} variant="rectangular" height={38} sx={{ borderRadius: 1 }} />
      ))}
    </Stack>
  );
}

function UnavailableNotice() {
  return (
    <Typography sx={{ fontSize: 13, color: "text.secondary", py: 1 }}>
      General information isn&apos;t available right now.
    </Typography>
  );
}
