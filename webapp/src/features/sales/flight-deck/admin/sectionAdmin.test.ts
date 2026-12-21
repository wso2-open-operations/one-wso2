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
import { BLANK_SECTION_FORM, createSectionPayload, formFromSection, sectionLabels, sectionTypeName, updateSectionPayload, validateSectionForm } from "./sectionAdmin";

const ok = { ...BLANK_SECTION_FORM, title: "Decks" };

describe("validateSectionForm", () => {
  it("accepts a content section, with or without a title", () => {
    expect(validateSectionForm(ok)).toEqual({});
    expect(validateSectionForm(BLANK_SECTION_FORM)).toEqual({});
  });
  it("wants a title to be at least 4 letters when there is one", () => {
    expect(validateSectionForm({ ...ok, title: "abc" }).title).toMatch(/at least 4/);
    expect(validateSectionForm({ ...ok, title: "x".repeat(301) }).title).toMatch(/under 300/);
  });
  it("needs an https image for a banner", () => {
    const banner = { ...ok, sectionType: "image" };
    expect(validateSectionForm(banner).imageUrl).toBe("Add the image link.");
    expect(validateSectionForm({ ...banner, imageUrl: "http://x.com/a.png" }).imageUrl).toMatch(/https/);
    expect(validateSectionForm({ ...banner, imageUrl: "https://x.com/a.png" })).toEqual({});
  });
  it("wants the link it leads to to be https when there is one", () => {
    expect(validateSectionForm({ ...ok, redirectUrl: "javascript:alert(1)" }).redirectUrl).toMatch(/https/);
    expect(validateSectionForm({ ...ok, redirectUrl: "https://x.com" })).toEqual({});
  });
  it("needs the tag of an older vertical section", () => {
    expect(validateSectionForm({ ...ok, sectionType: "vertical" }).tags).toMatch(/needs its tag/);
    expect(validateSectionForm({ ...ok, sectionType: "vertical", tags: "APIM" })).toEqual({});
  });
});

describe("the payloads", () => {
  it("adds a content section with only what it has", () => {
    expect(createSectionPayload({ ...ok, description: " About " }, 7)).toEqual({ routeId: 7, sectionType: "section", title: "Decks", description: "About" });
  });
  it("adds a banner with its picture and where it leads, and keeps no picture on a content section", () => {
    expect(createSectionPayload({ ...ok, sectionType: "image", imageUrl: " https://x.com/a.png ", redirectUrl: "https://x.com" }, 7)).toEqual({ routeId: 7, sectionType: "image", title: "Decks", imageUrl: "https://x.com/a.png", redirectUrl: "https://x.com" });
    expect(createSectionPayload({ ...ok, imageUrl: "https://x.com/a.png" }, 7)).not.toHaveProperty("imageUrl");
  });
  it("sends only what changed, and nothing when nothing did", () => {
    const original = formFromSection({ sectionId: 1, title: "Decks", description: "About", sectionType: "section", sectionOrder: 1 });
    expect(updateSectionPayload(original, original)).toBeNull();
    expect(updateSectionPayload(original, { ...original, title: "Playbooks" })).toEqual({ title: "Playbooks" });
    expect(updateSectionPayload(original, { ...original, sectionType: "image", imageUrl: "https://x.com/a.png" })).toEqual({ sectionType: "image", imageUrl: "https://x.com/a.png" });
  });
});

describe("styling a section's title and description", () => {
  it("sends the styles with a new section only when there are some", () => {
    expect(createSectionPayload(ok, 7)).not.toHaveProperty("customSectionTheme");
    expect(createSectionPayload({ ...ok, titleStyle: { color: "#ff0000", fontWeight: "bolder" }, descriptionStyle: { fontStyle: "italic" } }, 7)).toMatchObject({ customSectionTheme: { title: { color: "#ff0000", fontWeight: "bolder" }, description: { fontStyle: "italic" } } });
  });
  it("reads the styles of a section for the form, and sends a change with everything else it stores kept", () => {
    const original = formFromSection({ sectionId: 1, title: "Decks", sectionType: "image", sectionOrder: 1, customSectionTheme: { title: { color: "#ff0000" }, cropSizing: { width: 10, height: 5, x: 1, y: 2 } } });
    expect(original.titleStyle).toEqual({ color: "#ff0000" });
    expect(updateSectionPayload(original, original)).toBeNull();
    expect(updateSectionPayload(original, { ...original, descriptionStyle: { fontSize: 20 } })).toEqual({ customSectionTheme: { title: { color: "#ff0000" }, description: { fontSize: 20 }, cropSizing: { width: 10, height: 5, x: 1, y: 2 } } });
  });
  it("keeps a title's stored rich text when only the description style changes", () => {
    const original = formFromSection({ sectionId: 1, title: "Decks", sectionType: "section", sectionOrder: 1, customSectionTheme: { title: { color: "#ff0000", richText: true, htmlContent: "<p>Decks</p>" } } });
    expect(updateSectionPayload(original, { ...original, descriptionStyle: { fontSize: 20 } })).toEqual({ customSectionTheme: { title: { richText: true, htmlContent: "<p>Decks</p>", color: "#ff0000" }, description: { fontSize: 20 } } });
    expect(updateSectionPayload(original, { ...original, titleStyle: {} })).toEqual({ customSectionTheme: { title: { richText: true, htmlContent: "<p>Decks</p>" } } });
  });
  it("takes a style out when it is cleared", () => {
    const original = formFromSection({ sectionId: 1, title: "Decks", sectionType: "section", sectionOrder: 1, customSectionTheme: { title: { color: "#ff0000" } } });
    expect(updateSectionPayload(original, { ...original, titleStyle: {} })).toEqual({ customSectionTheme: {} });
  });
});

describe("cropping a banner's picture", () => {
  const crop = { x: 10, y: 20, width: 300, height: 100 };
  it("sends the crop with a new banner, and none with a section of contents", () => {
    expect(createSectionPayload({ ...ok, sectionType: "image", imageUrl: "https://x.com/a.png", crop }, 7)).toMatchObject({ customSectionTheme: { cropSizing: crop } });
    expect(createSectionPayload({ ...ok, crop }, 7)).not.toHaveProperty("customSectionTheme");
  });
  it("sends a changed crop with the styles and everything else stored kept, and a reset takes it out", () => {
    const original = formFromSection({ sectionId: 1, title: "Decks", sectionType: "image", imageUrl: "https://x.com/a.png", sectionOrder: 1, customSectionTheme: { title: { color: "#ff0000" }, cropSizing: crop } });
    expect(original.crop).toEqual(crop);
    expect(updateSectionPayload(original, original)).toBeNull();
    expect(updateSectionPayload(original, { ...original, crop: { ...crop, x: 50 } })).toEqual({ customSectionTheme: { title: { color: "#ff0000" }, cropSizing: { ...crop, x: 50 } } });
    expect(updateSectionPayload(original, { ...original, crop: null })).toEqual({ customSectionTheme: { title: { color: "#ff0000" } } });
  });
});

describe("sectionTypeName", () => {
  it("names the kinds", () => {
    expect(sectionTypeName("section")).toBe("Contents");
    expect(sectionTypeName("image")).toBe("Image banner");
    expect(sectionTypeName("vertical")).toBe("Vertical (by tag)");
    expect(sectionTypeName("other")).toBe("other");
  });
});

describe("sectionLabels", () => {
  const sec = (sectionId: number, title: string | null | undefined) => ({ sectionId, title: title as string });

  it("is the title, as it is", () => {
    expect([...sectionLabels([sec(1, "Decks"), sec(2, "Price lists")]).values()]).toEqual(["Decks", "Price lists"]);
  });

  it("calls a section with no title (none, blank or spaces) '(No title)', so there is something to see and pick", () => {
    expect([...sectionLabels([sec(1, ""), sec(2, null)]).values()].every((l) => l.startsWith("(No title)"))).toBe(true);
    expect(sectionLabels([sec(5, "")]).get(5)).toBe("(No title)");
    expect(sectionLabels([sec(5, "   ")]).get(5)).toBe("(No title)");
    expect(sectionLabels([sec(5, undefined)]).get(5)).toBe("(No title)");
  });

  it("tells sections called the same apart by their place on the page", () => {
    const labels = sectionLabels([sec(10, "Decks"), sec(11, ""), sec(12, "Decks"), sec(13, "  "), sec(14, "Other")]);
    expect(labels.get(10)).toBe("Decks #1");
    expect(labels.get(12)).toBe("Decks #3");
    expect(labels.get(11)).toBe("(No title) #2");
    expect(labels.get(13)).toBe("(No title) #4");
    expect(labels.get(14)).toBe("Other");
  });

  it("never gives two sections the same label, even when a made-up number matches a real title", () => {
    const labels = sectionLabels([sec(1, "Decks"), sec(2, "Decks"), sec(3, "Decks #1")]);
    expect(labels.get(3)).toBe("Decks #1");
    expect(labels.get(2)).toBe("Decks #2");
    expect(labels.get(1)).toBe("Decks #1 (1)");
    expect(new Set(labels.values()).size).toBe(3);
    const many = sectionLabels([sec(1, "A"), sec(2, "A"), sec(3, "A #1"), sec(4, "A #1"), sec(5, "A #2")]);
    expect(new Set(many.values()).size).toBe(5);
  });

  it("is empty for no sections", () => {
    expect(sectionLabels([]).size).toBe(0);
  });
});

describe("a section's rich title and description", () => {
  const BOLD = "<p><strong>Big</strong> news</p>";
  const richSection = { sectionId: 1, title: "Big news", description: "Read on", sectionType: "section", sectionOrder: 1, customSectionTheme: { title: { fontSize: 30, richText: true, htmlContent: BOLD }, description: { richText: true, htmlContent: "<h3>Read</h3><p>on</p>" } } };

  it("is read into the form as rich text, and a plain section as none", () => {
    const form = formFromSection(richSection);
    expect(form.titleHtml).toBe(BOLD);
    expect(form.descriptionHtml).toBe("<h3>Read</h3><p>on</p>");
    expect(form.title).toBe("Big news");
    const plain = formFromSection({ sectionId: 2, title: "Plain", sectionType: "section", sectionOrder: 2 });
    expect(plain.titleHtml).toBe("");
    expect(plain.descriptionHtml).toBe("");
    expect(formFromSection({ ...richSection, customSectionTheme: { title: { richText: true, htmlContent: "<p><br></p>" } } }).titleHtml).toBe("");
  });

  it("is sent with a new section, with the plain words beside it", () => {
    const payload = createSectionPayload({ ...BLANK_SECTION_FORM, title: "Big news", titleHtml: BOLD, description: "Read on", descriptionHtml: "<h3>Read</h3><p>on</p>" }, 3);
    expect(payload).toMatchObject({ title: "Big news", description: "Read on", customSectionTheme: { title: { richText: true, htmlContent: BOLD }, description: { richText: true, htmlContent: "<h3>Read</h3><p>on</p>" } } });
  });

  it("is cleaned before it is sent, and nothing is sent for rich text that is empty", () => {
    const payload = createSectionPayload({ ...BLANK_SECTION_FORM, title: "Big news", titleHtml: BOLD + "<script>alert(1)</script>", descriptionHtml: "<p><br></p>" }, 3);
    expect(JSON.stringify(payload)).not.toMatch(/script/);
    expect((payload.customSectionTheme as { description?: unknown }).description).toBeUndefined();
    expect(createSectionPayload({ ...BLANK_SECTION_FORM, title: "Plain words" }, 3)).not.toHaveProperty("customSectionTheme");
  });

  it("is sent on an edit when it changed, keeping the rest of the section's style", () => {
    const original = formFromSection(richSection);
    const payload = updateSectionPayload(original, { ...original, titleHtml: "<p><em>Big</em> news</p>" });
    expect(payload).toEqual({ customSectionTheme: { title: { fontSize: 30, richText: true, htmlContent: "<p><em>Big</em> news</p>" }, description: { richText: true, htmlContent: "<h3>Read</h3><p>on</p>" } } });
  });

  it("is taken away when the formatting is taken off, along with nothing else", () => {
    const original = formFromSection(richSection);
    const payload = updateSectionPayload(original, { ...original, titleHtml: "", descriptionHtml: "" });
    expect(payload).toEqual({ customSectionTheme: { title: { fontSize: 30 } } });
  });

  it("sends nothing when nothing changed, and nothing about rich text when only the title's words changed plainly", () => {
    const original = formFromSection(richSection);
    expect(updateSectionPayload(original, { ...original })).toBeNull();
    const plain = formFromSection({ sectionId: 2, title: "Plain", sectionType: "section", sectionOrder: 2 });
    expect(updateSectionPayload(plain, { ...plain, title: "Plain words" })).toEqual({ title: "Plain words" });
  });
});
