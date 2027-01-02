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

// Wire types for the people-app backend endpoints behind the People Ops
// reports. Mirrors people-app's own webapp slice types so the two apps
// speak the same shapes to the same service — if a field looks redundant
// here (`jobRole` vs `designation`, `epf` vs the `epfNumber` column key),
// it is because the backend sends it that way, not because we chose it.

export enum EmployeeStatus {
  Active = "Active",
  Left = "Left",
  MarkedLeaver = "Marked leaver",
  // Accepted offers whose start date hasn't come; the scheduler moves them to
  // Active on the day. The Active report reaches them only by asking for this.
  NewJoiner = "New joiner",
}

// A row of POST /employees/search. Every nullable field here is genuinely
// nullable in the DB — the report renders "—" for each rather than hiding
// the column, so an empty cell reads as "not set" instead of "not loaded".
export interface Employee {
  employeeId: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  employeeThumbnail: string | null;
  secondaryJobTitle: string | null;
  jobRole: string | null;
  externalDesignation: string | null;
  epf: string;
  workLocation: string;
  startDate: string;
  managerEmail: string;
  managerName: string | null;
  additionalManagerEmails: string | null;
  gender: string | null;
  continuousServiceDate: string | null;
  jobBand: number | null;
  employeeStatus: EmployeeStatus;
  probationEndDate: string | null;
  agreementEndDate: string | null;
  resignationDate: string | null;
  finalDayInOffice: string | null;
  finalDayOfEmployment: string | null;
  resignationReason: string | null;
  employmentType: string;
  designation: string;
  company: string;
  office: string | null;
  businessUnit: string;
  team: string;
  subTeam: string | null;
  unit: string | null;
  subordinateCount: number;
  employmentTypeId: number;
  careerFunctionId: number;
  designationId: number;
  companyId: number;
  officeId: number | null;
  businessUnitId: number;
  teamId: number;
  subTeamId: number | null;
  unitId: number | null;
  house: string | null;
  houseId: number | null;
  /** Active leadership attribute names, comma-joined by the backend. */
  leadershipGroups: string | null;
  // Personal details. Sent only to the org-wide roles (admin, Employee View,
  // Resignation) — which are the only ones who can open these reports — and
  // shown only when someone picks those columns.
  nicOrPassport?: string | null;
  dateOfBirth?: string | null;
  nationality?: string | null;
  personalEmail?: string | null;
  personalPhone?: string | null;
  residentNumber?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  stateOrProvince?: string | null;
  postalCode?: string | null;
  country?: string | null;
  /** Active contacts flattened by the backend: "name - relationship - mobile; …". */
  emergencyContacts?: string | null;
}

export interface FilteredEmployeesResponse {
  employees: Employee[];
  totalCount: number;
}

// The filter set both the preview search and the CSV generator accept.
// Every key is optional; an omitted key means "don't filter on this".
//
// Two pairs overlap, a single value and a list. When the list isn't empty, the
// backend uses it and ignores the single value (its documented rule), along
// with includeMarkedLeavers, which only goes with the single status:
//   employmentTypeId  ⟷ employmentTypeIds
//   employeeStatus    ⟷ employeeStatuses
// The filter drawer clears the sibling whenever it sets one of these. The
// reports send both statuses on purpose (see requestFiltersFor): the list
// picks the rows, and the CSV export still reads the single status for the
// file's name and layout.
export interface Filters {
  businessUnitId?: number;
  teamId?: number;
  subTeamId?: number;
  unitId?: number;
  careerFunctionId?: number;
  designationId?: number;
  companyId?: number;
  officeId?: number;
  employmentTypeId?: number;
  employmentTypeIds?: number[];
  managerEmail?: string;
  gender?: string;
  /** People holding EVERY one of these attributes (the backend ANDs them). */
  leadershipGroupIds?: number[];
  employeeStatus?: EmployeeStatus;
  employeeStatuses?: EmployeeStatus[];
  directReports?: boolean;
  // Drops people whose start date hasn't arrived yet (accepted offers who
  // haven't joined). Defaults ON for the Active Employees report.
  excludeFutureStartDate?: boolean;
  // "Marked leaver" is a distinct status from "Left": someone who has
  // resigned but is still employed through their notice period. The Active
  // report counts them as active by default, hence this defaults ON too.
  includeMarkedLeavers?: boolean;
}

export interface Pagination {
  limit?: number;
  offset?: number;
}

export interface Sort {
  sortField: string;
  sortOrder: "ASC" | "DESC";
}

export interface EmployeeSearchPayload {
  searchString?: string;
  filters: Filters;
  pagination: Pagination;
  sort: Sort;
  // Restricts results to the caller's own reports. The reports always send
  // false: they are org-wide by definition, and the backend serves the
  // org-wide form to admin, Employee View and Resignation (canReadAnyEmployee).
  leadOnly?: boolean;
}

// Body of POST /reports/employees/generate. `columns` is the ordered list of
// canonical column keys (see reportColumns) — omitted entirely when empty so
// the backend falls back to its own default column set.
export interface EmployeeReportPayload {
  filters: Filters;
  columns?: string[];
}

// ---- org master data -------------------------------------------------------
//
// Dropdown sources for the filter drawer. Note the label field is NOT
// uniform across these: most use `name`, but careerFunction and designation
// name theirs after the entity. orgOptionLabel() below is the one place
// that knows this, so callers don't each re-derive it.

export interface BusinessUnit {
  id: number;
  name: string;
  head_email?: string;
  is_active?: boolean;
}

export interface Team {
  id: number;
  name: string;
  is_active?: boolean;
}

export interface SubTeam {
  id: number;
  name: string;
  is_active?: boolean;
}

export interface Unit {
  id: number;
  name: string;
  is_active?: boolean;
}

export interface CareerFunction {
  id: number;
  careerFunction: string;
}

export interface Designation {
  id: number;
  designation: string;
  jobBand: number | null;
}

export interface Company {
  id: number;
  name: string;
  prefix: string;
  location: string;
  allowedLocations: { location: string; probationPeriod: number | null }[];
}

export interface Office {
  id: number;
  name: string;
  location: string;
  workingLocations: string[];
}

export interface EmploymentType {
  id: number;
  name: string;
  isActive: boolean;
}

// GET /employees/{id}/scheduled-changes — a General information change queued
// for a later date. `changes` is keyed by DATABASE column (team_id,
// manager_email, …); the banner turns those into labels.
export interface ScheduledChange {
  id: number;
  employeeId: number;
  /** The employee ID as people say it; checked against the one asked for. */
  employeeIdentifier?: string;
  /** YYYY-MM-DD, a calendar day where the employee works. */
  effectiveDate: string;
  changes: Record<string, unknown>;
  expected: Record<string, unknown>;
  status: string;
  appliedOn: string | null;
  failureReason: string | null;
  createdBy: string;
  createdOn: string;
}

// GET /leadership-groups. Without includeInactive (admin only) it returns the
// active attributes, which is all a filter should offer.
export interface LeadershipGroup {
  id: number;
  name: string;
  /** Only with `?includeInactive=true` does a retired one come back. */
  isActive?: boolean;
}

export interface Manager {
  employeeId: string;
  workEmail: string;
}

// Anything the filter drawer can offer as an `{id, label}` choice.
export interface OrgOption {
  id: number;
  label: string;
}

// ---- Master Data → Org Structure -------------------------------------------
//
// The four org-chart entity kinds (business unit, team, sub team, unit) share
// one shape and one pair of endpoints, differing only in their URL — which is
// why one component and one hook family serve all four.

export interface OrgChartEntity {
  id: number;
  name: string;
  /** Empty string when no head is set — the backend sends "" rather than null. */
  headEmail: string;
  isActive: boolean;
  /**
   * Active employees and new joiners currently assigned. Non-zero blocks deactivation: the backend
   * rejects it with a 400, and the edit dialog disables the toggle so the
   * refusal is visible before anyone tries.
   */
  activeEmployeeCount: number;
}

export interface CreateOrgChartEntityPayload {
  /** Max 45 characters (backend constraint). */
  name: string;
  /** Max 254 characters. Empty string means "no head". */
  headEmail?: string | null;
}

// PATCH: every field optional, and only what changed is sent.
export interface UpdateOrgChartEntityPayload {
  name?: string;
  headEmail?: string | null;
  isActive?: boolean;
}

/** Which of the four entity kinds a screen is working with. */
export type OrgEntityKind = "businessUnit" | "team" | "subTeam" | "unit";

// ---- Org hierarchy ---------------------------------------------------------
//
// Every node below carries TWO identities, and confusing them is the one way
// to get this feature quietly wrong — both are plain integers, so nothing
// complains:
//
//   id        — the entity itself ("Platform", the team)
//   mappingId — the record placing it under one parent ("Platform under AI BU")
//
// The same team can sit under two business units, so it has one `id` and two
// `mappingId`s, with its own children and its own functional head under each.
// That is why creating a sub-team placement takes a business-unit-team's
// mappingId rather than a team's id.
//
// The paired head/active fields follow the same split: `headEmail` and
// `isActive` belong to the entity and are edited on the entity tabs;
// `mappingHeadEmail` and `mappingIsActive` belong to this placement and are
// edited in the hierarchy.
export interface OrgChartNode {
  id: number;
  name: string;
  /** The entity's own head — shown on the entity tabs, not editable here. */
  headEmail: string;
  /** Whether the ENTITY is active. An inactive entity is inactive everywhere. */
  isActive: boolean;
  mappingId: number;
  /** The functional head for THIS placement specifically. */
  mappingHeadEmail: string;
  /** Whether this PLACEMENT is active, independent of the entity. */
  mappingIsActive: boolean;
}

export type OrgChartUnit = OrgChartNode;

export interface OrgChartSubTeam extends OrgChartNode {
  units: OrgChartUnit[];
}

export interface OrgChartTeam extends OrgChartNode {
  subTeams: OrgChartSubTeam[];
}

// The root level has no mapping — a business unit is not placed under
// anything — so it carries entity fields plus its employee count only.
export interface OrgChartBusinessUnit {
  id: number;
  name: string;
  headEmail: string;
  isActive: boolean;
  activeEmployeeCount: number;
  teams: OrgChartTeam[];
}

/** Which level of the tree a placement is being created at. */
export type MappingLevel = "team" | "subTeam" | "unit";

// Create payloads. The parent id differs per level in a way worth reading
// twice: `businessUnitId` is an ENTITY id, while `businessUnitTeamId` and
// `businessUnitTeamSubTeamId` are MAPPING ids.
export interface CreateTeamMappingPayload {
  businessUnitId: number;
  teamId: number;
  headEmail?: string | null;
}

export interface CreateSubTeamMappingPayload {
  businessUnitTeamId: number;
  subTeamId: number;
  headEmail?: string | null;
}

export interface CreateUnitMappingPayload {
  businessUnitTeamSubTeamId: number;
  unitId: number;
  headEmail?: string | null;
}

/** PATCH body for any mapping level — "" clears the head. */
export interface UpdateMappingPayload {
  headEmail?: string | null;
  isActive?: boolean;
}

// A row of GET /employees/basic-info — the option shape for employee pickers.
// The endpoint returns Active and Marked-leaver employees (it excludes only
// fully Left ones), so a Marked-leaver — still employed, just scheduled to
// leave — can legitimately appear and be picked here.
export interface EmployeeBasicInfo {
  employeeId: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  employeeThumbnail?: string | null;
  externalDesignation?: string | null;
}

// The genders the backend stores — people-app's EmployeeGenders, and the
// personal_info column's default 'Not Specified'. "Other" is not one of them.
export const EMPLOYEE_GENDERS = ["Male", "Female", "Not Specified"] as const;

// A row of GET /new-joiners: a candidate whose latest ATS offer is accepted,
// read from the ATS database by the People App backend. Dates are yyyy-MM-dd.
// Country is the ATS's own code (for example "LK"), shown as stored. The
// backend sends "" for a missing name, email, position or type, and null for
// a missing country, location or start date.
export interface NewJoiner {
  offerId: number;
  // The ATS application, which keeps its ID when an offer is resent.
  candidateVacancyId: number;
  firstName: string;
  lastName: string;
  personalEmail: string;
  position: string;
  offerType: string;
  // From the vacancy's job requisition: Internship, Permanent or Consultancy.
  // It picks the onboarding email, never the offer type.
  employmentType: string;
  offerCountry: string | null;
  // The hiring location's name for offerCountry, from the People App; null (or missing,
  // from an older People App) when no active hiring location has that code.
  offerCountryName?: string | null;
  offerLocation: string | null;
  startDate: string | null;
  // The offer's last update: the ATS never changes an offer once accepted.
  acceptedOn: string;
  // Where their onboarding email stands: null until HR saves or sends it.
  onboardingEmailStatus: Exclude<OnboardingEmailStatus, "TEMPLATE"> | null;
  // Where their documents stand: null until the documents step opens.
  documentsStatus: DocumentsStatus | null;
}

// NOT_STARTED: nothing saved. IN_PROGRESS: the joiner is filling it in.
// READY: submitted, waiting for HR. VERIFIED: HR has verified it.
export type DocumentsStatus = "NOT_STARTED" | "IN_PROGRESS" | "READY" | "VERIFIED";

// The personal details a new joiner saved, as the People App's PersonalDetails
// record. A partial save leaves the required strings "". dob is yyyy-MM-dd.
export interface CandidatePersonalDetails {
  title: string;
  firstName: string;
  lastName: string;
  fullName: string;
  nicOrPassport: string;
  dob: string;
  gender: string;
  nationality: string;
  personalPhone: string | null;
  residentNumber: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  stateOrProvince: string | null;
  postalCode: string | null;
  country: string | null;
}

// A file a new joiner uploaded.
export interface NewJoinerDocument {
  name: string;
  // Bytes.
  size: number;
  // "YYYY-MM-DD HH:mm:ss", UTC.
  uploadedOn: string;
}

// A document the joiner's onboarding email asks for, and the file uploaded for it.
export interface NewJoinerRequiredDocument {
  name: string;
  // Null until the joiner uploads one.
  file: NewJoinerDocument | null;
}

// What HR sees of a new joiner's documents step. NOT_OPEN: the step hasn't
// opened yet. verifiedOn is "YYYY-MM-DD HH:mm:ss", UTC.
export interface NewJoinerDocuments {
  status: DocumentsStatus | "NOT_OPEN";
  personalDetails: CandidatePersonalDetails | null;
  // The documents the sent email asks for, in its order.
  documents: NewJoinerRequiredDocument[];
  verifiedBy: string | null;
  verifiedOn: string | null;
  recruiter: string | null;
}

// A file the onboarding email attaches, from its template's storage folder.
export interface OnboardingAttachment {
  name: string;
  // Bytes.
  size: number;
}

// A new joiner's onboarding email, filled in as the People App would send it:
// their country and employment type's template with their name in it.
export interface OnboardingEmail {
  candidateVacancyId: number;
  // The joiner's personal email; "" when the ATS has none.
  to: string;
  cc: string[];
  // Plain text.
  subject: string;
  // HTML, from the template: show it only in a sandboxed frame.
  body: string;
  attachments: OnboardingAttachment[];
  // The documents the email asks the joiner to upload, in order.
  requiredDocuments: string[];
  status: OnboardingEmailStatus;
  // Who sent it and when ("yyyy-MM-dd HH:mm:ss", UTC); null until it is sent.
  sentBy: string | null;
  sentOn: string | null;
  // Non-empty while the People App's debug mode is on: every email it sends
  // then goes only to these addresses, never to the joiner or anyone copied.
  debugRecipients: string[];
}

// TEMPLATE: built from the template, nothing saved. DRAFT: HR's saved draft.
// SENT: as it went out; it can't be changed or sent again.
export type OnboardingEmailStatus = "TEMPLATE" | "DRAFT" | "SENT";

// What HR can change before sending. To and the attachments always come from
// the ATS and the template's folder.
export interface OnboardingEmailDraft {
  subject: string;
  body: string;
  cc: string[];
  // The documents this joiner is asked to upload, in order; the People App
  // keeps them in their own column and checks uploads against them.
  requiredDocuments: string[];
}

// ---- Onboarding email templates (Master Data) ------------------------------

// What HR writes in a template. Plain-text subject; HTML body with
// `<!-- [FIRST_NAME] -->`-style placeholders.
export interface OnboardingEmailTemplateContent {
  subject: string;
  body: string;
  cc: string[];
  // The recruiter's address, or null for none.
  recruiter: string | null;
  // The documents a new joiner must upload, one file each, in this order.
  requiredDocuments: string[];
}

export interface NewOnboardingEmailTemplate extends OnboardingEmailTemplateContent {
  countryCode: string;
  employmentType: string;
}

// `version` is the one the template was read at; the People App refuses the
// change when someone else changed it since. Opaque: send it back unchanged.
export interface OnboardingEmailTemplateChange extends OnboardingEmailTemplateContent {
  version: string;
}

export interface TemplatePreviewRequest {
  subject: string;
  body: string;
  // The list as it stands in the editor, for the Required documents chip.
  requiredDocuments: string[];
}

export interface TemplatePreview {
  subject: string;
  body: string;
}

export interface TemplateFile {
  name: string;
  // Bytes.
  size: number;
  // "YYYY-MM-DD HH:mm:ss", UTC.
  uploadedOn: string;
}

export interface OnboardingEmailTemplateListItem {
  id: number;
  countryCode: string;
  employmentType: string;
  subject: string;
  cc: string[];
  recruiter: string | null;
  fileCount: number;
  updatedBy: string;
  // "YYYY-MM-DD HH:mm:ss", UTC.
  updatedOn: string;
}

export interface OnboardingEmailTemplateView {
  id: number;
  countryCode: string;
  employmentType: string;
  subject: string;
  body: string;
  cc: string[];
  recruiter: string | null;
  files: TemplateFile[];
  requiredDocuments: string[];
  updatedBy: string;
  // "YYYY-MM-DD HH:mm:ss", UTC.
  updatedOn: string;
  version: string;
}

// A country and employment type new joiners are waiting on with no template.
export interface MissingTemplate {
  countryCode: string;
  employmentType: string;
  waiting: number;
  // False when the country isn't a hiring location in the People App yet.
  hasLocation: boolean;
}

// A country new joiners can be hired in: an active hiring location's country.
export interface HiringCountry {
  // As the ATS records it, e.g. "LK".
  code: string;
  // The hiring location's name, e.g. "Sri Lanka".
  name: string;
}

export interface OnboardingEmailTemplateChoices {
  // Sorted by name.
  countries: HiringCountry[];
  employmentTypes: string[];
  missing: MissingTemplate[];
  // New joiners whose country or employment type is unknown.
  unplaced: number;
}
