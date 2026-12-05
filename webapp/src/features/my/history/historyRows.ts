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

// The rules behind the employment history timeline, ported from people-app's
// src/component/employeeHistory/EmployeeHistory.tsx so the two read the same.
// Kept apart from the component so they can be tested without rendering.

import type {
  EmployeeHistoryResponse,
  EmploymentPeriod,
  HistoryEvent,
  PromotionRecord,
} from "../api/types";
import { DASH, formatProfileDate } from "../api/derive";

// Raw audit column names -> reader-facing labels. Keep in sync with the
// TRACKED_*_FIELDS lists in people-app's backend/modules/database/history.bal.
const FIELD_LABELS: Record<string, string> = {
  employee_id: "Employee ID",
  work_email: "Work Email",
  business_unit_id: "Product Group",
  team_id: "Team",
  sub_team_id: "Sub-team",
  unit_id: "Unit",
  designation_id: "Designation",
  employment_type_id: "Employment Type",
  company_id: "Company",
  office_id: "Office",
  manager_email: "Reporting to",
  employee_status: "Employee Status",
  work_location: "Work Location",
  job_role: "Job Role",
  secondary_job_title: "Secondary Job Title",
  external_designation: "External Designation",
  house_id: "House",
  epf: "EPF Number",
  probation_end_date: "Probation End Date",
  agreement_end_date: "Agreement End Date",
  start_date: "Start Date",
  // personal_info fields
  nic_or_passport: "NIC / Passport",
  first_name: "First Name",
  last_name: "Last Name",
  title: "Title",
  dob: "Date of Birth",
  gender: "Gender",
  personal_email: "Personal Email",
  personal_phone: "Personal Phone",
  resident_number: "Resident Number",
  address_line_1: "Address Line 1",
  address_line_2: "Address Line 2",
  city: "City",
  state_or_province: "State / Province",
  postal_code: "Postal Code",
  country: "Country",
  nationality: "Nationality",
  // resignation_audit fields, worded as the Resignation details section words
  // them so the timeline and the record agree.
  final_day_in_office: "Last Day in Office",
  final_day_of_employment: "Final Day of Employment",
  reason: "Resignation Reason",
  // resignation_audit: one event for a resignation being entered, rather than
  // three field changes for details that were entered together.
  resignation_recorded: "Resignation Recorded",
  // employee_additional_managers_audit
  additional_manager: "Additional Manager",
};

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// The audit tables use TIMESTAMP columns, so a value may be "2026-03-01
// 10:15:00" as well as a plain date; only the calendar day is shown. A value
// that isn't a readable date is shown as it came, as people-app's timeline
// shows it, rather than hidden behind a dash.
export function formatEventDate(value: string | null | undefined): string {
  if (!value) return DASH;
  return formatProfileDate(value, "") || value;
}

// Filter categories. Relocations are deliberately absent: they link two
// employment periods rather than being events, so filtering to them alone
// would leave connectors with nothing between them.
export type HistoryCategory = "employment" | "personal" | "promotion";
export type HistoryView = HistoryCategory | "all";

export const CATEGORY_ORDER: HistoryCategory[] = ["employment", "personal", "promotion"];
export const CATEGORY_LABELS: Record<HistoryCategory, string> = {
  employment: "Employment",
  personal: "Personal Info",
  promotion: "Promotions",
};

/** One row on a period's spine: a field change, a promotion, or the synthetic "Joined". */
export interface TimelineRow {
  key: string;
  /** What the date column shows. Null for a promotion HRIS has no promoted date for. */
  date: string | null;
  /** What the row is ordered by — for a promotion, when it was requested. */
  sortKey: string;
  isPromo: boolean;
  isJoin: boolean;
  isSystem: boolean;
  /** Null for "Joined": it is structural, so it survives every filter. */
  category: HistoryCategory | null;
  field: string;
  previousValue: string | null;
  currentValue: string | null;
  actionBy?: string;
  promotion?: PromotionRecord;
}

const day = (value: string) => value.slice(0, 10);

// Personal information belongs to the person, not to one employment: the
// backend stamps those rows with an arbitrary anchor employment id. They go
// to the period whose dates contain them instead — the rule promotions follow.
//
// Compared by calendar day. people-app compares the raw strings, which puts a
// change made during a period's last day ("2023-12-31 17:30:00") after its end
// date ("2023-12-31") and so outside it.
function ownsPersonalEvent(period: EmploymentPeriod, periods: EmploymentPeriod[], occurredOn: string): boolean {
  const on = day(occurredOn);
  const containing = periods.find(
    (candidate) => on >= candidate.startDate && (candidate.endDate === null || on <= candidate.endDate),
  );
  // Outside every range (made after the last employment ended, say): the most
  // recent period takes it, so it is never silently dropped. `periods` is
  // newest first.
  return containing ? containing.id === period.id : periods[0]?.id === period.id;
}

/**
 * The rows for one employment period, newest first, ending with "Joined".
 * `periods` must be newest first (see {@link newestFirst}).
 */
export function buildRows(period: EmploymentPeriod, events: HistoryEvent[], periods: EmploymentPeriod[]): TimelineRow[] {
  const rows: TimelineRow[] = [];

  events
    .filter((e) =>
      e.sourceTable === "personal_info_audit"
        ? ownsPersonalEvent(period, periods, e.occurredOn)
        : e.employeePkId === period.id,
    )
    .forEach((e, index) => {
      rows.push({
        key: `event-${period.id}-${index}`,
        date: e.occurredOn,
        sortKey: e.occurredOn,
        isPromo: false,
        isJoin: false,
        isSystem: e.isSystem,
        // Additional-manager rows come from their own audit table but read as
        // an employment change, so they sit under Employment rather than
        // earning a category with a single field in it.
        category: e.sourceTable === "personal_info_audit" ? "personal" : "employment",
        field: e.field,
        previousValue: e.previousValue,
        currentValue: e.currentValue,
        actionBy: e.actionBy,
      });
    });

  period.promotions.forEach((promotion, index) => {
    rows.push({
      key: `promo-${period.id}-${index}`,
      date: promotion.promotedDate,
      // Ordered by when the request was raised: the promoted date is
      // frequently null in HRIS.
      sortKey: promotion.createdOn,
      isPromo: true,
      isJoin: false,
      isSystem: false,
      category: "promotion",
      field: "Promotion",
      previousValue: promotion.currentJobBand,
      currentValue: promotion.nextJobBand,
      promotion,
    });
  });

  rows.sort((a, b) => (a.sortKey < b.sortKey ? 1 : a.sortKey > b.sortKey ? -1 : 0));

  // The audit trail never records the INSERT that created the employment —
  // that is a baseline, not a change — so "Joined" is made from the period.
  rows.push({
    key: `join-${period.id}`,
    date: period.startDate,
    sortKey: period.startDate,
    isPromo: false,
    isJoin: true,
    isSystem: false,
    category: null,
    field: "Joined",
    previousValue: null,
    currentValue: period.employmentType,
  });

  return rows;
}

/** The rows a view shows. System runs are never listed, only counted. */
export function visibleRows(rows: TimelineRow[], view: HistoryView): TimelineRow[] {
  return rows.filter((r) => !r.isSystem && (view === "all" || r.category === null || r.category === view));
}

export function countByCategory(history: EmployeeHistoryResponse): Record<HistoryCategory, number> {
  const tally: Record<HistoryCategory, number> = { employment: 0, personal: 0, promotion: 0 };
  for (const e of history.events) {
    if (e.isSystem) continue;
    if (e.sourceTable === "personal_info_audit") tally.personal += 1;
    else tally.employment += 1;
  }
  for (const p of history.periods) tally.promotion += p.promotions.length;
  return tally;
}

export function newestFirst(periods: EmploymentPeriod[]): EmploymentPeriod[] {
  return [...periods].sort((a, b) => (a.startDate < b.startDate ? 1 : a.startDate > b.startDate ? -1 : 0));
}

/**
 * Whether to draw the relocation link between a period and the one listed
 * directly below it. Only for that adjacency, so the line always spans a real
 * neighbour rather than jumping a gap.
 */
export function linksToPrevious(period: EmploymentPeriod, previous: EmploymentPeriod | undefined): boolean {
  return (
    period.continuousServiceRecord !== null &&
    previous !== undefined &&
    previous.employeeId === period.continuousServiceRecord
  );
}
