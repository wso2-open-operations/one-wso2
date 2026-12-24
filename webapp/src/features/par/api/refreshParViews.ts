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

import type { QueryClient } from "@tanstack/react-query";

/** Spread into every PAR query. The app's shared query client never refetches when a screen mounts, so without this a
 * PAR screen shows the copy it first loaded until the page reloads, however old, and a refresh below reaches only the
 * screens on view when it runs. With it, a screen refetches on mount when its copy is stale: older than its query's
 * staleTime, or marked stale by a refresh below. */
export const REFETCH_WHEN_STALE = { refetchOnMount: true } as const;

// Screens keep their copy of PAR data for a while, so a change must refresh every copy it affects: a copy on screen
// reloads now, and the rest reload when next shown. Each list below is every screen's copy of one kind of data.

/** A cycle's 360° requests. */
export const VIEWS_OF_360_REQUESTS = [
  // An employee's reviewers: their own 360° page, Lead View, Admin View
  "par-360-reviewers",
  // The requests waiting on a reviewer: Give feedback, Provide feedback, the side menu's count
  "par-360-review-requests",
  // A reviewer's own review of someone, and their PAR 2.0 360° form draft (declining discards it)
  "par-360-review",
  "par-review-form",
  // Admin View's declined requests
  "par-admin-rejected-reviews",
  // Admin View's Leadership 360° request lists
  "par-admin-l360-requests",
  // The 360° request counts in team rosters, additional reports and the report chain
  "par-team-details",
  "par-additional-reports",
  "par-report-levels",
] as const;

/** A cycle's PARs: ratings and statuses, and the counts and Top 5%/20% slots left worked out from them. */
export const VIEWS_OF_PARS = [
  // A lead's teams: completion counts and slots left
  "par-teams",
  // Team rosters, additional reports and the report chain
  "par-team-details",
  "par-additional-reports",
  "par-report-levels",
  // Admin View's teams and its list of every PAR
  "par-admin-teams",
  "par-admin-all-ratings",
] as const;

/** The cycles themselves, with their dates and settings. */
export const VIEWS_OF_CYCLES = [
  "par-admin-cycles",
  // The open cycle every PAR screen reads its dates and settings from
  "par-cycles-open",
  "par-cycles-closed",
  "par-all-closed-cycles",
  // A cycle's Leadership 360° survey opens and closes with it
  "leadership360-current-survey",
  "leadership360-surveys",
] as const;

/** Who is in a cycle. */
export const VIEWS_OF_PARTICIPANTS = [
  "par-admin-participants",
  // The people a 360° request or offer can name
  "par-360-participants",
  // Admin View's Leadership 360° request lists: only leaders with a PAR in the cycle
  "par-admin-l360-requests",
] as const;

/** A cycle's Top 5%/20% quota groups, each lead's quotas, and the slots left. */
export const VIEWS_OF_QUOTAS = [
  "par-admin-special-rating-groups",
  "par-admin-quota-groups",
  "par-special-rating-allocations",
  "par-teams",
  "par-admin-teams",
] as const;

/** Admin View's Employee PAR Summary of one employee, keyed by their address: their PAR in every cycle, so it isn't
 * cycle-scoped like the lists above. */
const EMPLOYEE_SUMMARY = "par-admin-employee-summary";

const refresh = (qc: QueryClient, views: readonly string[], parCycleId?: number) =>
  Promise.all(
    views.map((view) => qc.invalidateQueries({ queryKey: parCycleId === undefined ? [view] : [view, parCycleId] })),
  );

/** After a change to the cycle's 360° requests. */
export function refresh360Requests(qc: QueryClient, parCycleId: number | undefined) {
  return refresh(qc, VIEWS_OF_360_REQUESTS, parCycleId);
}

/** After a change to PARs: the changed employees' own PARs, and every screen's copy of the cycle's PARs. */
export function refreshPars(qc: QueryClient, parCycleId: number | undefined, employeeEmails: string[]) {
  return Promise.all([
    ...employeeEmails.map((email) => qc.invalidateQueries({ queryKey: ["par-rating", parCycleId, email] })),
    ...employeeEmails.map((email) => qc.invalidateQueries({ queryKey: [EMPLOYEE_SUMMARY, email] })),
    refresh(qc, VIEWS_OF_PARS, parCycleId),
  ]);
}

/** After a cycle is created or changed. Opening or closing one changes who has a PAR in it, and every PAR's status,
 * so everything about PARs and who is in a cycle refreshes too, in every cycle. */
export function refreshCycles(qc: QueryClient) {
  return Promise.all([
    refresh(qc, VIEWS_OF_CYCLES),
    refresh(qc, VIEWS_OF_PARS),
    refresh(qc, VIEWS_OF_PARTICIPANTS),
    qc.invalidateQueries({ queryKey: ["par-rating"] }),
    // Every employee's summary shows the cycles' names, dates and status.
    qc.invalidateQueries({ queryKey: [EMPLOYEE_SUMMARY] }),
  ]);
}

/** After an employee's PAR is synced from HR: they may join, leave or move teams in the cycle. */
export function refreshSyncedEmployee(qc: QueryClient, parCycleId: number | undefined, workEmail: string) {
  return Promise.all([refreshPars(qc, parCycleId, [workEmail]), refresh(qc, VIEWS_OF_PARTICIPANTS, parCycleId)]);
}

/** After a cycle's Top 5%/20% quota groups change. */
export function refreshQuotas(qc: QueryClient, parCycleId: number | undefined) {
  return refresh(qc, VIEWS_OF_QUOTAS, parCycleId);
}
