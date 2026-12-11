// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License. You may obtain a copy at
// http://www.apache.org/licenses/LICENSE-2.0

import { localIsoDate } from "@utils/localDate";
import type { UmtLifecycle, UmtMetadataProduct } from "../api/umtTypes";
import type { UmtCreateUpdateRequest } from "../api/umtUpdates";

export type UmtCreateUpdateType = "regular" | "security" | "cloud-support";
export type UmtCreateIssueType = "bug" | "improvement" | "new-feature";

const NOT_APPLICABLE = "N/A";

const LIFECYCLE_BY_UPDATE_TYPE: Record<UmtCreateUpdateType, UmtLifecycle> = {
  regular: "UpdateLifecycle",
  security: "SecurityUpdateLifecycle",
  "cloud-support": "CloudSupportLifecycle",
};

const ISSUE_TYPE_LABEL: Record<UmtCreateIssueType, string> = {
  bug: "Bug",
  improvement: "Improvement",
  "new-feature": "New Feature",
};

// Regular updates are planned on Thursdays in the source workflow. "Next"
// means a future Thursday even when today is Thursday; the three estimates
// start one week apart and hotfixes may then select any date.
export function nextThursday(): Date {
  const date = new Date();
  const days = (4 - date.getDay() + 7) % 7 || 7;
  date.setDate(date.getDate() + days);
  return date;
}

export function laterDate(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

const INTERNAL_GITHUB_ISSUE_URL_REGEX =
  /^https:\/\/github\.com\/wso2-[A-Za-z0-9-]+\/[A-Za-z0-9-]+\/issues\/[0-9]+$/;

// Whether the value, ignoring surrounding whitespace, is a GitHub issue URL in
// a `wso2-` organisation, such as wso2-enterprise. The `wso2` organisation
// itself does not qualify, and no trailing slash is accepted. A format check
// like the one below.
export function isValidInternalGithubIssueUrl(value: string): boolean {
  return INTERNAL_GITHUB_ISSUE_URL_REGEX.test(value.trim());
}

// A format check only — the backend does the authoritative existence check
// via a real GitHub API call. No trailing slash is accepted.
const GITHUB_ISSUE_URL_REGEX =
  /^https:\/\/github\.com\/[^/]*wso2[^/]*\/[A-Za-z0-9-]+\/issues\/[0-9]+$/;

export function isValidGithubIssueUrl(value: string): boolean {
  return GITHUB_ISSUE_URL_REGEX.test(value.trim());
}

// A security update's issue is tracked in the security-internals repository,
// not in just any WSO2 repository.
const SECURITY_ISSUE_URL_REGEX =
  /^https:\/\/github\.com\/wso2-enterprise\/security-internals\/issues\/[0-9]+$/;

// Checks the form's public-or-security issue field against the rule for the
// update type it belongs to.
export function isValidPublicOrSecurityIssueUrl(updateType: UmtCreateUpdateType, value: string): boolean {
  return updateType === "security" ? SECURITY_ISSUE_URL_REGEX.test(value.trim()) : isValidGithubIssueUrl(value);
}

// A case id must match this format whenever one is present (required
// unless the update is proactive).
//
// Anchored at both ends deliberately: the backend applies this same pattern
// with Pattern.matcher(...).matches(), which is full-string in Java, unlike
// JS .test(). An unanchored client check lets "CS12345-x" through, and
// UpdateManager#createUpdateEntry then skips its case-ID block entirely and
// stores an EMPTY caseId/sysId/wso2CaseId with the ServiceNow lookup never
// run — a 201 with the case reference silently dropped, not a rejection.
const CASE_ID_REGEX = /^CS[0-9]+$/;

export function isValidCaseId(value: string): boolean {
  return CASE_ID_REGEX.test(value.trim());
}

// Every estimate must land on a Thursday unless the update is a hotfix, in
// which case any date is allowed.
export function isValidEstimateDate(date: Date, isHotfix: boolean): boolean {
  return isHotfix || date.getDay() === 4;
}

// Cloud Support has no version selection (its Version field is disabled), so
// unlike every other update type it can't resolve productId by matching a
// version string. Instead it resolves from the selected product's
// single/first metadata row.
export function resolveCreateUpdateProductId(
  products: Record<string, UmtMetadataProduct[]>,
  productName: string | null,
  version: string | null,
  isCloudSupport: boolean,
): number | null {
  if (!productName) return null;
  const rows = products[productName] ?? [];
  if (rows.length === 0) return null;

  if (isCloudSupport) return rows[0].id;
  if (!version) return null;

  const match = rows.find((row) => row.version === version);
  return match?.id ?? null;
}

// A product's base level is the one its updates start from, `X.Y.Z.0.full`,
// which is the level customers are on.
export function umtIsBaseLevelVersion(version: string | null | undefined): boolean {
  return (version ?? "").trim().endsWith(".0.full");
}

export interface UmtCreateUpdateFormValues {
  isProactive: boolean;
  isHotfix: boolean;
  updateType: UmtCreateUpdateType;
  issueType: UmtCreateIssueType;
  caseId: string;
  internalGitIssue: string;
  publicOrSecurityGitIssue: string;
  productId: number | null;
  bestCaseEstimate: Date | null;
  mostLikelyEstimate: Date | null;
  worstCaseEstimate: Date | null;
}

function isValidDate(date: Date | null): boolean {
  return date !== null && !Number.isNaN(date.getTime());
}

// Strict day-after check on calendar dates (not 24h, so it's DST-safe):
// `after` must fall on a later calendar day than `before`. Exported so the
// dialog's inline per-field messages use the exact same rule as the submit
// gate.
export function isAfterDay(before: Date, after: Date): boolean {
  const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return startOfDay(after) > startOfDay(before);
}

// Whether the update is a hotfix. Only a customer-reported update can be: a
// proactive update has no case id to go with one, whatever `isHotfix` holds.
// Both the dates the form accepts and the request sent follow this.
function isHotfixRequired(values: UmtCreateUpdateFormValues): boolean {
  return !values.isProactive && values.isHotfix;
}

export function isCreateUpdateFormValid(values: UmtCreateUpdateFormValues): boolean {
  const hasCaseId = values.isProactive || isValidCaseId(values.caseId);
  // DatePicker reports a truthy but Invalid Date while the user is mid-typing
  // an unparseable value, so a plain null-check isn't enough here.
  const hasValidDates =
    isValidDate(values.bestCaseEstimate) &&
    isValidDate(values.mostLikelyEstimate) &&
    isValidDate(values.worstCaseEstimate);

  // The picker's minDate/shouldDisableDate props only stop a *pick* out of
  // order or off-Thursday — a typed date bypasses both, so the ordering and
  // Thursday rules must also be enforced here at submit time.
  const hasOrderedDates =
    hasValidDates &&
    isAfterDay(values.bestCaseEstimate!, values.mostLikelyEstimate!) &&
    isAfterDay(values.mostLikelyEstimate!, values.worstCaseEstimate!);

  const isHotfix = isHotfixRequired(values);
  const hasThursdayDates =
    hasValidDates &&
    isValidEstimateDate(values.bestCaseEstimate!, isHotfix) &&
    isValidEstimateDate(values.mostLikelyEstimate!, isHotfix) &&
    isValidEstimateDate(values.worstCaseEstimate!, isHotfix);

  return (
    hasCaseId &&
    values.productId !== null &&
    isValidInternalGithubIssueUrl(values.internalGitIssue) &&
    hasValidDates &&
    hasOrderedDates &&
    hasThursdayDates &&
    isValidPublicOrSecurityIssueUrl(values.updateType, values.publicOrSecurityGitIssue)
  );
}

export function buildUmtCreateUpdateRequest(values: UmtCreateUpdateFormValues): UmtCreateUpdateRequest {
  const isSecurityUpdate = values.updateType === "security";

  return {
    caseId: values.isProactive ? NOT_APPLICABLE : values.caseId.trim(),
    internalGitIssue: values.internalGitIssue.trim(),
    securityInternalGitIssue: isSecurityUpdate ? values.publicOrSecurityGitIssue.trim() : NOT_APPLICABLE,
    publicGitIssue: isSecurityUpdate ? NOT_APPLICABLE : values.publicOrSecurityGitIssue.trim(),
    bestCaseEstimate: localIsoDate(values.bestCaseEstimate!),
    mostLikelyEstimate: localIsoDate(values.mostLikelyEstimate!),
    worstCaseEstimate: localIsoDate(values.worstCaseEstimate!),
    issueType: ISSUE_TYPE_LABEL[values.issueType],
    lifecycle: LIFECYCLE_BY_UPDATE_TYPE[values.updateType],
    productId: values.productId!,
    hotfixRequired: isHotfixRequired(values),
  };
}
