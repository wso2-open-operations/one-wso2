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

import { describe, expect, it } from "vitest";
import { readAdminJourney, readAdminSection, readJourneyProducts, readSellerJourney, readSizePlan, sectionsOfStage, FORMATS, STAGES } from "./journeyTypes";

const text = { type: "text", paragraphs: ["Hello"], sources: [1] };
const sources = [{ contentId: "12", title: "Guide", truncated: false }];
const section = (over: Record<string, unknown> = {}) => ({ sectionId: 5, stage: "product", title: "What it is", sortOrder: 0, contents: [{ contentId: 12, title: "Guide" }], status: "published", outOfDate: false, linksChanged: false, draft: null, published: { blocks: [text], sources, publishedBy: "a@x.com", publishedAt: "2026-12-08 10:00:00" }, ...over });

describe("the nine fixed stages", () => {
  it("are in the order of the Flight Deck design, with their numbers", () => {
    expect(STAGES.map((s) => s.number)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(STAGES.map((s) => s.key)).toEqual(["product", "problems", "icp", "positioning", "discovery", "stories", "battlecards", "pricing", "certify"]);
    expect(STAGES[0]).toMatchObject({ title: "Product overview", subtitle: "What it is" });
  });
});

describe("reading a section for an admin", () => {
  it("reads a whole section, with its published copy and linked contents", () => {
    const s = readAdminSection(section());
    expect(s).toMatchObject({ sectionId: 5, stage: "product", status: "published", contents: [{ contentId: 12, title: "Guide" }], draft: null });
    expect(s?.published?.blocks).toHaveLength(1);
    expect(s?.published?.publishedBy).toBe("a@x.com");
  });

  it.each([null, "x", 5, [], {}, section({ sectionId: "5" }), section({ stage: "nope" }), section({ title: " " })])("leaves out %j without failing", (raw) => {
    expect(readAdminSection(raw)).toBeNull();
  });

  it("shows a draft or published copy that has nothing to draw as not there", () => {
    const s = readAdminSection(section({ status: "draft", draft: { blocks: [{ type: "script" }], sources, generatedBy: "a", generatedAt: "2026-12-08 10:00:00" }, published: { blocks: "no", sources: "no" } }));
    expect(s?.draft).toBeNull();
    expect(s?.published).toBeNull();
    expect(s?.status).toBe("draft");
  });

  it("needs the draft's own time, because publishing sends it back", () => {
    expect(readAdminSection(section({ draft: { blocks: [text], sources, generatedBy: "a" } }))?.draft).toBeNull();
    expect(readAdminSection(section({ draft: { blocks: [text], sources, generatedBy: "a", generatedAt: "2026-12-08 10:00:00" } }))?.draft?.generatedAt).toBe("2026-12-08 10:00:00");
  });

  it("reads an unknown status as empty, and wrong-shaped lists as empty lists", () => {
    const s = readAdminSection(section({ status: "weird", contents: "no", published: null, outOfDate: "yes", linksChanged: 1 }));
    expect(s).toMatchObject({ status: "empty", contents: [], outOfDate: false, linksChanged: false });
  });

  it("keeps the flags the server sets", () => {
    expect(readAdminSection(section({ outOfDate: true, linksChanged: true }))).toMatchObject({ outOfDate: true, linksChanged: true });
  });

  it("keeps only the real source numbers in the blocks", () => {
    const s = readAdminSection(section({ published: { blocks: [{ ...text, paragraphSources: [[1, 9]] }], sources, publishedBy: "a", publishedAt: "t" } }));
    expect(s?.published?.blocks[0].sources).toEqual([1]);
  });
});

describe("reading a journey for an admin", () => {
  it("keeps the readable sections and drops the others", () => {
    const j = readAdminJourney({ routeId: 3, productName: "Choreo", sections: [section(), { nope: 1 }, section({ sectionId: 6, title: "Next" })] });
    expect(j?.sections.map((s) => s.sectionId)).toEqual([5, 6]);
    expect(j?.productName).toBe("Choreo");
  });

  it.each([null, "x", [], {}, { routeId: "3" }])("gives nothing for %j", (raw) => {
    expect(readAdminJourney(raw)).toBeNull();
  });

  it("takes a section list that is not a list as empty", () => {
    expect(readAdminJourney({ routeId: 3, sections: "no" })?.sections).toEqual([]);
  });

  it("puts a stage's sections in their order", () => {
    const all = [section({ sectionId: 1, sortOrder: 2 }), section({ sectionId: 2, sortOrder: 0 }), section({ sectionId: 3, stage: "pricing" }), section({ sectionId: 4, sortOrder: 1 })].map((r) => readAdminSection(r)!);
    expect(sectionsOfStage(all, "product").map((s) => s.sectionId)).toEqual([2, 4, 1]);
  });
});

describe("reading a journey for a seller", () => {
  const stage = (key: string, sections: unknown[]) => ({ stage: key, sections });
  const published = (id: number, over: Record<string, unknown> = {}) => ({ sectionId: id, title: `S${id}`, blocks: [text], sources, ...over });

  it("keeps the stages and sections that can be drawn", () => {
    const j = readSellerJourney({ routeId: 3, name: "Choreo", stages: [stage("product", [published(1), published(2, { blocks: [] })]), stage("nope", [published(3)]), stage("pricing", [])] });
    expect(j?.stages).toHaveLength(1);
    expect(j?.stages[0].sections.map((s) => s.sectionId)).toEqual([1]);
  });

  it("ignores a stage that is repeated", () => {
    const j = readSellerJourney({ routeId: 3, name: "C", stages: [stage("product", [published(1)]), stage("product", [published(2)])] });
    expect(j?.stages[0].sections.map((s) => s.sectionId)).toEqual([1]);
  });

  it.each([null, {}, { routeId: "3" }, []])("gives nothing for %j", (raw) => {
    expect(readSellerJourney(raw)).toBeNull();
  });
});

describe("reading the products", () => {
  it("reads the products and leaves out the unreadable ones", () => {
    expect(readJourneyProducts([{ routeId: 3, name: "Choreo", path: "/products/choreo", publishedSections: 2 }, { routeId: "x", name: "Bad" }, { routeId: 4, name: "" }, 5, null])).toEqual([{ routeId: 3, name: "Choreo", path: "/products/choreo", publishedSections: 2 }]);
    expect(readJourneyProducts("x")).toEqual([]);
  });
});

describe("the new fields of a section", () => {
  it("reads the format, the instruction, the sources setting, undo and how the writing stands", () => {
    const s = readAdminSection(section({ format: "cards-flip", prompt: " Stress cost ", showSources: false, canUndo: true, generation: { status: "generating", startedAt: "2026-12-08 10:00:00" } }));
    expect(s).toMatchObject({ format: "cards-flip", prompt: "Stress cost", showSources: false, canUndo: true, generation: { status: "generating", message: null, problems: [], startedAt: "2026-12-08 10:00:00" } });
  });

  it("falls back to a text section that shows its sources, with nothing being written", () => {
    expect(readAdminSection(section({ format: "carousel", generation: "x" }))).toMatchObject({ format: "text", prompt: "", showSources: true, canUndo: false, generation: { status: "idle", message: null, problems: [] } });
  });

  it("reads why a writing failed, and the contents it could not use", () => {
    const s = readAdminSection(section({ generation: { status: "failed", errorMessage: "No.", problems: [{ contentId: 9, title: "Pricing", message: "No access." }, { contentId: "x", message: "m" }, { contentId: 8, message: "" }] } }));
    expect(s?.generation).toEqual({ status: "failed", message: "No.", problems: [{ contentId: 9, title: "Pricing", message: "No access." }], startedAt: null });
  });

  it("names a content with no title by its number", () => {
    expect(readAdminSection(section({ generation: { status: "failed", problems: [{ contentId: 9, message: "No access." }] } }))?.generation.problems[0].title).toBe("Content 9");
  });

  it("reads where a source is, and whether sellers see the sources of a published section", () => {
    const s = readAdminSection(section({ published: { blocks: [text], sources: [{ contentId: "12", title: "Guide", truncated: false, path: "/products/apim", sectionId: 7 }], publishedBy: "a", publishedAt: "t", showSources: false } }));
    expect(s?.published?.sources[0]).toMatchObject({ path: "/products/apim", sectionId: 7 });
    expect(s?.published?.showSources).toBe(false);
  });

  it("reads the sources setting of what a seller reads", () => {
    const j = readSellerJourney({ routeId: 3, name: "C", stages: [{ stage: "product", sections: [{ sectionId: 1, title: "T", blocks: [text], sources, showSources: false }] }] });
    expect(j?.stages[0].sections[0].showSources).toBe(false);
  });

  it("offers the eleven formats, each with a hint", () => {
    expect(FORMATS).toHaveLength(11);
    expect(FORMATS.every((f) => f.label && f.hint)).toBe(true);
  });
});

describe("summaries and sizes", () => {
  const base = { sectionId: 5, stage: "product", title: "What it is", sortOrder: 0, contents: [], status: "empty", draft: null, published: null };

  it("reads the summaries of a section, and takes a server without them as none", () => {
    expect(readAdminSection(base)?.summaries).toEqual([]);
    const section = readAdminSection({ ...base, summaries: [
      { contentId: 12, status: "summarizing", sourceChars: 500000, summaryChars: null, targetChars: 150000, partsDone: 2, partsTotal: 8, errorMessage: null },
      { contentId: 13, status: "ready", sourceChars: 300000, summaryChars: 149000, targetChars: 150000, partsDone: 4, partsTotal: 4, errorMessage: null },
      { contentId: 14, status: "failed", partsDone: 1, partsTotal: 3, errorMessage: "The AI is busy." },
    ] });
    expect(section?.summaries).toEqual([
      { contentId: 12, status: "summarizing", sourceChars: 500000, summaryChars: null, targetChars: 150000, partsDone: 2, partsTotal: 8, message: null },
      { contentId: 13, status: "ready", sourceChars: 300000, summaryChars: 149000, targetChars: 150000, partsDone: 4, partsTotal: 4, message: null },
      { contentId: 14, status: "failed", sourceChars: null, summaryChars: null, targetChars: null, partsDone: 1, partsTotal: 3, message: "The AI is busy." },
    ]);
  });

  it("leaves out a summary that is not one", () => {
    const section = readAdminSection({ ...base, summaries: [null, { contentId: "x", status: "ready" }, { contentId: 1, status: "done" }, { contentId: 2, status: "ready", partsDone: -3 }] });
    expect(section?.summaries.map((s) => [s.contentId, s.partsDone])).toEqual([[2, 0]]);
  });

  it("marks a source that was summarised", () => {
    const section = readAdminSection({ ...base, status: "draft", draft: { blocks: [{ type: "callout", kind: "info", text: "Note", sources: [1] }], sources: [{ contentId: "12", title: "Deck", truncated: false, summarized: true }, { contentId: "13", title: "FAQ", truncated: false }], generatedBy: "a", generatedAt: "2026-12-11 10:00:00" } });
    expect(section?.draft?.sources.map((x) => x.summarized)).toEqual([true, undefined]);
  });

  const size = { limit: 400000, fullTotal: 600000, effectiveTotal: 600000, usesSummaries: true, fits: false, contents: [{ contentId: 1, title: "Deck", chars: 500000, state: "full", effectiveChars: 500000, minChars: 5000, canSummarize: true }, { contentId: 2, title: "", chars: 100000, state: "summarized", effectiveChars: 20000, minChars: 3000, canSummarize: false }] };

  it("reads the size check", () => {
    expect(readSizePlan(size)).toEqual({ ...size, contents: [{ ...size.contents[0] }, { ...size.contents[1], title: "Content 2" }] });
  });

  it("does not take a wrong shape for a size check that fits", () => {
    expect(readSizePlan(null)).toBeNull();
    expect(readSizePlan({ ...size, fits: "yes" })).toBeNull();
    expect(readSizePlan({ ...size, limit: 0 })).toBeNull();
    expect(readSizePlan({ ...size, fullTotal: -1 })).toBeNull();
  });

  it("leaves out a content of the size check that is not one, and reads an unknown state as full text", () => {
    const plan = readSizePlan({ ...size, contents: [{ ...size.contents[0], state: "odd" }, { contentId: 3 }, null] });
    expect(plan?.contents).toHaveLength(1);
    expect(plan?.contents[0].state).toBe("full");
  });
});

describe("a contents-only section", () => {
  const base = { sectionId: 5, stage: "product", title: "Videos", sortOrder: 0, contents: [], status: "empty", draft: null, published: null };

  it("is read as one, and a format it does not know is still read as text", () => {
    expect(readAdminSection({ ...base, format: "media" })?.format).toBe("media");
    expect(readAdminSection({ ...base, format: "carousel" })?.format).toBe("text");
  });

  it("reads its draft: the contents it shows", () => {
    const section = readAdminSection({ ...base, format: "media", status: "draft", draft: { blocks: [{ type: "media", items: [{ kind: "link", title: "Tour", link: "https://vimeo.com/1" }] }], sources: [], generatedBy: "a@x.com", generatedAt: "2026-12-11 08:10:00" } });
    expect(section?.draft?.blocks).toEqual([{ type: "media", sources: [], items: [{ kind: "link", title: "Tour", link: "https://vimeo.com/1", contentType: "", contentSubtype: "", picture: "", available: true }] }]);
  });

  it("shows sellers a section with its contents, and none with nothing left to show", () => {
    const journey = (items: unknown[]) => readSellerJourney({ routeId: 3, name: "Choreo", stages: [{ stage: "product", sections: [{ sectionId: 5, title: "Videos", blocks: [{ type: "media", items }], sources: [], showSources: false }] }] });
    expect(journey([{ kind: "link", title: "Tour", link: "https://vimeo.com/1" }])?.stages[0].sections).toHaveLength(1);
    expect(journey([])?.stages).toEqual([]);
  });
});
