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

import type { ActivitySummary, IndustryMapping } from "./adminTypes";

/** ISAC's route tags, as the screens they belong to. */
const FEATURES: Record<string, string> = {
  dashboard: "Dashboard", companies: "Companies", "nl-query": "Ask AI", campaigns: "Campaigns",
  uploads: "Data Upload", "sf-accounts": "SF Accounts", certifications: "Certifications",
  "pardot-leads": "Pardot Leads", "pardot-snapshots": "Pardot Snapshots",
  "linkedin-campaigns": "LinkedIn Campaigns", "linkedin-stats": "LinkedIn Stats",
  "g2-intent": "G2 Intent", contacts: "Contacts", admin: "Admin", sync: "Sync",
  trends: "Trends", "data-imports": "Data Imports", users: "Users",
  "lead-enrichment": "Leads", "company-enrichment": "Company Enrichment",
  "contact-enrichment": "Contact Enrichment", "crm-sync": "CRM Sync",
  outreach: "Outreach", countries: "Countries", "activity-logs": "Activity Log",
};
const ACTIONS: Record<string, string> = {
  view: "View", create: "Create", update: "Update", delete: "Delete",
  upload: "Upload", sync: "Sync", query: "Ask AI", generate: "Generate",
};

export const featureLabel = (tag: string | null) => (tag ? FEATURES[tag] ?? tag : "—");
export const actionLabel = (action: string | null) => (action ? ACTIONS[action] ?? action : "—");

/** "2h 15m", "45m", "<1m". Minutes are rounded first, so it never reads "1h 60m". */
export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return "0m";
  if (seconds < 60) return "<1m";
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  return h > 0 ? `${h}h ${minutes % 60}m` : `${minutes}m`;
}

/** Change against the previous period, in whole percent; null with nothing to compare. */
export function percentChange(current: number, previous: number): number | null {
  return previous ? Math.round(((current - previous) / previous) * 100) : null;
}

/** The date `days` ago, as YYYY-MM-DD. */
export function sinceDate(days: number, now = Date.now()): string {
  return new Date(now - days * 86_400_000).toISOString().slice(0, 10);
}

const dayLabel = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** The trend's points: per day for two weeks or less, else per week. */
export function trendPoints(s: ActivitySummary): { label: string; actions: number; users: number; newUsers?: number }[] {
  return s.period_days <= 14
    ? s.daily_usage.map((d) => ({ label: dayLabel(d.date), actions: d.count, users: d.users }))
    : s.weekly.map((w) => ({ label: `w/c ${dayLabel(w.week_start)}`, actions: w.requests, users: w.active_users, newUsers: w.new_users }));
}

/** First signed in during the period. */
export function isNewUser(firstSeen: string | null, periodDays: number, now = Date.now()): boolean {
  return !!firstSeen && new Date(firstSeen).getTime() >= now - periodDays * 86_400_000;
}

const REASONS: Record<string, string> = {
  nothing_to_send: "nothing to send",
  already_synced: "already synced",
  already_queued: "already queued",
};

/** "12 already synced, 3 nothing to send", or "none". */
export function skippedText(reasons?: Record<string, number>): string {
  const parts = Object.entries(reasons ?? {})
    .filter(([, n]) => n)
    .map(([k, n]) => `${n.toLocaleString()} ${REASONS[k] ?? k.replace(/_/g, " ")}`);
  return parts.length ? parts.join(", ") : "none";
}

/** The batch size ISAC accepts, from whatever was typed. */
export const clampCount = (n: number, max: number) => Math.min(max, Math.max(1, Math.floor(n) || 0));

export interface IndustryHit {
  industry: string;
  via: string;
  /** False when Salesforce no longer has the value: ISAC then sends nothing, without trying a shorter code. */
  active: boolean;
}

/**
 * The mapping a NAICS code resolves to, as ISAC resolves it: the longest mapped prefix.
 * NAICS sectors are two digits, so no prefix is shorter.
 */
export function resolveIndustry(data: IndustryMapping, code: string): IndustryHit | null {
  const owner = new Map<string, { industry: string; active: boolean }>();
  data.industries.forEach((i) => i.prefixes.forEach((p) => owner.set(p.prefix, { industry: i.name, active: i.active !== false })));
  for (let n = Math.min(code.length, 6); n >= 2; n--) {
    const hit = owner.get(code.slice(0, n));
    if (hit) return { ...hit, via: code.slice(0, n) };
  }
  return null;
}

/** What a mapped code resolves to once it is removed: the longest shorter mapped code. */
export function fallbackFor(data: IndustryMapping, code: string): IndustryHit | null {
  return code.length > 2 ? resolveIndustry(data, code.slice(0, -1)) : null;
}
