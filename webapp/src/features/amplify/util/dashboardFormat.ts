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

import type { DashboardAnnouncement, DashboardReach, PostEngagement, DashboardCampaignDetail, DashboardCampaignMember, GroupSort, ScorecardMeasure, SortDir } from "../api/amplifyTypes";

/** A whole number with thousands separators. */
export function num(n: number | null | undefined): string {
  return (n ?? 0).toLocaleString("en-US");
}

/** A large count in short form, as the reach tiles show it: 412k, 1.2M; under 10,000 in full (9,850). */
export function compactNum(n: number | null | undefined): string {
  const v = n ?? 0;
  if (Math.abs(v) >= 1_000_000) return `${(Math.round(v / 100_000) / 10).toLocaleString("en-US")}M`;
  if (Math.abs(v) >= 10_000) return `${Math.round(v / 1000).toLocaleString("en-US")}k`;
  return num(v);
}

/** The note under reach: approximate, and measured only for the people who allowed it. */
export function reachNote(consenting: number | null | undefined, when = "this month"): string {
  return `Reach is approximate: it counts only employees who allowed it in My points & Coins (${num(consenting)} ${when}).`;
}

/** A 0..1 rate as a whole percent, e.g. 0.667 -> "67%"; "<1%" when some but under half a percent, as `percentOf`. */
export function rate(r: number | null | undefined): string {
  const p = Math.round((r ?? 0) * 100);
  return p === 0 && (r ?? 0) > 0 ? "<1%" : `${p}%`;
}

/** The rank cell of a leaderboard row: "–" for someone with no points yet, who isn't really ranked. */
export function rankLabel(rank: number, points: number): string {
  return points > 0 ? String(rank) : "–";
}

/** part / whole as a whole percent, "-" when there is no whole, "<1%" when some but under half a percent. */
export function percentOf(part: number, whole: number | null | undefined): string {
  if (!whole) return "-";
  const p = Math.round((part / whole) * 100);
  return p === 0 && part > 0 ? "<1%" : `${p}%`;
}

/** This period against the one before: "+23 vs previous", "same as previous", "-4 vs previous". */
export function deltaText(now: number, before: number, noun = "previous period"): string {
  const d = now - before;
  if (d === 0) return `same as ${noun}`;
  return `${d > 0 ? "+" : "-"}${num(Math.abs(d))} vs ${noun}`;
}

/** Percent change between two counts, "-" when there is nothing to compare with. */
export function changePercent(now: number, before: number): string {
  if (before <= 0) return "-";
  const c = Math.round(((now - before) / before) * 100);
  return `${c >= 0 ? "+" : "-"}${Math.abs(c)}%`;
}

/** An ISO timestamp as "Oct 21". */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** Whether a reach object carries the counts on employees' own LinkedIn posts (absent from an older API). */
export function hasPostCounts(r: DashboardReach | null | undefined): r is DashboardReach {
  return !!r && (r.reactions !== undefined || r.comments !== undefined || r.reshares !== undefined);
}

/** A `YYYY-MM-DD` UTC day as "Dec 18" (no timezone shift), or "" when it isn't one. */
export function utcDayShort(day: string | null | undefined): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const d = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;

/** An employee's post counts in one line: "12 reactions · 3 comments · 2 reshares · 840 views". */
export function postCountsLine(p: PostEngagement): string {
  return [
    plural(p.reactions, "reaction", "reactions"),
    plural(p.comments, "comment", "comments"),
    plural(p.reshares, "reshare", "reshares"),
    plural(p.impressions, "view", "views"),
  ].join(" · ");
}

/** An ISO timestamp as "Oct 21" in the reader's timezone, or "" when it isn't a date. */
export function localShortDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** An ISO timestamp as "Nov 20, 2026" in the reader's locale and timezone, or "" when it isn't a date. */
export function fullDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/** Up to two initials for an avatar, e.g. "Jane van Doe" -> "JD"; "?" for a blank name. */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "")).toUpperCase() || "?";
}

/** "Oct 2026" for the month an ISO date falls in (UTC). */
export function monthLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

/** "Oct 20 - Nov 19" for a post's window. */
export function windowText(opensAt: string, closesAt: string): string {
  return `${shortDate(opensAt)} – ${shortDate(closesAt)}`;
}

/** The Novera announcement's state in words. Queued means the outbox is still retrying it. */
export function announcementLabel(a: DashboardAnnouncement | undefined): string {
  if (!a || a.status === "NONE") return "Not announced";
  if (a.status === "SENT") return "Sent";
  if (a.status === "FAILED") return "Failed after retries";
  return a.attempts && a.attempts > 0 ? `Retrying · attempt ${a.attempts}` : "Queued";
}

/**
 * How many people saw a sent card: "Seen 312 / 900 (35%)". Null when there is nothing to show: not sent, or Novera
 * hasn't reported a seen count or a recipient count yet (never a misleading "Seen 0").
 */
export function seenText(a: DashboardAnnouncement | undefined): string | null {
  if (!a || a.status !== "SENT" || typeof a.seen !== "number" || typeof a.recipients !== "number" || a.recipients <= 0) {
    return null;
  }
  return `Seen ${num(a.seen)} / ${num(a.recipients)} (${percentOf(a.seen, a.recipients)})`;
}

/** "just now", "5 min ago", "3 h ago", "2 d ago" for an ISO timestamp; "" when it doesn't parse. */
export function agoText(iso: string, now: Date = new Date()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const minutes = Math.max(0, Math.floor((now.getTime() - t) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.floor(hours / 24)} d ago`;
}

/** The tooltip for the seen count: what "seen" means and when it was last checked. */
export function seenTitle(a: DashboardAnnouncement | undefined, now: Date = new Date()): string {
  const base = "Opened the Novera chat after the card arrived";
  const ago = a?.seenCheckedAt ? agoText(a.seenCheckedAt, now) : "";
  return ago ? `${base} · checked ${ago}` : base;
}

/** A scorecard value with its unit, e.g. "18%" or "187". */
export function measureValue(m: Pick<ScorecardMeasure, "unit" | "value">): string {
  const v = Math.round(m.value * 10) / 10;
  return m.unit === "PERCENT" ? `${v}%` : num(v);
}

/** The target in words: "at least 25%" or "at most 5%". */
export function targetText(m: ScorecardMeasure): string {
  const v = Math.round(m.target * 10) / 10;
  const t = m.unit === "PERCENT" ? `${v}%` : num(v);
  return `${m.comparison === "AT_MOST" ? "At most" : "At least"} ${t}`;
}

/** The "42 / 150" detail under a scorecard value, when the API gave both numbers. */
export function fraction(m: ScorecardMeasure): string | null {
  if (m.numerator == null || m.denominator == null) return null;
  return `${num(m.numerator)} / ${num(m.denominator)}`;
}

/** One zone's clock as "3:05 PM" plus its short zone name. */
function clockIn(d: Date, timeZone: string): { time: string; zone: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZoneName: "short",
  }).formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return { time: `${get("hour")}:${get("minute")} ${get("dayPeriod").toUpperCase()}`, zone: get("timeZoneName") };
}

/**
 * The data's age on every board, in three zones on one line:
 * "Updated 3:05 PM LK | Updated 5:35 AM EDT | Updated 9:35 AM UTC".
 * LK is Sri Lanka (Asia/Colombo, UTC+5:30); the US Eastern label follows the date (EST or EDT).
 */
export function updatedStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const lk = clockIn(d, "Asia/Colombo");
  const east = clockIn(d, "America/New_York");
  const utc = clockIn(d, "UTC");
  return `Updated ${lk.time} LK | Updated ${east.time} ${east.zone} | Updated ${utc.time} UTC`;
}

/** Plain reposts: the total less those with the employee's own comment. */
export function plainReposts(c: { reposts: number; repostsWithCommentary?: number }): number {
  return Math.max(0, c.reposts - (c.repostsWithCommentary ?? 0));
}

/** Reposts that carry the employee's own comment. */
export function commentedReposts(c: { reposts: number; repostsWithCommentary?: number }): number {
  return Math.min(c.reposts, c.repostsWithCommentary ?? 0);
}

/**
 * The next sort for a click on a column header. A new numeric column starts largest-on-top (desc); a new
 * Team column starts A to Z (asc); `#` starts at rank 1 on top (asc), since rank 1 is the largest score;
 * clicking the active column toggles.
 */
export function nextSort(current: { sort: GroupSort; dir: SortDir }, col: GroupSort): { sort: GroupSort; dir: SortDir } {
  if (current.sort === col) return { sort: col, dir: current.dir === "asc" ? "desc" : "asc" };
  return { sort: col, dir: col === "name" || col === "rank" ? "asc" : "desc" };
}

/** How a scorecard measure draws as a bar. Positions are fractions of the bar's width, 0 to 1. */
export interface ScoreBar {
  /** How much of the bar is filled: the current value on the bar's scale. */
  fill: number;
  /** Where the target (or the ceiling) is marked on the same scale. */
  tick: number;
  /** The words under the mark, "Target 25%", "Ceiling 5%" or "Target 100". */
  tickLabel: string;
  /** For `role="progressbar"`: the scale's top and the value on it, in the measure's own unit. */
  max: number;
  now: number;
  /** The words for assistive tech, e.g. "18% of 25% target". */
  text: string;
}

/** A value in the measure's unit, whole or to one decimal, e.g. "25%" or "187". */
function inUnit(m: Pick<ScorecardMeasure, "unit">, v: number): string {
  const r = Math.round(v * 10) / 10;
  return m.unit === "PERCENT" ? `${r}%` : num(r);
}

/**
 * The fill maths for a scorecard bar, on one scale for the value and the mark.
 *  - PERCENT: the bar is 0 to 100%. The fill is the value, the mark sits at the target (AT_LEAST) or the ceiling
 *    (AT_MOST), so a 25% target is a quarter of the way along.
 *  - COUNT: the bar runs to max(value, target) * 1.25, so a value over target still shows the mark inside the bar.
 * Out-of-range and non-finite numbers are clamped.
 */
export function scoreBar(m: Pick<ScorecardMeasure, "unit" | "value" | "target" | "comparison">): ScoreBar {
  const value = Math.max(0, Number.isFinite(m.value) ? m.value : 0);
  const target = Math.max(0, Number.isFinite(m.target) ? m.target : 0);
  const max = m.unit === "PERCENT" ? 100 : Math.max(value, target, 0) * 1.25 || 1;
  const ceiling = m.comparison === "AT_MOST";
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  return {
    fill: clamp(value / max),
    tick: clamp(target / max),
    tickLabel: `${ceiling ? "Ceiling" : "Target"} ${inUnit(m, target)}`,
    max,
    now: Math.min(value, max),
    text: ceiling ? `${inUnit(m, value)} against a ${inUnit(m, target)} ceiling` : `${inUnit(m, value)} of ${inUnit(m, target)} target`,
  };
}

export type ExportPeriod = "day" | "week" | "month" | "year";

/** The longest export the API takes, in days. */
export const EXPORT_MAX_DAYS = 366;

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * The UTC date range a Day / Week / Month / Year pill stands for, ending today: today; Monday to today;
 * the 1st to today; 1 January to today. Same calendar the Operations points tiles use.
 */
export function exportRange(period: ExportPeriod, now: Date = new Date()): { from: string; to: string } {
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const start = new Date(today);
  if (period === "week") start.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7));
  if (period === "month") start.setUTCDate(1);
  if (period === "year") start.setUTCMonth(0, 1);
  return { from: isoDay(start), to: isoDay(today) };
}

/** Why a from/to pair can't be exported, or null when it can. */
export function exportRangeProblem(from: string, to: string): string | null {
  if (!from || !to) return "Pick both dates.";
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return "Pick both dates.";
  if (b < a) return "The end date is before the start date.";
  if ((b - a) / 86_400_000 + 1 > EXPORT_MAX_DAYS) return `Pick at most ${EXPORT_MAX_DAYS} days.`;
  return null;
}

/**
 * The table's rows: `members` from the API, or, from an older API, the two name lists. An older API lists a person
 * with both a plain and a commented repost in both lists, so rows are merged by employee id and the commented one wins.
 */
export function membersOf(sel: DashboardCampaignDetail): DashboardCampaignMember[] {
  if (sel.members) return sel.members;
  const bare = { reacted: false, commented: false, linkedinUrl: null };
  const byId = new Map<string, DashboardCampaignMember>();
  for (const p of sel.people?.reposts ?? []) byId.set(p.employeeId, { ...p, ...bare, action: "REPOST", withComments: false });
  for (const p of sel.people?.withComments ?? []) byId.set(p.employeeId, { ...p, ...bare, action: "REPOST_COMMENTARY", withComments: true });
  return [...byId.values()];
}
