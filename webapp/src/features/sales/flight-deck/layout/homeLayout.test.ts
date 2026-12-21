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
import { canAddCard, CARD_LABEL, cardLive, CARDS_MAX, DEFAULT_HOME_LAYOUT, freshCardId, isBannerAddress, isCalendarDay, isPagePath, layoutPayload, layoutsEqual, localToday, materialHidden, moved, newCard, QUICK_EXTRA_MAX, readLayout, scheduleLabel, withCards, withQuickExtra, type HomeCard, type HomeLayout } from "./homeLayout";

const base = (over: Partial<HomeLayout> = {}): unknown => ({ ...DEFAULT_HOME_LAYOUT, ...over });
const card = (over: Record<string, unknown> = {}) => ({ id: "c1", type: "featured", visible: true, size: "small", ...over });

describe("the default layout", () => {
  it("is the Home people saw before layouts: all sections, the six cards, and Products as a quick link", () => {
    expect(DEFAULT_HOME_LAYOUT.sections.map((s) => s.id)).toEqual(["quick", "today", "feed", "spotlight"]);
    expect(DEFAULT_HOME_LAYOUT.today.map((c) => c.type)).toEqual(["recent", "mustReads", "journey"]);
    expect(DEFAULT_HOME_LAYOUT.quick.extra).toEqual(["/products"]);
  });

  it("reads back as itself", () => {
    expect(readLayout(DEFAULT_HOME_LAYOUT)).toEqual(DEFAULT_HOME_LAYOUT);
  });
});

describe("readLayout", () => {
  it("falls back to the default for anything that isn't a layout", () => {
    for (const raw of [null, undefined, "x", 5, [], {}, { version: 2 }, { version: 1 }, { version: 1, sections: [], today: [], quick: {} }, { version: 1, sections: {}, today: [], quick: { extra: [] } }]) {
      expect(readLayout(raw)).toBe(DEFAULT_HOME_LAYOUT);
    }
  });

  it("keeps the order and visibility of sections, adds a missing one at the end, and drops unknown and repeated ones", () => {
    const layout = readLayout(base({ sections: [{ id: "feed", visible: false }, { id: "nope", visible: true }, { id: "feed", visible: true }, { id: "quick", visible: true }] as never }));
    expect(layout.sections).toEqual([{ id: "feed", visible: false }, { id: "quick", visible: true }, { id: "today", visible: true }, { id: "spotlight", visible: true }]);
  });

  it("keeps at most four quick-link pages, only real page paths, each once", () => {
    const layout = readLayout(base({ quick: { extra: ["/a", "/a", "b", "//x", "/c d", "/e?x", "/f", "/g", "/h", "/i"] } }));
    expect(layout.quick.extra).toEqual(["/a", "/f", "/g", "/h"]);
    expect(layout.quick.extra.length).toBeLessThanOrEqual(QUICK_EXTRA_MAX);
  });

  it("drops cards with an unknown type or size, no id, or an id already used", () => {
    const layout = readLayout(base({ today: [card({ id: "a" }), card({ id: "a" }), card({ id: "b", type: "weird" }), card({ id: "c", size: "huge" }), card({ id: "" }), { nope: 1 }, card({ id: "d", type: "recent" })] as never }));
    expect(layout.today.map((c) => c.id)).toEqual(["a", "d"]);
  });

  it("keeps no more than the most cards", () => {
    const many = Array.from({ length: CARDS_MAX + 5 }, (_, i) => card({ id: `c${i}` }));
    expect(readLayout(base({ today: many as never })).today).toHaveLength(CARDS_MAX);
  });

  it("trims text, drops empty fields, and cuts long ones", () => {
    const layout = readLayout(base({ today: [card({ eyebrow: "  Launch  ", title: "", text: "x".repeat(500), linkLabel: "   ", pagePath: "/products/api" })] as never }));
    expect(layout.today[0]).toEqual({ id: "c1", type: "featured", visible: true, size: "small", eyebrow: "Launch", text: "x".repeat(300), pagePath: "/products/api" });
  });

  it("drops a page path that isn't a page, and a material that isn't usable", () => {
    const layout = readLayout(base({ today: [card({ id: "a", pagePath: "https://evil.example.com" }), card({ id: "b", type: "material", material: { contentId: 4, title: "Deck", link: "http://insecure.example.com", type: "slides" } }), card({ id: "c", type: "material", material: { contentId: 5, title: "Deck", link: "https://example.com/d", type: "slides" } })] as never }));
    expect(layout.today[0]).not.toHaveProperty("pagePath");
    expect(layout.today[1]).not.toHaveProperty("material");
    expect(layout.today[2].material).toEqual({ contentId: 5, title: "Deck", link: "https://example.com/d", type: "slides" });
  });

  it("remembers that a material is hidden only when the backend says so", () => {
    const mat = { contentId: 5, title: "Deck", link: "https://example.com/d", type: "slides" };
    const layout = readLayout(base({ today: [card({ id: "a", type: "material", material: { ...mat, available: false } }), card({ id: "b", type: "material", material: { ...mat, available: true } }), card({ id: "c", type: "material", material: mat })] as never }));
    expect(layout.today[0].material?.available).toBe(false);
    expect(layout.today[1].material).not.toHaveProperty("available");
    expect(layout.today[2].material).not.toHaveProperty("available");
    expect(materialHidden(layout.today[0])).toBe(true);
    expect(materialHidden(layout.today[1])).toBe(false);
    expect(materialHidden({})).toBe(false);
  });

  it("treats only an explicit false as hidden", () => {
    const layout = readLayout(base({ today: [card({ id: "a", visible: false }), card({ id: "b", visible: undefined })] as never }));
    expect(layout.today.map((c) => c.visible)).toEqual([false, true]);
  });
});

describe("page paths", () => {
  it("accepts a plain path from the root and nothing else", () => {
    expect(isPagePath("/products/example")).toBe(true);
    expect(isPagePath("/products/example/deep-page-(x)")).toBe(true);
    for (const bad of ["products", "//x", "/a b", "/a?b", "/a#b", "/a\\b", "", null, 4]) expect(isPagePath(bad)).toBe(false);
  });
});

describe("editing helpers", () => {
  it("moves an entry, and leaves the list alone at either end", () => {
    expect(moved([1, 2, 3], 1, -1)).toEqual([2, 1, 3]);
    expect(moved([1, 2, 3], 1, 1)).toEqual([1, 3, 2]);
    expect(moved([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(moved([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
    expect(moved([1, 2, 3], 9, 1)).toEqual([1, 2, 3]);
  });

  it("never gives a copy that is the same list", () => {
    const list = [1, 2];
    expect(moved(list, 0, -1)).not.toBe(list);
  });

  it("keeps the quick links to four real pages", () => {
    expect(withQuickExtra(DEFAULT_HOME_LAYOUT, ["/a", "/b", "/c", "/d", "/e", "bad"]).quick.extra).toEqual(["/a", "/b", "/c", "/d"]);
  });

  it("lets a self-filling card be added once, and a page or material card any number of times", () => {
    expect(canAddCard(DEFAULT_HOME_LAYOUT, "recent")).toBe(false);
    expect(canAddCard(DEFAULT_HOME_LAYOUT, "mustReads")).toBe(false);
    expect(canAddCard(DEFAULT_HOME_LAYOUT, "featured")).toBe(true);
    expect(canAddCard(DEFAULT_HOME_LAYOUT, "material")).toBe(true);
    expect(canAddCard(withCards(DEFAULT_HOME_LAYOUT, DEFAULT_HOME_LAYOUT.today.filter((c) => c.type !== "recent")), "recent")).toBe(true);
  });

  it("allows no more cards once the most are there", () => {
    const full = withCards(DEFAULT_HOME_LAYOUT, Array.from({ length: CARDS_MAX }, (_, i) => newCard("featured", `c${i}`)));
    expect(canAddCard(full, "featured")).toBe(false);
  });

  it("makes a new card shown, wide for material and small otherwise, with an id of its own", () => {
    expect(newCard("featured", "x")).toEqual({ id: "x", type: "featured", visible: true, size: "small" });
    expect(newCard("material", "y").size).toBe("wide");
  });

  it("numbers a new card after the highest number already used, and starts at 1", () => {
    expect(freshCardId([])).toBe("1");
    expect(freshCardId(DEFAULT_HOME_LAYOUT.today.map((c) => c.id))).toBe("1");
    expect(freshCardId(["launch", "3", "7", "win"])).toBe("8");
    expect(freshCardId(["1", "2", "3"])).toBe("4");
  });

  it("never gives an id a card already has, even after cards are deleted", () => {
    expect(freshCardId(["1", "2", "5"])).toBe("6");
    expect(freshCardId(["2"])).toBe("3");
  });

  it("ignores ids that only look like numbers", () => {
    expect(freshCardId(["12abc", "x9", "1.5", "-4", "9999999999"])).toBe("1");
  });

  it("compares layouts by what they hold", () => {
    expect(layoutsEqual(DEFAULT_HOME_LAYOUT, readLayout(DEFAULT_HOME_LAYOUT))).toBe(true);
    expect(layoutsEqual(DEFAULT_HOME_LAYOUT, withQuickExtra(DEFAULT_HOME_LAYOUT, []))).toBe(false);
  });

  it("sends no empty optional fields", () => {
    const withBlanks: HomeLayout = { ...DEFAULT_HOME_LAYOUT, today: [{ id: "a", type: "featured", visible: true, size: "small", eyebrow: "  ", title: "T" } as HomeCard] };
    expect(layoutPayload(withBlanks).today[0]).toEqual({ id: "a", type: "featured", visible: true, size: "small", title: "T" });
  });
});

describe("a card's picture and dates", () => {
  const read = (over: Record<string, unknown>) => readLayout(base({ today: [card(over)] as never })).today[0];

  it("keeps a known picture and drops an unknown one", () => {
    expect(read({ scene: "radar" }).scene).toBe("radar");
    expect(read({ scene: "kitten" })).not.toHaveProperty("scene");
    expect(read({ scene: 4 })).not.toHaveProperty("scene");
  });

  it("keeps real days, and drops ones that aren't", () => {
    expect(read({ showFrom: "2026-11-02", showUntil: "2026-11-30" })).toMatchObject({ showFrom: "2026-11-02", showUntil: "2026-11-30" });
    const bad = read({ showFrom: "2026-02-30", showUntil: "tomorrow" });
    expect(bad).not.toHaveProperty("showFrom");
    expect(bad).not.toHaveProperty("showUntil");
  });

  it("drops both dates when they run backwards, and keeps a single date", () => {
    const backwards = read({ showFrom: "2026-12-01", showUntil: "2026-11-01" });
    expect(backwards).not.toHaveProperty("showFrom");
    expect(backwards).not.toHaveProperty("showUntil");
    expect(read({ showUntil: "2026-11-01" })).toMatchObject({ showUntil: "2026-11-01" });
  });

  it("is sent to the backend with its picture and dates", () => {
    const layout = readLayout(base({ today: [card({ scene: "hud", showFrom: "2026-11-02" })] as never }));
    expect(layoutPayload(layout).today[0]).toMatchObject({ scene: "hud", showFrom: "2026-11-02" });
  });
});

describe("isCalendarDay", () => {
  it("is true for real days only", () => {
    for (const ok of ["2026-11-30", "2024-02-29"]) expect(isCalendarDay(ok)).toBe(true);
    for (const bad of ["2026-02-30", "2026-13-01", "2026-1-01", "2026/11/30", "", "tomorrow", null, 20261130]) expect(isCalendarDay(bad)).toBe(false);
  });
});

describe("cardLive", () => {
  const live = (over: Partial<HomeCard>, today: string) => cardLive({ id: "a", type: "featured", visible: true, size: "small", ...over }, today);

  it("is shown on any day when it has no dates", () => {
    expect(live({}, "2026-11-15")).toBe(true);
  });

  it("is not shown when its material is hidden, and still shown when only the material is known", () => {
    const mat = { contentId: 5, title: "Deck", link: "https://example.com/d", type: "slides" };
    expect(live({ type: "material", material: { ...mat, available: false } }, "2026-11-15")).toBe(false);
    expect(live({ type: "material", material: mat }, "2026-11-15")).toBe(true);
  });

  it("is never shown when switched off", () => {
    expect(live({ visible: false }, "2026-11-15")).toBe(false);
    expect(live({ visible: false, showFrom: "2026-11-01", showUntil: "2026-11-30" }, "2026-11-15")).toBe(false);
  });

  it("shows on its first and last day, and not the day before or after", () => {
    const dates = { showFrom: "2026-11-10", showUntil: "2026-11-20" };
    expect(live(dates, "2026-11-09")).toBe(false);
    expect(live(dates, "2026-11-10")).toBe(true);
    expect(live(dates, "2026-11-20")).toBe(true);
    expect(live(dates, "2026-11-21")).toBe(false);
  });

  it("works with only a start, or only an end", () => {
    expect(live({ showFrom: "2026-11-10" }, "2026-12-31")).toBe(true);
    expect(live({ showFrom: "2026-11-10" }, "2026-11-09")).toBe(false);
    expect(live({ showUntil: "2026-11-10" }, "2026-01-01")).toBe(true);
    expect(live({ showUntil: "2026-11-10" }, "2026-11-11")).toBe(false);
  });

  it("compares days across a month and a year", () => {
    expect(live({ showFrom: "2026-12-30", showUntil: "2027-01-02" }, "2027-01-01")).toBe(true);
    expect(live({ showFrom: "2026-12-30", showUntil: "2027-01-02" }, "2027-01-03")).toBe(false);
  });
});

describe("localToday", () => {
  it("writes the viewer's own date as YYYY-MM-DD, with the zeros", () => {
    expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localToday(new Date(2026, 10, 30, 0, 1))).toBe("2026-11-30");
  });
});

describe("scheduleLabel", () => {
  it("says the dates in words, or nothing", () => {
    expect(scheduleLabel({ showFrom: "2026-11-02", showUntil: "2026-11-30" })).toBe("2 Nov 2026 to 30 Nov 2026");
    expect(scheduleLabel({ showFrom: "2026-11-02" })).toBe("From 2 Nov 2026");
    expect(scheduleLabel({ showUntil: "2026-11-30" })).toBe("Until 30 Nov 2026");
    expect(scheduleLabel({})).toBeNull();
  });
});

describe("what the layout editor says about each kind of card", () => {
  it("describes Must-reads as what it is, now that it works, and no longer says it is coming", () => {
    expect(CARD_LABEL.mustReads.hint).toBe("The contents admins marked as must-reads");
    expect(CARD_LABEL.mustReads.hint).not.toMatch(/coming soon/i);
  });

  it("still says the Sales journey card is coming, as it is until the AI Sales Journey is switched on", () => {
    expect(CARD_LABEL.journey.hint).toBe("Coming soon");
  });

  it("gives every kind of card a name and a description", () => {
    for (const type of ["featured", "material", "recent", "mustReads", "journey"] as const) {
      expect(CARD_LABEL[type].label.length).toBeGreaterThan(0);
      expect(CARD_LABEL[type].hint.length).toBeGreaterThan(0);
    }
  });
});

describe("the hero banner", () => {
  const raw = (banner: unknown) => ({ ...DEFAULT_HOME_LAYOUT, banner });
  it("is read for each kind of link", () => {
    expect(readLayout(raw({ visible: true, text: " Hi ", kind: "external", url: "https://example.com/a" })).banner).toEqual({ visible: true, text: "Hi", kind: "external", url: "https://example.com/a" });
    expect(readLayout(raw({ visible: true, tag: "New", text: "Hi", kind: "page", pagePath: "/products" })).banner?.pagePath).toBe("/products");
    expect(readLayout(raw({ visible: true, text: "Hi", kind: "material", material: { contentId: 3, title: "T", link: "https://example.com/y", type: "pdf" } })).banner?.material?.contentId).toBe(3);
  });
  it("is dropped when its link is not usable", () => {
    expect(readLayout(raw({ visible: true, text: "Hi", kind: "external", url: "javascript:alert(1)" })).banner).toBeUndefined();
    expect(readLayout(raw({ visible: true, text: "Hi", kind: "external", url: "http://example.com" })).banner).toBeUndefined();
    expect(readLayout(raw({ visible: true, text: "", kind: "page", pagePath: "/products" })).banner).toBeUndefined();
    expect(readLayout(raw({ visible: true, text: "Hi", kind: "page", pagePath: "//evil.com" })).banner).toBeUndefined();
  });
});

describe("isBannerAddress", () => {
  it.each([
    "https://example.com",
    "https://example.com/a/b?x=1#top",
    "https://example.com?q=1",
    "https://example.com:8443/x",
    "https://example.com:65535",
  ])("accepts %s", (url) => expect(isBannerAddress(url)).toBe(true));

  it.each([
    "http://example.com",
    "example.com",
    "javascript:alert(1)",
    "https://user:pass@example.com",
    "https://example.com/a b",
    "https://example.com/<b>",
    "https://example.com:65536",
    "https://example.com:0",
    "https://-example.com",
    "https://example.com/\u202Eevil",
    "https://999.999.999.999/news",
    "HTTPS://example.com/news",
    `https://example.com/${"a".repeat(500)}`,
  ])("refuses %s", (url) => expect(isBannerAddress(url)).toBe(false));

  it("refuses what is not text", () => expect(isBannerAddress(undefined)).toBe(false));
});
