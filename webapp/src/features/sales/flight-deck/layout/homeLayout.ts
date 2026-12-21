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

// The backend stores one published layout; DEFAULT_HOME_LAYOUT is shown until an admin publishes one.

import { SCENES, type Scene } from "../flight/art";

export type HomeSectionId = "quick" | "today" | "feed" | "spotlight";
export type CardType = "featured" | "material" | "recent" | "mustReads" | "journey";
export type CardSize = "small" | "wide" | "tall";

export interface HomeSectionSetting {
  id: HomeSectionId;
  visible: boolean;
}

export interface CardMaterial {
  contentId: number;
  title: string;
  link: string;
  type: string;
  /** False when the content is hidden: Home leaves the card out. Missing means no news. */
  available?: false;
}

export interface HomeCard {
  id: string;
  type: CardType;
  visible: boolean;
  size: CardSize;
  eyebrow?: string;
  title?: string;
  text?: string;
  pagePath?: string;
  linkLabel?: string;
  material?: CardMaterial;
  scene?: Scene;
  /** First day the card is shown, as YYYY-MM-DD, inclusive; from the start when missing. */
  showFrom?: string;
  /** Last day the card is shown, as YYYY-MM-DD, inclusive; with no end when missing. */
  showUntil?: string;
}

export type BannerKind = "page" | "material" | "external";

/** A short message above the hero text, with one link that opens in a new tab. */
export interface HomeBanner {
  visible: boolean;
  tag?: string;
  text: string;
  linkLabel?: string;
  /** What the link opens, and which one field below it needs: page → pagePath, material → material, external → url (https). */
  kind: BannerKind;
  pagePath?: string;
  material?: CardMaterial;
  url?: string;
  /** False when what it opens is gone or hidden: Home leaves the banner out. Missing means no news. */
  available?: false;
}

export interface HomeLayout {
  version: 1;
  sections: HomeSectionSetting[];
  /** Pages that get a quick-link tile besides My Board and Sales journeys, at most QUICK_EXTRA_MAX. */
  quick: { extra: string[] };
  today: HomeCard[];
  banner?: HomeBanner;
}

/** The longest a banner's tag, message, link words and web address may be, in characters. */
export const BANNER_TAG_MAX = 16;
export const BANNER_TEXT_MAX = 160;
export const BANNER_LABEL_MAX = 40;
export const BANNER_URL_MAX = 500;

/** Control characters and the ones that flip the reading direction: never kept in a banner. */
export const HIDDEN_CHARACTERS = /[\p{Cc}\p{Bidi_Control}]/u;

/** A web address a banner may open: https, a plain host (no user name), a usable port, no spaces or markup, and one a browser can read. The backend checks the same, bar that last part. */
export function isBannerAddress(url: unknown): url is string {
  if (typeof url !== "string" || url.length > BANNER_URL_MAX || HIDDEN_CHARACTERS.test(url) || !/^https:\/\/[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^\s<>"'\\]*)?$/.test(url)) return false;
  const port = /^https:\/\/[^/?#:]+:([0-9]{1,5})/.exec(url)?.[1];
  if (port !== undefined && (Number(port) < 1 || Number(port) > 65535)) return false;
  try {
    new URL(url);
    return true;
  } catch {
    return false; // such as https://999.999.999.999, which the pattern allows but no browser can open
  }
}

export const QUICK_EXTRA_MAX = 4;
export const CARDS_MAX = 20;

export const SECTION_LABEL: Record<HomeSectionId, { label: string; hint: string }> = {
  quick: { label: "Quick links", hint: "Tiles to the places sellers open most" },
  today: { label: "Today's briefing", hint: "The cards below, in this order" },
  feed: { label: "Content feed", hint: "What's new, trending and for you" },
  spotlight: { label: "Customer spotlight", hint: "Customer stories to lead with" },
};

export const CARD_LABEL: Record<CardType, { label: string; hint: string; once: boolean }> = {
  featured: { label: "Page card", hint: "Opens a page or folder you choose", once: false },
  material: { label: "Material card", hint: "Opens a piece of content you choose", once: false },
  recent: { label: "Recently viewed", hint: "What each person last opened", once: true },
  mustReads: { label: "Must-reads", hint: "The contents admins marked as must-reads", once: true },
  journey: { label: "Sales journey", hint: "Coming soon", once: true },
};

const SECTION_IDS: readonly HomeSectionId[] = ["quick", "today", "feed", "spotlight"];
const CARD_TYPES: readonly CardType[] = ["featured", "material", "recent", "mustReads", "journey"];
const CARD_SIZES: readonly CardSize[] = ["small", "wide", "tall"];

export const DEFAULT_HOME_LAYOUT: HomeLayout = {
  version: 1,
  sections: SECTION_IDS.map((id) => ({ id, visible: true })),
  quick: { extra: ["/products"] },
  today: [
    { id: "recent", type: "recent", visible: true, size: "small" },
    { id: "must-reads", type: "mustReads", visible: true, size: "small" },
    { id: "journey", type: "journey", visible: true, size: "small" },
  ],
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string | undefined => (typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, max) : undefined);

/** A page path an admin can point at: from the root, no spaces, query or fragment. */
export function isPagePath(path: unknown): path is string {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//") && path.length <= 300 && !/[\\\s?#]/.test(path);
}

export function isCalendarDay(day: unknown): day is string {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

function readMaterial(raw: unknown): CardMaterial | undefined {
  if (!isRecord(raw) || typeof raw.contentId !== "number" || !Number.isInteger(raw.contentId)) return undefined;
  const title = text(raw.title, 300);
  const link = typeof raw.link === "string" ? raw.link.trim() : "";
  if (!title || !/^https:\/\//i.test(link) || link.length > 300) return undefined;
  const material: CardMaterial = { contentId: raw.contentId, title, link, type: text(raw.type, 30) ?? "" };
  if (raw.available === false) material.available = false;
  return material;
}

function readCard(raw: unknown): HomeCard | null {
  if (!isRecord(raw) || typeof raw.id !== "string" || raw.id.trim() === "" || raw.id.length > 64) return null;
  if (!CARD_TYPES.includes(raw.type as CardType) || !CARD_SIZES.includes(raw.size as CardSize)) return null;
  const card: HomeCard = { id: raw.id, type: raw.type as CardType, visible: raw.visible !== false, size: raw.size as CardSize };
  const eyebrow = text(raw.eyebrow, 40);
  const title = text(raw.title, 120);
  const body = text(raw.text, 300);
  const linkLabel = text(raw.linkLabel, 40);
  if (eyebrow) card.eyebrow = eyebrow;
  if (title) card.title = title;
  if (body) card.text = body;
  if (linkLabel) card.linkLabel = linkLabel;
  if (isPagePath(raw.pagePath)) card.pagePath = raw.pagePath;
  const material = readMaterial(raw.material);
  if (material) card.material = material;
  if (SCENES.includes(raw.scene as Scene)) card.scene = raw.scene as Scene;
  const from = isCalendarDay(raw.showFrom) ? raw.showFrom : undefined;
  const until = isCalendarDay(raw.showUntil) ? raw.showUntil : undefined;
  // Dates that run backwards can't be followed, so neither is kept.
  if (!(from && until && until < from)) {
    if (from) card.showFrom = from;
    if (until) card.showUntil = until;
  }
  return card;
}

function readBanner(raw: unknown): HomeBanner | undefined {
  if (!isRecord(raw) || !["page", "material", "external"].includes(raw.kind as string)) return undefined;
  const body = text(raw.text, BANNER_TEXT_MAX);
  if (!body) return undefined;
  const banner: HomeBanner = { visible: raw.visible !== false, text: body, kind: raw.kind as BannerKind };
  const tag = text(raw.tag, BANNER_TAG_MAX);
  const linkLabel = text(raw.linkLabel, BANNER_LABEL_MAX);
  if (tag) banner.tag = tag;
  if (linkLabel) banner.linkLabel = linkLabel;
  if (banner.kind === "page") {
    if (!isPagePath(raw.pagePath)) return undefined;
    banner.pagePath = raw.pagePath;
  } else if (banner.kind === "material") {
    const material = readMaterial(raw.material);
    if (!material) return undefined;
    banner.material = material;
  } else {
    const url = typeof raw.url === "string" ? raw.url.trim() : "";
    if (!isBannerAddress(url)) return undefined;
    banner.url = url;
  }
  if (raw.available === false) banner.available = false;
  return banner;
}

/** The layout from what the backend sent, made safe to draw; anything unreadable becomes the default. */
export function readLayout(raw: unknown): HomeLayout {
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.sections) || !Array.isArray(raw.today) || !isRecord(raw.quick) || !Array.isArray(raw.quick.extra)) {
    return DEFAULT_HOME_LAYOUT;
  }
  const sections: HomeSectionSetting[] = [];
  for (const s of raw.sections) {
    if (isRecord(s) && SECTION_IDS.includes(s.id as HomeSectionId) && !sections.some((x) => x.id === s.id)) sections.push({ id: s.id as HomeSectionId, visible: s.visible !== false });
  }
  for (const id of SECTION_IDS) if (!sections.some((s) => s.id === id)) sections.push({ id, visible: true });
  const extra: string[] = [];
  for (const p of raw.quick.extra) if (isPagePath(p) && !extra.includes(p) && extra.length < QUICK_EXTRA_MAX) extra.push(p);
  const today: HomeCard[] = [];
  for (const c of raw.today) {
    const card = readCard(c);
    if (card && !today.some((x) => x.id === card.id) && today.length < CARDS_MAX) today.push(card);
  }
  const banner = readBanner(raw.banner);
  return banner ? { version: 1, sections, quick: { extra }, today, banner } : { version: 1, sections, quick: { extra }, today };
}

/** What is sent to the backend: no empty optional fields. */
export function layoutPayload(layout: HomeLayout): HomeLayout {
  return readLayout(layout);
}

export const layoutsEqual = (a: HomeLayout, b: HomeLayout): boolean => JSON.stringify(a) === JSON.stringify(b);

export function moved<T>(list: readonly T[], from: number, by: number): T[] {
  const to = from + by;
  if (from < 0 || from >= list.length || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export const withSections = (layout: HomeLayout, sections: HomeSectionSetting[]): HomeLayout => ({ ...layout, sections });
export const withCards = (layout: HomeLayout, today: HomeCard[]): HomeLayout => ({ ...layout, today });
/** The layout with this banner in place of any other; undefined takes the banner away. */
export const withBanner = (layout: HomeLayout, banner: HomeBanner | undefined): HomeLayout => {
  const next: HomeLayout = { ...layout };
  delete next.banner;
  return banner ? { ...next, banner } : next;
};
export const withQuickExtra = (layout: HomeLayout, extra: string[]): HomeLayout => ({ ...layout, quick: { extra: extra.filter(isPagePath).slice(0, QUICK_EXTRA_MAX) } });

/** A card that fills itself in (recently viewed, must-reads, sales journey) can be on the briefing once. */
export const canAddCard = (layout: HomeLayout, type: CardType): boolean =>
  layout.today.length < CARDS_MAX && (!CARD_LABEL[type].once || !layout.today.some((c) => c.type === type));

export function newCard(type: CardType, id: string): HomeCard {
  return { id, type, visible: true, size: type === "material" ? "wide" : "small" };
}

/** An id for a new card: one past the highest numeric id (1 when none). Standard cards keep their non-numeric names. */
export function freshCardId(existing: readonly string[]): string {
  let highest = 0;
  for (const id of existing) if (/^\d{1,9}$/.test(id)) highest = Math.max(highest, Number(id));
  return String(highest + 1);
}

export function localToday(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** True when a material card's content is hidden, so Home leaves the card out. */
export const materialHidden = (card: Pick<HomeCard, "material">): boolean => card.material?.available === false;

export function cardLive(card: HomeCard, today: string): boolean {
  return card.visible && !materialHidden(card) && (!card.showFrom || today >= card.showFrom) && (!card.showUntil || today <= card.showUntil);
}

const DAY_FORMAT = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const formatDay = (day: string): string => DAY_FORMAT.format(new Date(`${day}T00:00:00Z`));

/** The dates a card is shown in words ("2 Nov 2026 to 30 Nov 2026", "From …", "Until …"), or null when it has none. */
export function scheduleLabel(card: Pick<HomeCard, "showFrom" | "showUntil">): string | null {
  if (card.showFrom && card.showUntil) return `${formatDay(card.showFrom)} to ${formatDay(card.showUntil)}`;
  if (card.showFrom) return `From ${formatDay(card.showFrom)}`;
  if (card.showUntil) return `Until ${formatDay(card.showUntil)}`;
  return null;
}
