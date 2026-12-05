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

// The People App's General information editor, as rules: what an admin can
// change, what each change clears, what's required, what gets sent, and what
// can wait for a later date. The backend (PATCH job-info) is the authority;
// these keep an admin from sending what it would refuse, or what it would
// quietly ignore.
//
// Three places this departs from the People App, each a bug there:
//  - A cleared EPF or agreement end date is sent as "" — what the backend
//    clears on. The People App sent null, which it skips, so the field stayed.
//  - A sub team can't be removed: the backend has no way to clear one, so the
//    People App's "None" and team cascade left the old sub team in place
//    under the new team. Here a sub team, once set, has to be replaced.
//  - Scheduling is offered only when the backend can schedule every change.

import { formatProfileDate } from "@features/my/api/derive";
import type { Employee } from "@features/my/api/types";
import type { ScheduledChange } from "../api/peopleOpsTypes";
import { NO_VALUE, changedRows, type ChangeRow } from "./changeRows";
import { normalizeReason, resignationProblems } from "./resignation";

/** "None" for an office or unit — the backend's clear value for both. */
export const NONE = -1;

/** The statuses an admin can set, in the People App's order. */
export const EMPLOYEE_STATUSES = ["Active", "Left", "Marked leaver", "New joiner"] as const;

const LEAVER_STATUSES = new Set(["Marked leaver", "Left"]);
export const isLeaverStatus = (status: string) => LEAVER_STATUSES.has(status);

export interface GeneralDraft {
  workEmail: string;
  epf: string;
  employmentTypeId: number;
  startDate: string;
  probationEndDate: string;
  agreementEndDate: string;
  /** The earlier employment this one continues; null when it doesn't. */
  continuousServiceRecord: number | null;
  companyId: number;
  /** NONE when the employee has no office. */
  officeId: number;
  workLocation: string;
  houseId: number;
  businessUnitId: number;
  teamId: number;
  /** 0 when there's none. */
  subTeamId: number;
  /** NONE when the employee has no unit. */
  unitId: number;
  leadershipGroupIds: number[];
  careerFunctionId: number;
  designationId: number;
  secondaryJobTitle: string;
  jobRole: string;
  externalDesignation: string;
  managerEmail: string;
  additionalManagerEmails: string[];
  employeeStatus: string;
  finalDayInOffice: string;
  finalDayOfEmployment: string;
  resignationReason: string;
}

const day = (value: string | null | undefined) => (value ?? "").slice(0, 10);
const splitEmails = (raw: string | null | undefined) =>
  (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/** The editor's starting point: the record as it stands. */
export function draftFromEmployee(e: Employee): GeneralDraft {
  return {
    workEmail: e.workEmail ?? "",
    epf: e.epf ?? "",
    employmentTypeId: e.employmentTypeId ?? 0,
    startDate: day(e.startDate),
    probationEndDate: day(e.probationEndDate),
    agreementEndDate: day(e.agreementEndDate),
    continuousServiceRecord: e.continuousServiceRecord ?? null,
    companyId: e.companyId ?? 0,
    officeId: e.officeId ?? NONE,
    workLocation: e.workLocation ?? "",
    houseId: e.houseId ?? 0,
    businessUnitId: e.businessUnitId ?? 0,
    teamId: e.teamId ?? 0,
    subTeamId: e.subTeamId ?? 0,
    unitId: e.unitId ?? NONE,
    leadershipGroupIds: [...(e.leadershipGroupIds ?? [])],
    careerFunctionId: e.careerFunctionId ?? 0,
    designationId: e.designationId ?? 0,
    secondaryJobTitle: e.secondaryJobTitle ?? "",
    jobRole: e.jobRole ?? "",
    externalDesignation: e.externalDesignation ?? "",
    managerEmail: e.managerEmail ?? "",
    additionalManagerEmails: splitEmails(e.additionalManagerEmails),
    employeeStatus: e.employeeStatus ?? "",
    finalDayInOffice: day(e.finalDayInOffice),
    finalDayOfEmployment: day(e.finalDayOfEmployment),
    resignationReason: e.resignationReason ?? "",
  };
}

// ---- Cascades --------------------------------------------------------------
// Choosing a parent clears what sat under the old one, so a child can never be
// saved under a parent it doesn't belong to.

export function setBusinessUnit(d: GeneralDraft, id: number): GeneralDraft {
  if (id === d.businessUnitId) return d;
  return { ...d, businessUnitId: id, teamId: 0, subTeamId: 0, unitId: NONE };
}

export function setTeam(d: GeneralDraft, id: number): GeneralDraft {
  if (id === d.teamId) return d;
  return { ...d, teamId: id, subTeamId: 0, unitId: NONE };
}

export function setSubTeam(d: GeneralDraft, id: number): GeneralDraft {
  if (id === d.subTeamId) return d;
  return { ...d, subTeamId: id, unitId: NONE };
}

export function setCareerFunction(d: GeneralDraft, id: number): GeneralDraft {
  if (id === d.careerFunctionId) return d;
  return { ...d, careerFunctionId: id, designationId: 0 };
}

/** A work location belongs to the company, so a new company clears it too. */
export function setCompany(d: GeneralDraft, id: number): GeneralDraft {
  if (id === d.companyId) return d;
  return { ...d, companyId: id, officeId: NONE, workLocation: "" };
}

/**
 * A new status. The leaver details are cleared unless it's Left — Marked
 * leaver starts a fresh departure even from Left, so an earlier one's details
 * don't carry over.
 */
export function setStatus(d: GeneralDraft, status: string): GeneralDraft {
  if (status === d.employeeStatus) return d;
  if (status === "Left") return { ...d, employeeStatus: status };
  return { ...d, employeeStatus: status, finalDayInOffice: "", finalDayOfEmployment: "", resignationReason: "" };
}

// ---- Employment types ------------------------------------------------------

export interface EmploymentKind {
  isPermanent: boolean;
  isProbation: boolean;
  isFixedTerm: boolean;
  isInternship: boolean;
  /** Internship, consultancy and fixed term carry an agreement end date. */
  hasAgreementEndDate: boolean;
}

export function employmentKind(name: string | null | undefined): EmploymentKind {
  const n = (name ?? "").trim();
  return {
    isPermanent: /^permanent$/i.test(n),
    isProbation: /^probation$/i.test(n),
    isFixedTerm: /^fixed\s+term\s+contract$/i.test(n),
    isInternship: /^internship$/i.test(n),
    hasAgreementEndDate: /\b(internship|consult(ancy|ant)?|fixed\s+term)\b/i.test(n),
  };
}

/** Permanent and Probation always have a probation end date; other types only when added. */
export const hasProbationByType = (k: EmploymentKind) => k.isPermanent || k.isProbation;

/** The months an internship can run, and the People App's default. */
export const INTERNSHIP_MONTHS = Array.from({ length: 10 }, (_, i) => i + 3);
export const DEFAULT_INTERNSHIP_MONTHS = 6;

/**
 * A calendar date some months on, held to the month's last day when it's
 * shorter — 31 Jan plus a month is 28 Feb, as the People App's dayjs has it.
 */
export function addMonths(iso: string, months: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const target = new Date(y, mo + months, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(Math.min(d, lastDay))}`;
}

/**
 * A new employment type, and what it takes with it. A date the new type
 * doesn't use goes — unless it's one the record already holds (`saved`):
 * that's kept, and said so, because an admin may still want either date. The
 * confirmation offers to clear each one (see keptDates). An internship always
 * gets its agreement end date six months on.
 */
export function setEmploymentType(
  d: GeneralDraft,
  id: number,
  nameOf: (id: number) => string | undefined,
  /** The record's own dates: only those are kept — never one this edit made, such as an internship's. */
  { saved }: { saved?: Pick<GeneralDraft, KeptDateField> } = {},
): { draft: GeneralDraft; internshipMonths: number } {
  if (id === d.employmentTypeId) return { draft: d, internshipMonths: 0 };
  const was = employmentKind(nameOf(d.employmentTypeId));
  const next = employmentKind(nameOf(id));
  const keeps = (field: KeptDateField) => Boolean(saved && d[field] && d[field] === saved[field]);
  let draft: GeneralDraft = { ...d, employmentTypeId: id };
  if ((!hasProbationByType(next) || !hasProbationByType(was)) && !keeps("probationEndDate")) {
    draft = { ...draft, probationEndDate: "" };
  }
  // A joiner moved off Internship loses the end date it worked out, as the
  // People App's onboarding did: a fixed-term contract's end is its own date,
  // to be typed, not start + internship length. An
  // edited record (`saved`) keeps it, as it keeps its other dates.
  if (was.isInternship && !saved) draft = { ...draft, agreementEndDate: "" };
  if (next.isInternship) {
    const end = addMonths(draft.startDate, DEFAULT_INTERNSHIP_MONTHS);
    return {
      draft: end ? { ...draft, agreementEndDate: end } : draft,
      internshipMonths: DEFAULT_INTERNSHIP_MONTHS,
    };
  }
  if (!next.hasAgreementEndDate && !keeps("agreementEndDate")) draft = { ...draft, agreementEndDate: "" };
  return { draft, internshipMonths: 0 };
}

/**
 * Whether an admin can clear a saved agreement end date — now, or on a date.
 *
 * Needs People App backend 1.4.3 or later. Before it, the backend checked the
 * field against a full date, refusing "" before its own "empty clears it" code
 * ran (types.bal, UpdateEmployeeJobInfoPayload.agreementEndDate), and a
 * scheduled "" wasn't turned into a clear (utils.bal, toSchedulableColumns).
 * 1.4.3 treats it as the probation end date was already treated, so this
 * release must follow that backend's.
 */
export const AGREEMENT_END_CLEARABLE = true;

export type KeptDateField = "probationEndDate" | "agreementEndDate";

export interface KeptDate {
  field: KeptDateField;
  /** As the confirmation says it — "probation end date". */
  label: string;
  date: string;
  /** Whether the confirmation can offer to clear it. */
  clearable: boolean;
}

/**
 * The saved dates an employment-type change keeps although the new type
 * doesn't use them by type — listed in the confirmation, with the offer to
 * clear each one the backend can clear.
 */
export function keptDates(
  before: GeneralDraft,
  after: GeneralDraft,
  nameOf: (id: number) => string | undefined,
): KeptDate[] {
  if (after.employmentTypeId === before.employmentTypeId) return [];
  const kind = employmentKind(nameOf(after.employmentTypeId));
  const unchanged = (field: KeptDateField) => Boolean(after[field]) && after[field] === before[field];
  const kept: KeptDate[] = [];
  if (!hasProbationByType(kind) && unchanged("probationEndDate")) {
    kept.push({ field: "probationEndDate", label: "probation end date", date: after.probationEndDate, clearable: true });
  }
  if (!kind.hasAgreementEndDate && unchanged("agreementEndDate")) {
    kept.push({
      field: "agreementEndDate",
      label: "agreement end date",
      date: after.agreementEndDate,
      clearable: AGREEMENT_END_CLEARABLE,
    });
  }
  return kept;
}

/** The changes, with the kept dates the admin chose to clear cleared. */
export function withClears(changes: JobInfoChanges, clears: KeptDateField[]): JobInfoChanges {
  return clears.reduce<JobInfoChanges>((acc, field) => ({ ...acc, [field]: "" }), changes);
}

/**
 * The probation end date the work location implies — start date plus its
 * probation period — filled in only when there's none. A date already there
 * may have been set by hand, and is never overwritten.
 */
export function fillProbation(d: GeneralDraft, probationMonths: number | null | undefined): GeneralDraft {
  if (d.probationEndDate || probationMonths == null) return d;
  const end = addMonths(d.startDate, probationMonths);
  return end ? { ...d, probationEndDate: end } : d;
}

// ---- What gets sent ------------------------------------------------------

export interface JobInfoChanges {
  epf?: string;
  workEmail?: string;
  workLocation?: string;
  startDate?: string;
  secondaryJobTitle?: string;
  jobRole?: string;
  externalDesignation?: string;
  managerEmail?: string;
  additionalManagerEmails?: string[];
  probationEndDate?: string;
  agreementEndDate?: string;
  employmentTypeId?: number;
  designationId?: number;
  companyId?: number;
  officeId?: number;
  teamId?: number;
  subTeamId?: number;
  businessUnitId?: number;
  unitId?: number;
  houseId?: number;
  leadershipGroupIds?: number[];
  continuousServiceRecord?: number;
  employeeStatus?: string;
  finalDayInOffice?: string;
  finalDayOfEmployment?: string;
  resignationReason?: string;
}

type TextField =
  | "epf"
  | "workLocation"
  | "startDate"
  | "secondaryJobTitle"
  | "jobRole"
  | "externalDesignation"
  | "managerEmail"
  | "probationEndDate"
  | "agreementEndDate";
type IdField =
  | "employmentTypeId"
  | "designationId"
  | "companyId"
  | "officeId"
  | "teamId"
  | "subTeamId"
  | "businessUnitId"
  | "unitId"
  | "houseId";

// In the editor's order, so the confirmation reads the way the form does.
const FIELD_ORDER: { key: keyof JobInfoChanges; kind: "text" | "id" | "email" | "leads" | "groups" | "link" }[] = [
  { key: "workEmail", kind: "email" },
  { key: "epf", kind: "text" },
  { key: "employmentTypeId", kind: "id" },
  { key: "startDate", kind: "text" },
  { key: "probationEndDate", kind: "text" },
  { key: "agreementEndDate", kind: "text" },
  { key: "continuousServiceRecord", kind: "link" },
  { key: "companyId", kind: "id" },
  { key: "officeId", kind: "id" },
  { key: "workLocation", kind: "text" },
  { key: "houseId", kind: "id" },
  { key: "businessUnitId", kind: "id" },
  { key: "teamId", kind: "id" },
  { key: "subTeamId", kind: "id" },
  { key: "unitId", kind: "id" },
  { key: "leadershipGroupIds", kind: "groups" },
  { key: "designationId", kind: "id" },
  { key: "secondaryJobTitle", kind: "text" },
  { key: "jobRole", kind: "text" },
  { key: "externalDesignation", kind: "text" },
  { key: "managerEmail", kind: "text" },
  { key: "additionalManagerEmails", kind: "leads" },
];

const sameSet = <T>(a: T[], b: T[]) => {
  const sa = new Set(a);
  return sa.size === new Set(b).size && b.every((x) => sa.has(x));
};
const email = (value: string) => value.trim().toLowerCase();

/**
 * Only what changed. Text is sent trimmed and "" clears; ids are sent as
 * chosen, NONE included. A sub team is never sent empty — there's no clear
 * for it, and generalProblems stops the save first. Becoming a leaver sends
 * the three leaver details with the status, which the backend requires.
 */
export function generalChanges(before: GeneralDraft, after: GeneralDraft): JobInfoChanges {
  const changes: Record<string, unknown> = {};
  for (const { key, kind } of FIELD_ORDER) {
    if (kind === "text") {
      const k = key as TextField;
      if (after[k].trim() !== before[k].trim()) changes[k] = after[k].trim();
    } else if (kind === "email") {
      if (email(after.workEmail) !== email(before.workEmail)) changes.workEmail = email(after.workEmail);
    } else if (kind === "id") {
      const k = key as IdField;
      if (after[k] !== before[k] && (k !== "subTeamId" || after.subTeamId > 0)) changes[k] = after[k];
    } else if (kind === "groups") {
      if (!sameSet(after.leadershipGroupIds, before.leadershipGroupIds)) {
        changes.leadershipGroupIds = [...after.leadershipGroupIds];
      }
    } else if (kind === "leads") {
      const leads = after.additionalManagerEmails.map(email);
      if (!sameSet(leads, before.additionalManagerEmails.map(email))) changes.additionalManagerEmails = leads;
    } else if (after.continuousServiceRecord !== before.continuousServiceRecord) {
      changes.continuousServiceRecord = after.continuousServiceRecord ?? NONE;
    }
  }
  return withStatus(before, after, changes as JobInfoChanges);
}

function withStatus(before: GeneralDraft, after: GeneralDraft, changes: JobInfoChanges): JobInfoChanges {
  if (after.employeeStatus !== before.employeeStatus) {
    changes.employeeStatus = after.employeeStatus;
    if (isLeaverStatus(after.employeeStatus)) {
      changes.finalDayInOffice = after.finalDayInOffice;
      changes.finalDayOfEmployment = after.finalDayOfEmployment;
      changes.resignationReason = normalizeReason(after.resignationReason) ?? "";
    }
  }
  return changes;
}

/** Whether the status is changing to Marked leaver or Left — the leaver details are asked for then. */
export const isBecomingLeaver = (before: GeneralDraft, after: GeneralDraft) =>
  after.employeeStatus !== before.employeeStatus && isLeaverStatus(after.employeeStatus);

// ---- What's wrong --------------------------------------------------------

export type GeneralProblems = Partial<Record<keyof GeneralDraft, string>>;

export interface ProblemContext {
  /** Whether the chosen team has sub teams; undefined while they load. */
  teamHasSubTeams?: boolean;
  /** Leadership attributes that can no longer be given, by id. */
  inactiveLeadership?: Map<number, string>;
  /**
   * Onboarding: a joiner's account may not exist yet, so the work email can
   * be left empty — and the backend fills in its shared placeholder, which
   * mustn't be typed by hand.
   */
  workEmailOptional?: boolean;
  /** Onboarding: the backend assigns the house, so there's none to ask for. */
  houseAssigned?: boolean;
}

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** The backend's shared work emails: for joiners without an account, and former employees without one on record. */
export const PLACEHOLDER_WORK_EMAILS = new Set(["future-joiner@wso2.com", "ex-employee@wso2.com"]);

/** The People App's job-info rules, field by field; empty when it can be saved. */
export function generalProblems(before: GeneralDraft, after: GeneralDraft, ctx: ProblemContext = {}): GeneralProblems {
  const p: GeneralProblems = {};
  const workEmail = after.workEmail.trim();
  if (!workEmail) {
    if (!ctx.workEmailOptional) p.workEmail = "Work email is required";
  } else if (!EMAIL_PATTERN.test(workEmail)) p.workEmail = "Invalid email format";
  else if (workEmail.length > 254) p.workEmail = "Email must be at most 254 characters";
  else if (ctx.workEmailOptional && PLACEHOLDER_WORK_EMAILS.has(workEmail.toLowerCase())) {
    p.workEmail = "Leave the work email empty when the account is not created yet";
  }
  if (after.epf.trim().length > 45) p.epf = "EPF must be at most 45 characters";
  if (!(after.employmentTypeId > 0)) p.employmentTypeId = "Employment type is required";
  if (!after.startDate) p.startDate = "Start date is required";
  if (!(after.companyId > 0)) p.companyId = "Company is required";
  if (!after.workLocation.trim()) p.workLocation = "Work location is required";
  if (!ctx.houseAssigned && !(after.houseId > 0)) p.houseId = "House is required";
  if (!(after.businessUnitId > 0)) p.businessUnitId = "Product group is required";
  if (!(after.teamId > 0)) p.teamId = "Team is required";
  if (before.subTeamId > 0 && after.subTeamId === 0) {
    p.subTeamId =
      ctx.teamHasSubTeams === false
        ? "This team has no sub teams, and a sub team can't be removed once set, so this move can't be saved here yet"
        : "Choose a sub team — a sub team can't be removed once set";
  }
  if (!(after.careerFunctionId > 0)) p.careerFunctionId = "Career function is required";
  if (!(after.designationId > 0)) p.designationId = "Designation is required";
  // Only for a backend before 1.4.3, which couldn't clear one (see AGREEMENT_END_CLEARABLE).
  if (!AGREEMENT_END_CLEARABLE && before.agreementEndDate && !after.agreementEndDate) {
    p.agreementEndDate = "An agreement end date can't be removed, only changed";
  }
  // The column's size and the backend's limit. The People App's onboarding
  // form said 20, which blocked every edit of a record with a longer title.
  if (after.secondaryJobTitle.trim().length > 100) {
    p.secondaryJobTitle = "Secondary job title must be at most 100 characters";
  }
  if (after.jobRole.trim().length > 100) p.jobRole = "Job role must be at most 100 characters";
  if (after.externalDesignation.trim().length > 100) {
    p.externalDesignation = "External designation must be at most 100 characters";
  }
  if (!after.managerEmail.trim()) p.managerEmail = "Lead email is required";
  if (after.additionalManagerEmails.some((e) => !EMAIL_PATTERN.test(e.trim()))) {
    p.additionalManagerEmails = "Invalid email format";
  }
  // Only once they're being changed: unchanged, they aren't sent.
  if (!sameSet(after.leadershipGroupIds, before.leadershipGroupIds)) {
    const retired = after.leadershipGroupIds
      .map((id) => ctx.inactiveLeadership?.get(id))
      .filter((name): name is string => Boolean(name));
    if (retired.length > 0) {
      p.leadershipGroupIds = `${retired.join(", ")} can no longer be given — remove ${retired.length === 1 ? "it" : "them"} to save`;
    }
  }
  if (isBecomingLeaver(before, after)) {
    const leaver = resignationProblems({
      finalDayInOffice: after.finalDayInOffice,
      finalDayOfEmployment: after.finalDayOfEmployment,
      reason: after.resignationReason,
    });
    if (leaver.finalDayInOffice) p.finalDayInOffice = leaver.finalDayInOffice;
    if (leaver.finalDayOfEmployment) p.finalDayOfEmployment = leaver.finalDayOfEmployment;
    if (leaver.reason) p.resignationReason = leaver.reason;
  }
  return p;
}

// ---- How the changes read ------------------------------------------------

export const FIELD_LABELS: Record<keyof JobInfoChanges, string> = {
  epf: "EPF",
  workEmail: "Work email",
  workLocation: "Work location",
  startDate: "Start date",
  secondaryJobTitle: "Secondary job title",
  jobRole: "Job role",
  externalDesignation: "External designation",
  managerEmail: "Lead",
  additionalManagerEmails: "Additional leads",
  probationEndDate: "Probation end date",
  agreementEndDate: "Agreement end date",
  employmentTypeId: "Employment type",
  designationId: "Designation",
  companyId: "Company",
  officeId: "Office",
  teamId: "Team",
  subTeamId: "Sub team",
  businessUnitId: "Product group",
  unitId: "Unit",
  houseId: "House",
  leadershipGroupIds: "Leadership attributes",
  continuousServiceRecord: "Continuous service record",
  employeeStatus: "Employee status",
  finalDayInOffice: "Last day in office",
  finalDayOfEmployment: "Final day of employment",
  resignationReason: "Resignation reason",
};

/** Names for the ids being changed to, from the lists the editor offered. */
export interface ChangeNames {
  of: (field: IdField, id: number) => string | undefined;
  leadership: (id: number) => string | undefined;
  /** An earlier employment's Employee ID, by its `employee.id`. */
  serviceRecord: (id: number) => string | undefined;
}

const DATE_FIELDS = new Set<keyof JobInfoChanges>([
  "startDate",
  "probationEndDate",
  "agreementEndDate",
  "finalDayInOffice",
  "finalDayOfEmployment",
]);

// What the record already shows by name, so a changed id's old value never
// depends on a list that has since narrowed under a new parent.
const RECORD_NAMES: Partial<Record<IdField, (e: Employee) => string | null>> = {
  employmentTypeId: (e) => e.employmentType,
  designationId: (e) => e.designation,
  companyId: (e) => e.company,
  officeId: (e) => e.office,
  teamId: (e) => e.team,
  subTeamId: (e) => e.subTeam,
  businessUnitId: (e) => e.businessUnit,
  unitId: (e) => e.unit,
  houseId: (e) => e.house,
};

/** Each change as the confirmation lists it, before → after, by name. */
export function generalChangeRows(
  employee: Employee,
  before: GeneralDraft,
  changes: JobInfoChanges,
  names: ChangeNames,
): ChangeRow[] {
  const text = (v: string | null | undefined) => (v && v.trim() ? v.trim() : NO_VALUE);
  const rows: ChangeRow[] = [];
  for (const key of Object.keys(changes) as (keyof JobInfoChanges)[]) {
    const label = FIELD_LABELS[key];
    const to = changes[key];
    if (key in RECORD_NAMES) {
      const field = key as IdField;
      const id = to as number;
      rows.push({
        label,
        from: text(RECORD_NAMES[field]?.(employee)),
        to: id > 0 ? (names.of(field, id) ?? String(id)) : NO_VALUE,
      });
    } else if (key === "leadershipGroupIds") {
      rows.push({
        label,
        from: text(employee.leadershipGroups),
        to: text((to as number[]).map((id) => names.leadership(id) ?? String(id)).join(", ")),
      });
    } else if (key === "additionalManagerEmails") {
      rows.push({ label, from: text(before.additionalManagerEmails.join(", ")), to: text((to as string[]).join(", ")) });
    } else if (key === "continuousServiceRecord") {
      const link = (id: number | null) => (id && id > 0 ? (names.serviceRecord(id) ?? String(id)) : NO_VALUE);
      rows.push({ label, from: link(before.continuousServiceRecord), to: link(to as number) });
    } else if (DATE_FIELDS.has(key)) {
      rows.push({
        label,
        from: formatProfileDate(before[key as keyof GeneralDraft] as string, NO_VALUE),
        to: formatProfileDate(to as string, NO_VALUE),
      });
    } else {
      rows.push({ label, from: text(before[key as keyof GeneralDraft] as string), to: text(to as string) });
    }
  }
  return changedRows(rows);
}

// ---- Scheduling ----------------------------------------------------------

// The column each field is stored under, which is how a scheduled change
// records it — so a clash with one already queued can be spotted. Also the
// backend's list of what can be scheduled at all: leadership attributes, the
// relocation link, the status and the leaver details can't.
const SCHEDULABLE_COLUMNS: Partial<Record<keyof JobInfoChanges, string>> = {
  epf: "epf",
  companyId: "company_id",
  workLocation: "work_location",
  workEmail: "work_email",
  startDate: "start_date",
  secondaryJobTitle: "secondary_job_title",
  jobRole: "job_role",
  externalDesignation: "external_designation",
  managerEmail: "manager_email",
  probationEndDate: "probation_end_date",
  agreementEndDate: "agreement_end_date",
  employmentTypeId: "employment_type_id",
  designationId: "designation_id",
  officeId: "office_id",
  teamId: "team_id",
  subTeamId: "sub_team_id",
  businessUnitId: "business_unit_id",
  unitId: "unit_id",
  houseId: "house_id",
  additionalManagerEmails: "additional_manager_emails",
};

// The clears a scheduled change can carry: the backend turns these "" into
// NULL when it stores one. Any other scheduled "" is stored as it is.
//
// Office and unit "None" (NONE, -1) are schedulable too: People App backend
// 1.4.3 stores a scheduled -1 for either as NULL, and its scheduler writes an
// earlier-queued -1 as NULL too. Before 1.4.3 the -1 was
// written as is on the effective date and failed the foreign key — so this
// release must follow that backend's (as AGREEMENT_END_CLEARABLE does).
const SCHEDULABLE_CLEARS = new Set<keyof JobInfoChanges>([
  "probationEndDate",
  ...(AGREEMENT_END_CLEARABLE ? (["agreementEndDate"] as const) : []),
]);

const schedulableField = (key: keyof JobInfoChanges, value: unknown) =>
  key in SCHEDULABLE_COLUMNS && (value !== "" || SCHEDULABLE_CLEARS.has(key));

/**
 * Whether the backend can hold these changes for a later date: every field on
 * its list, and no clear it can't turn into one (SCHEDULABLE_CLEARS).
 */
export function canSchedule(changes: JobInfoChanges): boolean {
  const keys = Object.keys(changes) as (keyof JobInfoChanges)[];
  return keys.length > 0 && keys.every((key) => schedulableField(key, changes[key]));
}

/** The changes that keep an edit from being scheduled, by label. */
export function unschedulable(changes: JobInfoChanges): string[] {
  return (Object.keys(changes) as (keyof JobInfoChanges)[])
    .filter((key) => !schedulableField(key, changes[key]))
    .map((key) => FIELD_LABELS[key]);
}

/**
 * What becomes of the queued change, said in the confirmation. The scheduler
 * applies a change only while its fields still hold what they held when it
 * was scheduled, so whichever lands first wins and the other is skipped
 * (reported as superseded in its summary email).
 */
export function queuedChangeNote(fields: string[], mode: "now" | "later"): string | null {
  if (fields.length === 0) return null;
  const one = fields.length === 1;
  const queued = `${fields.join(", ")} ${one ? "already has a change" : "already have changes"} scheduled.`;
  return mode === "now"
    ? `${queued} Changing ${one ? "it" : "them"} now means ${one ? "that change" : "those changes"} will be skipped ` +
        `on ${one ? "its date" : "their dates"}.`
    : `${queued} Only the earlier change will apply; the later one will be skipped.`;
}

/**
 * The fields in this edit that already have a change queued. Not a block, but
 * only one of the two will apply (queuedChangeNote).
 */
export function scheduleConflicts(changes: JobInfoChanges, pending: ScheduledChange[]): string[] {
  const queued = new Set(pending.flatMap((change) => Object.keys(change.changes ?? {})));
  return (Object.keys(changes) as (keyof JobInfoChanges)[])
    .filter((key) => {
      const column = SCHEDULABLE_COLUMNS[key];
      return column ? queued.has(column) : false;
    })
    .map((key) => FIELD_LABELS[key]);
}
