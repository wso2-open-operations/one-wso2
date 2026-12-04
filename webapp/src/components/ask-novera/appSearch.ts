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

import type { Capability } from "@constants/appMenu";
import { PERSPECTIVES, type PerspectiveDef, type PerspectiveSection } from "@constants/perspectives";
import {
  DIRECTORY_CATALOG,
  isDirectoryEntryPermitted,
  scoreEntry,
  type DirectoryEntry,
} from "./directoryCatalog";

/**
 * App-level Best Match: the search's first panel shows the APP as it appears in
 * Switch app (Legal, People Ops, Finance…), and its screens as sub categories.
 *
 * Apps and their screens come from PERSPECTIVES, the registry the Switch app
 * menu and the rail are drawn from, so the search can never offer an app the
 * menu does not have. Scoring is scoreEntry(), unchanged. An app scores the best
 * of:
 *   - its own name ("legal" → Legal: exact title, 100),
 *   - its screens' names ("nda" → the NDA screen → Legal),
 *   - the DIRECTORY_CATALOG entries under its path, so their curated keywords,
 *     tags and hints still count ("non disclosure" → NDA Generator, /legal/nda →
 *     Legal).
 * Ties keep the Switch app order.
 */

/**
 * A Switch-app app or one of its screens, in the shape the result cards show.
 * `appKey` (PerspectiveDef.key) lets the Best Match card draw the app's own icon
 * and colour, as Switch app does.
 */
export type AppResult = DirectoryEntry & { appKey?: string };

interface Target {
  href: string;
  isExternal: boolean;
}

/**
 * A screen's visibility as decided by its app's own backend, as the rail decides it (the Engagement App asks its
 * /user-info, not `requires`). True or false wins; undefined leaves it to the rules below.
 */
export type ScreenGate = (sectionId: string) => boolean | undefined;

/**
 * Whether the search may offer the screen at `href`.
 *
 * When the upstream search catalog (DIRECTORY_CATALOG) has an entry for that
 * screen, the catalog decides, exactly as upstream's search did. Otherwise the
 * rail item's `requires` decides.
 *
 * Why the catalog first: for many screens the rail's `requires` is not the real
 * rule. The rail asks the app's own backend instead (Legal → Due Diligence says
 * `requires: ["admin"]` only as a hint; People Ops → Banking has no `requires`
 * and is decided by the banking-admin backend). The search cannot ask those
 * backends, so it keeps upstream's search visibility: Due Diligence and GitHub
 * Settings stay findable for everyone, and the screen itself tells someone
 * without access so; Banking admin and People Ops reports stay admin-only.
 */
function screenVisible(
  section: PerspectiveSection,
  href: string,
  caps: Set<Capability>,
  userCaps?: Set<Capability>,
  gate?: ScreenGate,
): boolean {
  const decided = gate?.(section.id);
  if (decided !== undefined) return decided;
  const entries = DIRECTORY_CATALOG.filter((e) => e.href === href && e.hasWebApp);
  if (entries.length > 0) return entries.some((e) => isDirectoryEntryPermitted(e, userCaps));
  // Same OR rule as the rail's itemAllowed() (which takes a MenuAppItem, not a
  // rail section): visible when there is no `requires`, or the caller has any of them.
  return !section.requires || section.requires.length === 0 || section.requires.some((r) => caps.has(r));
}

// Where a screen opens: its route, its external link, or (for a group) its first
// visible child's. Null when the caller may not see it (see screenVisible).
function sectionTarget(section: PerspectiveSection, caps: Set<Capability>, userCaps?: Set<Capability>, gate?: ScreenGate): Target | null {
  if (section.externalUrl) {
    return screenVisible(section, section.externalUrl, caps, userCaps, gate) ? { href: section.externalUrl, isExternal: true } : null;
  }
  // A linked app inside a group (otherApps.ts rowFor) is a row that opens its
  // address in a new tab: only `onSelect` and `outboundUrl`, no `path` or
  // `externalUrl`. It is the same kind of target as `externalUrl`.
  if (section.outboundUrl) {
    return screenVisible(section, section.outboundUrl, caps, userCaps, gate) ? { href: section.outboundUrl, isExternal: true } : null;
  }
  if (section.path) {
    return screenVisible(section, section.path, caps, userCaps, gate) ? { href: section.path, isExternal: false } : null;
  }
  for (const child of section.children ?? []) {
    const target = sectionTarget(child, caps, userCaps, gate);
    if (target) return target;
  }
  return null;
}

/** Every screen a section leads to that the caller may see, in menu order: the
 * section itself, or each screen of a group (and of groups inside it). */
function visibleScreens(
  section: PerspectiveSection,
  caps: Set<Capability>,
  userCaps?: Set<Capability>,
  gate?: ScreenGate,
): { section: PerspectiveSection; target: Target }[] {
  if (!section.children?.length) {
    const target = sectionTarget(section, caps, userCaps, gate);
    return target ? [{ section, target }] : [];
  }
  if (gate?.(section.id) === false) return [];
  return section.children.flatMap((child) => visibleScreens(child, caps, userCaps, gate));
}

// Where the app opens: its route, or its external link (CSM).
function appTarget(app: PerspectiveDef): Target | null {
  if (app.externalUrl) return { href: app.externalUrl, isExternal: true };
  if (app.path) return { href: app.path, isExternal: false };
  return null;
}

// The app a catalog entry belongs to: the app whose path its href is under.
function appOf(href: string): PerspectiveDef | undefined {
  return PERSPECTIVES.find(
    (p) => p.path && (href === p.path || href.startsWith(`${p.path}/`) || href.startsWith(`${p.path}?`)),
  );
}

const words = (normalized: string) => normalized.split(/[^a-z0-9_-]+/).filter(Boolean);

/** A screen of `app` as a result card; its hint is the matching catalog entry's, if any. */
function screenResult(
  app: PerspectiveDef,
  section: PerspectiveSection,
  target: Target,
  title: string = section.label,
): AppResult {
  const entry = DIRECTORY_CATALOG.find((e) => e.href === target.href);
  return {
    id: `${app.key}:${section.id}`,
    title,
    label: `Open ${title}`,
    hint: entry?.hint ?? "",
    href: target.href,
    icon: (section.icon as AppResult["icon"] | undefined) ?? app.icon,
    category: app.label,
    tags: entry?.tags ?? [],
    keywords: [...(entry?.keywords ?? []), ...(section.keywords ?? [])],
    hasWebApp: true,
    isExternal: target.isExternal,
  };
}

/** The screens of `app` the caller may see (see screenVisible), each with where it opens. */
/**
 * The screens of `app` the caller may see (see screenVisible), each with where
 * it opens: one per rail item, a group opening at its first screen.
 *
 * A group's other screens are listed too when the text matches them, as
 * "Group › Screen", so a screen that is not a group's first stays reachable
 * from the search: "credit card approvals" offers Credit Card Expenses ›
 * Approve Submissions, not only the group's first screen, Pending Submissions.
 */
function screensOf(
  app: PerspectiveDef,
  caps: Set<Capability>,
  userCaps: Set<Capability> | undefined,
  normalized: string,
  ws: string[],
  gate?: ScreenGate,
): AppResult[] {
  const out: AppResult[] = [];
  for (const section of app.sections ?? []) {
    const [first, ...rest] = visibleScreens(section, caps, userCaps, gate);
    if (!first) continue;
    const card = screenResult(app, section, first.target);
    // A group's card opens at its first screen and shows the group's name
    // ("Credit Card Expenses"); that screen's own name ("Pending Submissions")
    // stays searchable through the card's keywords, and so do the keywords of
    // every screen it holds ("allocation" finds Engagement App).
    if (first.section !== section) {
      card.keywords = [...card.keywords, first.section.label.toLowerCase(), ...[first, ...rest].flatMap((s) => s.section.keywords ?? [])];
    }
    out.push(card);
    for (const screen of rest) {
      const result = screenResult(app, screen.section, screen.target, `${section.label} › ${screen.section.label}`);
      // Scored on the screen alone (its name, keywords, tags and hint), not its
      // app's name as category: typing "legal" must not list every screen of
      // every Legal group.
      if (scoreEntry({ ...result, category: "" }, normalized, ws) > 0) out.push(result);
    }
  }
  return out;
}

/** The app itself as the Best Match card: its screens' names are the hint. */
function appResult(app: PerspectiveDef, target: Target, screens: AppResult[]): AppResult {
  return {
    id: app.key,
    appKey: app.key,
    title: app.label,
    label: `Open ${app.label}`,
    hint: screens.map((s) => s.title).join(" · "),
    href: target.href,
    icon: app.icon,
    category: "App",
    tags: [],
    keywords: [],
    hasWebApp: true,
    isExternal: target.isExternal,
  };
}

export interface AppMatch {
  /** The Switch-app app (panel 1, Best Match). */
  app: AppResult;
  /** All of its screens, the ones the text matched first (panel 2, "Related results"). */
  screens: AppResult[];
  /** Its screens the text matched, best first (the results page lists these). */
  matched: AppResult[];
  /** Each matched screen's scoreEntry() score, by screen id (ranks features across apps). */
  scores: ReadonlyMap<string, number>;
  /** The app's score: the best scoreEntry() of its name, screens and catalog entries. */
  score: number;
}

/** Every app the text matches, and the catalog entries that belong to no app. */
export interface AppRanking {
  /** Matching Switch-app apps, best first; ties keep the Switch app order. */
  apps: AppMatch[];
  /** Catalog entries under no app (e.g. Settings & Preferences), best first. */
  others: DirectoryEntry[];
  /** The best score among `others` (0 when none). */
  othersScore: number;
}

/**
 * Every Switch-app app `query` matches, best first, with their screens; plus the
 * catalog entries that belong to no app. The search's dropdown and results page
 * both read this. Uses scoreEntry() as it is.
 */
export function rankApps(query: string, userCaps?: Set<Capability>, gate?: ScreenGate): AppRanking {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return { apps: [], others: [], othersScore: 0 };
  const ws = words(normalized);
  const caps = userCaps ?? new Set<Capability>(["employee"]);

  // Catalog entries scored once, credited to the app they belong to. Entries
  // under no app are kept apart (see the fallback in searchApps).
  const catalogScore = new Map<string, number>();
  const others: { entry: DirectoryEntry; score: number }[] = [];
  for (const entry of DIRECTORY_CATALOG) {
    if (!entry.hasWebApp || !isDirectoryEntryPermitted(entry, userCaps)) continue;
    const score = scoreEntry(entry, normalized, ws);
    if (score <= 0) continue;
    const app = appOf(entry.href);
    if (!app) {
      // A linked app restricted to groups the person is not in.
      if (gate?.(entry.id) === false) continue;
      others.push({ entry, score });
      continue;
    }
    if (score > (catalogScore.get(app.key) ?? 0)) catalogScore.set(app.key, score);
  }

  const apps: AppMatch[] = [];
  for (const app of PERSPECTIVES) {
    if (!app.access) continue;
    const target = appTarget(app);
    if (!target) continue;
    const screens = screensOf(app, caps, userCaps, normalized, ws, gate);

    // The app's own name; then each screen (its name plus its catalog entry's keywords and tags).
    let score = scoreEntry({ title: app.label, category: app.label, tags: [], keywords: [app.key], hint: "" }, normalized, ws);
    const scored = new Map<string, number>();
    for (const s of screens) {
      const sScore = scoreEntry(s, normalized, ws);
      if (sScore > 0) scored.set(s.id, sScore);
      score = Math.max(score, sScore);
    }
    score = Math.max(score, catalogScore.get(app.key) ?? 0);
    if (score <= 0) continue;

    // Every screen, the ones the text matched first (best first), then the rest in menu order.
    const byMatch = (a: AppResult, b: AppResult) => (scored.get(b.id) ?? 0) - (scored.get(a.id) ?? 0);
    const sorted = [...screens].sort(byMatch);
    apps.push({
      app: appResult(app, target, screens),
      screens: sorted,
      matched: sorted.filter((s) => scored.has(s.id)),
      scores: scored,
      score,
    });
  }
  // Best first; Array.sort is stable, so a tie keeps the Switch app order.
  apps.sort((a, b) => b.score - a.score);
  others.sort((a, b) => b.score - a.score);
  return { apps, others: others.map((o) => o.entry), othersScore: others[0]?.score ?? 0 };
}

/**
 * The best-matching Switch-app app for `query` and its screens, or null when no
 * app matched, or when a catalog entry that belongs to no app (e.g. "Settings &
 * Preferences" at /settings) matches better than any app: the caller then falls
 * back to the upstream catalog search, which puts that entry first. Uses
 * scoreEntry() as it is.
 */
export function searchApps(query: string, userCaps?: Set<Capability>, gate?: ScreenGate): AppMatch | null {
  const { apps, othersScore } = rankApps(query, userCaps, gate);
  const best = apps[0];
  // No app matched, or an entry outside every app matched better: fall back.
  if (!best || othersScore > best.score) return null;
  return best;
}
