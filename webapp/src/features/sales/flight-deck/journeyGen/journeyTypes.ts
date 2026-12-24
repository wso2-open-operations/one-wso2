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

import { asText, isRecord, readBlocks, type JourneyBlock } from "./blockShapes";

/** The key of a stage, as the backend stores it. */
export type StageKey = "product" | "problems" | "icp" | "positioning" | "discovery" | "stories" | "battlecards" | "pricing" | "certify";

/** One of the fixed stages of a journey. */
export interface StageDef {
  /** What the backend stores for the stage. */
  key: StageKey;
  /** The stage's place in the journey, from "1", as the text shown beside it. */
  number: string;
  /** The stage's name. */
  title: string;
  /** A short line under the name saying what the stage is for. */
  subtitle: string;
}

/** The fixed stages of every journey, in order. The key is what the backend stores. */
export const STAGES: readonly StageDef[] = [
  { key: "product", number: "1", title: "Product overview", subtitle: "What it is" },
  { key: "problems", number: "2", title: "Business problems and outcomes", subtitle: "Why care" },
  { key: "icp", number: "3", title: "ICP and buying signals", subtitle: "Who and when" },
  { key: "positioning", number: "4", title: "Positioning and messaging", subtitle: "What to say" },
  { key: "discovery", number: "5", title: "Discovery and role play", subtitle: "The conversation" },
  { key: "stories", number: "6", title: "Customer stories", subtitle: "The proof" },
  { key: "battlecards", number: "7", title: "Battlecards", subtitle: "Differentiate" },
  { key: "pricing", number: "8", title: "Pricing", subtitle: "Price a deal" },
  { key: "certify", number: "9", title: "Get certified", subtitle: "Prove it" },
];

/** The most characters a section title may have. The server holds the same limit. */
export const SECTION_TITLE_MAX = 120;
/** The most sections one stage may have. */
export const SECTIONS_PER_STAGE_MAX = 20;
/** The most contents that may be linked to one section. */
export const SECTION_CONTENTS_MAX = 12;

// A "contents only" section: how many contents, and how long the title and address of a link may be. The server holds the same limits.
export const MEDIA_ITEMS_MAX = 12;
/** The most characters the title of a link may have in a contents-only section. */
export const MEDIA_TITLE_MAX = 200;
/** The most characters the address of a link may have in a contents-only section. */
export const MEDIA_LINK_MAX = 2000;

const STAGE_KEYS = new Set<string>(STAGES.map((s) => s.key));
const isStage = (value: unknown): value is StageKey => typeof value === "string" && STAGE_KEYS.has(value);

/** A content a section was written from. Sources are numbered from 1 in the order they are listed, and the blocks cite those numbers. */
export interface JourneySource {
  contentId: string;
  title: string;
  truncated: boolean;
  /** The page the content is on now, when the reader can open it there. */
  path?: string;
  /** The section of that page the content is in. */
  sectionId?: number;
  /** The text was written from a summary of the content, because the contents were too long to be read whole. */
  summarized?: boolean;
}

/** How a section is shown: one of the formats the AI writes, or "media" for the contents an admin chose, which has no AI text. */
export type SectionFormat = "text" | "cards-static" | "cards-flip" | "cards-filter" | "tabs" | "steps-deck" | "steps-stepper" | "accordion" | "table" | "callout" | "quiz" | "media";

/** The ways a section can be shown, as an admin picks them. The model only ever fills in the one chosen. */
export const FORMATS: readonly { value: SectionFormat; label: string; hint: string }[] = [
  { value: "text", label: "Written text", hint: "A heading with short paragraphs and bullet points." },
  { value: "cards-static", label: "Cards side by side", hint: "Several separate points, each in its own card, shown together." },
  { value: "cards-flip", label: "Flip cards", hint: "Each card shows a short title. The reader clicks it to turn it over and read the details on the back." },
  { value: "cards-filter", label: "Cards with tag buttons", hint: "Cards with tag buttons above them, so the reader can show only one group of cards." },
  { value: "tabs", label: "Tabs to switch between options", hint: "Two to five options, each on its own tab. The reader clicks a tab to see it." },
  { value: "steps-deck", label: "Step-by-step slides", hint: "One step per slide. The reader moves with the Back and Next buttons." },
  { value: "steps-stepper", label: "Numbered steps", hint: "A numbered list of steps. The reader opens one step at a time." },
  { value: "accordion", label: "Questions and answers", hint: "A list of questions. The reader clicks one to open its answer." },
  { value: "table", label: "Table", hint: "Short texts in rows and columns, good for comparing things." },
  { value: "callout", label: "Highlighted note", hint: "One short note in a highlighted box, for something the reader should not miss." },
  { value: "quiz", label: "Quiz", hint: "Questions the reader can answer to check what they learned." },
];
/** A section that has no AI text: it shows the contents the admin chose (Library contents and links), large, one after another. */
export const MEDIA_FORMAT = { value: "media", label: "Contents only (no AI)", hint: "Videos, documents and links you choose, shown large one after another. The AI is not used." } as const satisfies { value: SectionFormat; label: string; hint: string };
/** Whether a format is the contents-only one. */
export const isMediaFormat = (format: SectionFormat): boolean => format === MEDIA_FORMAT.value;

const FORMAT_VALUES = new Set<string>([...FORMATS.map((f) => f.value), MEDIA_FORMAT.value]);
const isFormat = (value: unknown): value is SectionFormat => typeof value === "string" && FORMAT_VALUES.has(value);

/** The most characters an author's instruction may have. */
export const PROMPT_MAX = 1000;

/** Whether the AI is writing a section's draft, and why the last writing failed. `startedAt` and `message` are null when there is none. */
export interface Generation {
  status: "idle" | "generating" | "failed";
  message: string | null;
  problems: ProblemContent[];
  startedAt: string | null;
}

/** A Library content linked to a section. */
export interface LinkedContent {
  contentId: number;
  title: string;
}

/** A summary of a linked content that is too long: being made, ready to be used, or not made. */
export interface JourneySummary {
  contentId: number;
  status: "summarizing" | "ready" | "failed";
  sourceChars: number | null;
  summaryChars: number | null;
  targetChars: number | null;
  partsDone: number;
  partsTotal: number;
  message: string | null;
}

/** One linked content in the size check: how long its text is, and whether a summary of it stands in. */
export interface SizeContent {
  contentId: number;
  title: string;
  chars: number;
  state: "full" | "summarized" | "stale";
  /** How much of the limit it takes now. */
  effectiveChars: number;
  /** The least a summary of it may be. */
  minChars: number;
  canSummarize: boolean;
}

/** How long the linked contents of a section are together, and whether the AI can be given them. */
export interface SizePlan {
  limit: number;
  fullTotal: number;
  effectiveTotal: number;
  usesSummaries: boolean;
  fits: boolean;
  contents: SizeContent[];
}

/** Whether a section has no draft yet, a draft that sellers cannot see yet, or a draft that is published. */
export type SectionStatus = "empty" | "draft" | "published";

/** A section as an admin sees it: its settings, the contents linked to it, its draft and its published copy (each null when there is none). */
export interface AdminSection {
  sectionId: number;
  stage: StageKey;
  title: string;
  sortOrder: number;
  contents: LinkedContent[];
  status: SectionStatus;
  outOfDate: boolean;
  linksChanged: boolean;
  format: SectionFormat;
  prompt: string;
  showSources: boolean;
  /** The draft before the latest one is kept, so the latest can be undone. */
  canUndo: boolean;
  generation: Generation;
  /** Summaries of linked contents that are too long to be read whole. */
  summaries: JourneySummary[];
  draft: { blocks: JourneyBlock[]; sources: JourneySource[]; generatedBy: string; generatedAt: string } | null;
  published: { blocks: JourneyBlock[]; sources: JourneySource[]; publishedBy: string; publishedAt: string; showSources: boolean } | null;
}

/** A product's journey as an admin reads it: every section, in every stage. */
export interface AdminJourney {
  routeId: number;
  productName: string;
  sections: AdminSection[];
}

/** A published section as a seller reads it. */
export interface SellerSection {
  sectionId: number;
  title: string;
  blocks: JourneyBlock[];
  sources: JourneySource[];
  showSources: boolean;
}

/** A product's journey as a seller reads it: only published sections, by stage. */
export interface SellerJourney {
  routeId: number;
  name: string;
  stages: { stage: StageKey; sections: SellerSection[] }[];
}

/** A product that has a journey, with how many published sections the reader may read. */
export interface JourneyProduct {
  routeId: number;
  name: string;
  path: string;
  publishedSections: number;
}

/** A linked content the AI could not use, and why. */
export interface ProblemContent {
  contentId: number;
  title: string;
  message: string;
}

/** The entries of a list the server sent; anything that is not an array is an empty list. */
const entries = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const whole = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);

function readSources(value: unknown): JourneySource[] {
  return entries(value)
    .filter(isRecord)
    .map((s): JourneySource => ({
      contentId: asText(s.contentId) || (whole(s.contentId) !== null ? String(s.contentId) : ""),
      title: asText(s.title),
      truncated: s.truncated === true,
      path: asText(s.path) || undefined,
      sectionId: whole(s.sectionId) ?? undefined,
      summarized: s.summarized === true ? true : undefined,
    }))
    .filter((s) => s.contentId);
}

function readProblems(value: unknown): ProblemContent[] {
  return entries(value)
    .filter(isRecord)
    .flatMap((p): ProblemContent[] => {
      const contentId = whole(p.contentId);
      const message = asText(p.message);
      return contentId === null || !message ? [] : [{ contentId, title: asText(p.title) || `Content ${contentId}`, message }];
    });
}

function readGeneration(value: unknown): Generation {
  const raw = isRecord(value) ? value : {};
  const status = raw.status === "generating" || raw.status === "failed" ? raw.status : "idle";
  return { status, message: asText(raw.errorMessage) || null, problems: readProblems(raw.problems), startedAt: asText(raw.startedAt) || null };
}

const count = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null);

function readSummaries(value: unknown): JourneySummary[] {
  return entries(value)
    .filter(isRecord)
    .flatMap((s): JourneySummary[] => {
      const contentId = whole(s.contentId);
      if (contentId === null || (s.status !== "summarizing" && s.status !== "ready" && s.status !== "failed")) return [];
      return [{
        contentId,
        status: s.status,
        sourceChars: count(s.sourceChars),
        summaryChars: count(s.summaryChars),
        targetChars: count(s.targetChars),
        partsDone: count(s.partsDone) ?? 0,
        partsTotal: count(s.partsTotal) ?? 0,
        message: asText(s.errorMessage) || null,
      }];
    });
}

/** The size check the server sent; null when it is not one, so a wrong shape is never taken for "fits". */
export function readSizePlan(raw: unknown): SizePlan | null {
  if (!isRecord(raw)) return null;
  const limit = count(raw.limit);
  const fullTotal = count(raw.fullTotal);
  const effectiveTotal = count(raw.effectiveTotal);
  if (limit === null || limit === 0 || fullTotal === null || effectiveTotal === null || typeof raw.fits !== "boolean" || typeof raw.usesSummaries !== "boolean") return null;
  const contents = entries(raw.contents)
    .filter(isRecord)
    .flatMap((c): SizeContent[] => {
      const contentId = whole(c.contentId);
      const chars = count(c.chars);
      const effectiveChars = count(c.effectiveChars);
      const minChars = count(c.minChars);
      if (contentId === null || chars === null || effectiveChars === null || minChars === null) return [];
      return [{ contentId, title: asText(c.title) || `Content ${contentId}`, chars, state: c.state === "summarized" || c.state === "stale" ? c.state : "full", effectiveChars, minChars, canSummarize: c.canSummarize === true }];
    });
  return { limit, fullTotal, effectiveTotal, usesSummaries: raw.usesSummaries, fits: raw.fits, contents };
}

function readContents(value: unknown): LinkedContent[] {
  return entries(value)
    .filter(isRecord)
    .flatMap((c) => {
      const contentId = whole(c.contentId);
      return contentId === null ? [] : [{ contentId, title: asText(c.title) || "(No title)" }];
    });
}

/** An admin's section read from what the server sent, or null when it is not one. */
export function readAdminSection(raw: unknown): AdminSection | null {
  if (!isRecord(raw)) return null;
  const sectionId = whole(raw.sectionId);
  const title = asText(raw.title);
  if (sectionId === null || !isStage(raw.stage) || !title) return null;
  const draftRaw = isRecord(raw.draft) ? raw.draft : null;
  const publishedRaw = isRecord(raw.published) ? raw.published : null;
  const draftSources = draftRaw ? readSources(draftRaw.sources) : [];
  const publishedSources = publishedRaw ? readSources(publishedRaw.sources) : [];
  const draftBlocks = draftRaw ? readBlocks(draftRaw.blocks, draftSources.length) : [];
  const publishedBlocks = publishedRaw ? readBlocks(publishedRaw.blocks, publishedSources.length) : [];
  const status: SectionStatus = raw.status === "published" || raw.status === "draft" ? raw.status : "empty";
  return {
    sectionId,
    stage: raw.stage,
    title,
    sortOrder: whole(raw.sortOrder) ?? 0,
    contents: readContents(raw.contents),
    status,
    outOfDate: raw.outOfDate === true,
    linksChanged: raw.linksChanged === true,
    format: isFormat(raw.format) ? raw.format : "text",
    prompt: asText(raw.prompt),
    showSources: raw.showSources !== false,
    canUndo: raw.canUndo === true,
    generation: readGeneration(raw.generation),
    summaries: readSummaries(raw.summaries),
    // A draft or published copy with nothing that can be drawn is shown as not there, so a wrong shape never leaves an empty preview.
    draft: draftRaw && draftBlocks.length > 0 && asText(draftRaw.generatedAt) ? { blocks: draftBlocks, sources: draftSources, generatedBy: asText(draftRaw.generatedBy), generatedAt: asText(draftRaw.generatedAt) } : null,
    published: publishedRaw && publishedBlocks.length > 0 ? { blocks: publishedBlocks, sources: publishedSources, publishedBy: asText(publishedRaw.publishedBy), publishedAt: asText(publishedRaw.publishedAt), showSources: publishedRaw.showSources !== false } : null,
  };
}

/** An admin's journey read from what the server sent, or null when it is not one. */
export function readAdminJourney(raw: unknown): AdminJourney | null {
  if (!isRecord(raw)) return null;
  const routeId = whole(raw.routeId);
  if (routeId === null) return null;
  return { routeId, productName: asText(raw.productName), sections: entries(raw.sections).map(readAdminSection).filter((s): s is AdminSection => s !== null) };
}

/** A seller's journey read from what the server sent, or null when it is not one. */
export function readSellerJourney(raw: unknown): SellerJourney | null {
  if (!isRecord(raw)) return null;
  const routeId = whole(raw.routeId);
  if (routeId === null) return null;
  const stages: SellerJourney["stages"] = [];
  for (const stage of entries(raw.stages).filter(isRecord)) {
    if (!isStage(stage.stage) || stages.some((s) => s.stage === stage.stage)) continue;
    const sections = entries(stage.sections)
      .filter(isRecord)
      .flatMap((s): SellerSection[] => {
        const sectionId = whole(s.sectionId);
        const title = asText(s.title);
        const sources = readSources(s.sources);
        const blocks = readBlocks(s.blocks, sources.length);
        return sectionId === null || !title || blocks.length === 0 ? [] : [{ sectionId, title, blocks, sources, showSources: s.showSources !== false }];
      });
    if (sections.length > 0) stages.push({ stage: stage.stage, sections });
  }
  return { routeId, name: asText(raw.name), stages };
}

/** The products read from what the server sent. One that cannot be read is left out, so the result may be empty. */
export function readJourneyProducts(raw: unknown): JourneyProduct[] {
  return entries(raw)
    .filter(isRecord)
    .flatMap((p): JourneyProduct[] => {
      const routeId = whole(p.routeId);
      const name = asText(p.name);
      return routeId === null || !name ? [] : [{ routeId, name, path: asText(p.path), publishedSections: Math.max(0, whole(p.publishedSections) ?? 0) }];
    });
}

/** The sections of one stage, in their order. */
export const sectionsOfStage = (sections: readonly AdminSection[], stage: StageKey): AdminSection[] => sections.filter((s) => s.stage === stage).sort((a, b) => a.sortOrder - b.sortOrder || a.sectionId - b.sectionId);
