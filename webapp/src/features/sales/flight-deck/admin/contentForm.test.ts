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
import type { AdminContentRow } from "../api/flightDeckTypes";
import { allowsOptionalTranscript, BLANK_FORM, createPayload, formFromRow, hasTranscriptField, isGoogleDriveLink, isValidLink, needsTranscript, noteHtmlOf, splitTags, themeOfRow, TILE, typeName, updatePayload, validateForm, type ContentForm } from "./contentForm";

const row = (over: Partial<AdminContentRow> = {}): AdminContentRow => ({
  contentId: 5,
  description: "Pitch deck",
  contentLink: "https://docs.google.com/presentation/d/abc",
  contentType: "slides",
  contentSubtype: null,
  tags: "APIM, Banking",
  note: "A note",
  thumbnail: null,
  isVisible: true,
  createdOn: "2026-10-01 10:00:00.000000",
  createdBy: "a@wso2.com",
  lastVerifiedOn: null,
  lastVerifiedBy: null,
  stylingInfo: null,
  mustReadSince: null,
  sectionId: 9,
  sectionTitle: "Decks",
  pageId: 3,
  pageName: "Products",
  pagePath: "/products",
  ...over,
});
const filled = (over: Partial<ContentForm> = {}): ContentForm => ({ ...BLANK_FORM, pagePath: "/products", where: "9", description: "Title", contentLink: "https://example.com/a", ...over });

describe("the picture of a content", () => {
  const old = "https://a b.com/old.png";
  const original = { contentLink: "https://example.com/a", transcriptLink: "", thumbnail: old };

  it("refuses a malformed picture address that is new or changed", () => {
    expect(validateForm(filled({ thumbnail: "https://" }), "add")).toHaveProperty("thumbnail");
    expect(validateForm(filled({ thumbnail: "https://[bad]" }), "edit", false, false, original)).toHaveProperty("thumbnail");
  });

  it("does not block an edit when the picture is the one the content already had", () => {
    expect(validateForm(filled({ thumbnail: old }), "edit", false, false, original)).not.toHaveProperty("thumbnail");
    expect(validateForm(filled({ thumbnail: ` ${old} ` }), "edit", false, false, original)).not.toHaveProperty("thumbnail");
  });
});

describe("links", () => {
  it("accepts the addresses the backend accepts, and nothing else", () => {
    expect(isValidLink("https://example.com/path?x=1")).toBe(true);
    expect(isValidLink(" https://www.example.co.uk ")).toBe(true);
    for (const bad of ["example.com", "javascript:alert(1)", "https://localhost/x", "https://exa mple.com", "", "https://"]) expect(isValidLink(bad)).toBe(false);
  });
});

describe("the optional transcript link of a web page", () => {
  it("is offered to a web page only, and never replaces what the other material needs", () => {
    expect(allowsOptionalTranscript("external", "generic")).toBe(true);
    for (const [type, subtype] of [["external", "gdoc"], ["external", "pdf"], ["external", "video"], ["lms", "generic"], ["salesforce", "generic"], ["slides", "generic"]]) {
      expect(allowsOptionalTranscript(type, subtype)).toBe(false);
    }
    expect(hasTranscriptField("external", "generic")).toBe(true);
    expect(hasTranscriptField("external", "video")).toBe(true);
    expect(hasTranscriptField("lms", "generic")).toBe(true);
    expect(hasTranscriptField("external", "gdoc")).toBe(false);
    expect(hasTranscriptField("slides", "generic")).toBe(false);
  });

  it("is a Google Docs or Drive link, and nothing else", () => {
    expect(isGoogleDriveLink("https://docs.google.com/document/d/abc/edit")).toBe(true);
    expect(isGoogleDriveLink(" https://drive.google.com/file/d/abc/view ")).toBe(true);
    for (const bad of ["", "nope", "http://docs.google.com/document/d/abc", "https://example.com/page", "https://docs.google.com.evil.com/x", "https://evil.com/docs.google.com"]) {
      expect(isGoogleDriveLink(bad)).toBe(false);
    }
  });

  const page = (over: Partial<ContentForm> = {}): ContentForm => filled({ contentType: "external", contentSubtype: "generic", ...over });
  const DOC = "https://docs.google.com/document/d/abc/edit";

  it("may be left empty, and is checked only when one is given", () => {
    expect(validateForm(page({ transcriptLink: "" }), "add")).toEqual({});
    expect(validateForm(page({ transcriptLink: DOC }), "add")).toEqual({});
    expect(validateForm(page({ transcriptLink: "nope" }), "add").transcriptLink).toBe("That doesn't look like a web address.");
    expect(validateForm(page({ transcriptLink: "https://intranet.example.com/page" }), "add").transcriptLink).toBe("Use a Google Docs or Drive link.");
    // One saved before is left alone, so it never blocks an edit of something else
    expect(validateForm(page({ transcriptLink: "https://intranet.example.com/page" }), "edit", false, false, { contentLink: "https://example.com/a", transcriptLink: "https://intranet.example.com/page" }).transcriptLink).toBeUndefined();
    // The other kinds of link have no such field, so nothing is checked
    expect(validateForm(filled({ contentType: "external", contentSubtype: "gdoc", transcriptLink: "nope" }), "add")).toEqual({});
  });

  it("is sent when a new web page has one, and left out when it has none or is not a web page", () => {
    expect(createPayload(page({ transcriptLink: ` ${DOC} ` }), { routeId: 3 })).toMatchObject({ contentSubtype: "generic", transcriptLink: DOC });
    expect(createPayload(page({ transcriptLink: "" }), { routeId: 3 })).not.toHaveProperty("transcriptLink");
    expect(createPayload(page({ transcriptLink: "  " }), { routeId: 3 })).not.toHaveProperty("transcriptLink");
    expect(createPayload(page({ contentSubtype: "gdoc", transcriptLink: DOC }), { routeId: 3 })).not.toHaveProperty("transcriptLink");
  });

  it("is sent on an edit when it was added, changed or taken away, and not when it was left as it was", () => {
    const web = { ...row(), contentType: "external", contentSubtype: "generic" } as ReturnType<typeof row>;
    expect(updatePayload(web, "", { ...formFromRow(web, ""), transcriptLink: DOC })).toEqual({ transcriptLink: DOC });
    expect(updatePayload(web, DOC, { ...formFromRow(web, DOC), transcriptLink: "https://docs.google.com/document/d/new" })).toEqual({ transcriptLink: "https://docs.google.com/document/d/new" });
    expect(updatePayload(web, DOC, { ...formFromRow(web, DOC), transcriptLink: "" })).toEqual({ transcriptLink: "" });
    expect(updatePayload(web, DOC, { ...formFromRow(web, DOC), description: "A new title" })).toEqual({ description: "A new title" });
    expect(updatePayload(web, "", { ...formFromRow(web, ""), contentSubtype: "gdoc", transcriptLink: DOC })).not.toHaveProperty("transcriptLink");
  });
});

describe("needsTranscript", () => {
  it("is for video links, LMS and Salesforce only", () => {
    expect(needsTranscript("external", "video")).toBe(true);
    expect(needsTranscript("lms", "generic")).toBe(true);
    expect(needsTranscript("salesforce", "generic")).toBe(true);
    expect(needsTranscript("external", "pdf")).toBe(false);
    expect(needsTranscript("slides", "generic")).toBe(false);
    expect(needsTranscript("youtube", "generic")).toBe(false);
  });
});

describe("names and tags", () => {
  it("names each type", () => {
    expect(typeName("slides", null)).toBe("Google Slides");
    expect(typeName("external", "pdf")).toBe("PDF");
    expect(typeName("external", null)).toBe("Link");
    expect(typeName("external", "generic")).toBe("Web page");
    expect(typeName("route_content", null)).toBe("Page tile");
    expect(typeName(null, null)).toBe("Content");
  });

  it("splits tags and drops blanks", () => {
    expect(splitTags(" a, b ,, c ")).toEqual(["a", "b", "c"]);
    expect(splitTags(null)).toEqual([]);
    expect(splitTags("")).toEqual([]);
  });
});

describe("validateForm", () => {
  it("passes a complete form", () => {
    expect(validateForm(filled(), "add")).toEqual({});
  });

  it("asks for a place, a title and a link when adding", () => {
    const errors = validateForm({ ...BLANK_FORM }, "add");
    expect(Object.keys(errors).sort()).toEqual(["contentLink", "description", "where"]);
  });

  it("doesn't ask an edit for a place", () => {
    expect(validateForm({ ...filled(), pagePath: "", where: "" }, "edit").where).toBeUndefined();
  });

  it("rejects a bad link, a too-long title, a bad picture address and a bad stand-in document", () => {
    const errors = validateForm(filled({ contentLink: "nope", description: "x".repeat(400), thumbnail: "http://x.com/a.png", contentType: "lms", transcriptLink: "nope" }), "add");
    expect(Object.keys(errors).sort()).toEqual(["contentLink", "description", "thumbnail", "transcriptLink"]);
  });

  it("doesn't mind the stand-in document being empty (the backend decides when it is required)", () => {
    expect(validateForm(filled({ contentType: "lms", transcriptLink: "" }), "add")).toEqual({});
  });

  it("ignores type fields for a page tile", () => {
    expect(validateForm(filled({ contentType: "lms", transcriptLink: "nope", where: TILE }), "add", true)).toEqual({});
  });
});

describe("createPayload", () => {
  it("puts a content in a section, and sends only what was filled", () => {
    expect(createPayload(filled({ tags: ["APIM", "Banking"], noteHtml: "<p>Note</p>" }), { routeId: 3 })).toEqual({
      sectionId: 9,
      contentLink: "https://example.com/a",
      contentType: "slides",
      description: "Title",
      note: "Note",
      customContentTheme: { note: { richText: true, htmlContent: "<p>Note</p>" } },
      tags: "APIM,Banking",
      isReused: false,
    });
  });

  it("adds the subtype for a link, and the stand-in document when it applies", () => {
    const payload = createPayload(filled({ contentType: "external", contentSubtype: "video", transcriptLink: " https://docs.google.com/document/d/x " }), { routeId: 3 });
    expect(payload).toMatchObject({ contentType: "external", contentSubtype: "video", transcriptLink: "https://docs.google.com/document/d/x" });
    expect(createPayload(filled({ contentType: "slides", contentSubtype: "video", transcriptLink: "https://docs.google.com/document/d/x" }), { routeId: 3 })).not.toHaveProperty("transcriptLink");
  });

  it("attaches a tile to the page itself", () => {
    const payload = createPayload(filled({ where: TILE, contentType: "lms", thumbnail: "https://x.com/a.png" }), { routeId: 3 });
    expect(payload).toMatchObject({ routeId: 3, contentType: "route_content" });
    expect(payload).not.toHaveProperty("sectionId");
    expect(payload).not.toHaveProperty("contentSubtype");
    expect(payload).not.toHaveProperty("transcriptLink");
  });
});

describe("formFromRow and updatePayload", () => {
  it("fills the form from a row", () => {
    expect(formFromRow(row(), "https://docs.google.com/document/d/t")).toMatchObject({ description: "Pitch deck", contentType: "slides", contentSubtype: "generic", tags: ["APIM", "Banking"], transcriptLink: "https://docs.google.com/document/d/t", thumbnail: "" });
  });

  it("is nothing when nothing changed", () => {
    expect(updatePayload(row(), "", formFromRow(row()))).toBeNull();
  });

  it("sends only the title when only the title changed", () => {
    expect(updatePayload(row(), "", { ...formFromRow(row()), description: "New title" })).toEqual({ description: "New title" });
  });

  it("sends changed tags as text, including clearing them", () => {
    expect(updatePayload(row(), "", { ...formFromRow(row()), tags: ["APIM"] })).toEqual({ tags: "APIM" });
    expect(updatePayload(row(), "", { ...formFromRow(row()), tags: [] })).toEqual({ tags: "" });
  });

  it("sends the new type and subtype together", () => {
    expect(updatePayload(row(), "", { ...formFromRow(row()), contentType: "external", contentSubtype: "pdf" })).toEqual({ contentType: "external", contentSubtype: "pdf" });
  });

  it("sends the stand-in document only when it applies and changed", () => {
    const video = row({ contentType: "external", contentSubtype: "video" });
    expect(updatePayload(video, "https://docs.google.com/document/d/old", { ...formFromRow(video, "https://docs.google.com/document/d/old") })).toBeNull();
    expect(updatePayload(video, "https://docs.google.com/document/d/old", { ...formFromRow(video, "https://docs.google.com/document/d/new") })).toEqual({ transcriptLink: "https://docs.google.com/document/d/new" });
  });

  it("marks a content verified, on its own", () => {
    expect(updatePayload(row(), "", { ...formFromRow(row()), verify: true })).toEqual({ verifyContent: true });
  });

  it("never changes the type of a page tile", () => {
    const tile = row({ contentType: "route_content" });
    expect(updatePayload(tile, "", { ...formFromRow(tile), contentType: "lms", description: "Renamed" })).toEqual({ description: "Renamed" });
  });
});


describe("validating an edit", () => {
  const withPort = filled({ contentLink: "https://example.com:8080/deck", where: "9" });
  it("does not check a link again when it is left as it was, so an older content can still be edited", () => {
    expect(validateForm(withPort, "edit").contentLink).toMatch(/doesn't look like a web address/);
    expect(validateForm(withPort, "edit", false, false, { contentLink: "https://example.com:8080/deck", transcriptLink: "" }).contentLink).toBeUndefined();
    expect(validateForm({ ...withPort, contentLink: "not a link" }, "edit", false, false, { contentLink: "https://example.com:8080/deck", transcriptLink: "" }).contentLink).toBeDefined();
  });
});

describe("reused content", () => {
  it("is sent with a new content when ticked, and never for a page tile", () => {
    expect(createPayload(filled({ reused: true }), { routeId: 3 })).toMatchObject({ isReused: true });
    expect(createPayload(filled({ reused: true, where: TILE }), { routeId: 3 })).toMatchObject({ isReused: false });
  });
  it("opens as the content is, and is sent when edited only if it changed", () => {
    const copy = row({ isReused: true });
    const form = formFromRow(copy);
    expect(form.reused).toBe(true);
    expect(updatePayload(copy, "", form)).toBeNull();
    expect(updatePayload(copy, "", { ...form, reused: false })).toEqual({ isReused: false });
    const plain = row();
    expect(formFromRow(plain).reused).toBe(false);
    expect(updatePayload(plain, "", { ...formFromRow(plain), reused: true })).toEqual({ isReused: true });
  });
});

describe("the note as rich text", () => {
  const theme = (extra: Record<string, unknown> = {}) => JSON.stringify({ note: { richText: true, htmlContent: "<p>Rich <strong>note</strong></p>" }, ...extra });

  it("reads the stored rich text, or else the plain note as paragraphs, or nothing", () => {
    expect(noteHtmlOf({ stylingInfo: theme(), note: "Rich note" })).toBe("<p>Rich <strong>note</strong></p>");
    expect(noteHtmlOf({ stylingInfo: null, note: "Line one\n\nLine two" })).toBe("<p>Line one</p><p>Line two</p>");
    expect(noteHtmlOf({ stylingInfo: null, note: null })).toBe("");
    expect(noteHtmlOf({ stylingInfo: JSON.stringify({ note: { htmlContent: "<p><br></p>" } }), note: "Fallback" })).toBe("<p>Fallback</p>");
  });

  it("cleans the stored rich text as it is read", () => {
    expect(noteHtmlOf({ stylingInfo: JSON.stringify({ note: { htmlContent: "<p>ok</p><script>alert(1)</script>" } }), note: null })).toBe("<p>ok</p>");
  });

  it("reads styling that is missing or can't be read as none", () => {
    expect(themeOfRow({ stylingInfo: null })).toEqual({});
    expect(themeOfRow({ stylingInfo: "not json" })).toEqual({});
    expect(themeOfRow({ stylingInfo: "[1,2]" })).toEqual({});
    expect(themeOfRow({ stylingInfo: '"text"' })).toEqual({});
  });

  it("fills the form with it, and sends nothing when it is left alone, even for a plain note", () => {
    const rich = row({ stylingInfo: theme() });
    expect(formFromRow(rich).noteHtml).toBe("<p>Rich <strong>note</strong></p>");
    expect(updatePayload(rich, "", formFromRow(rich))).toBeNull();
    const plain = row({ note: "Just words" });
    expect(updatePayload(plain, "", formFromRow(plain))).toBeNull();
  });

  it("sends the plain words and the rich text together when the note changes, keeping the rest of the styling", () => {
    const original = row({ stylingInfo: theme({ title: { color: "#112233" }, cropSizing: { width: 1, height: 2, x: 3, y: 4 } }) });
    const payload = updatePayload(original, "", { ...formFromRow(original), noteHtml: "<p>New <em>words</em></p>" });
    expect(payload).toEqual({
      note: "New words",
      customContentTheme: { title: { color: "#112233" }, cropSizing: { width: 1, height: 2, x: 3, y: 4 }, note: { richText: true, htmlContent: "<p>New <em>words</em></p>" } },
    });
  });

  it("clears the note, and its rich text, but keeps the rest of the styling", () => {
    const original = row({ stylingInfo: theme({ title: { color: "#112233" } }) });
    expect(updatePayload(original, "", { ...formFromRow(original), noteHtml: "" })).toEqual({ note: "", customContentTheme: { title: { color: "#112233" } } });
  });

  it("stores what was typed cleaned of anything unsafe", () => {
    const payload = updatePayload(row({ note: null }), "", { ...formFromRow(row({ note: null })), noteHtml: '<p>Hi</p><script>alert(1)</script><a href="javascript:alert(1)">x</a>' });
    expect(JSON.stringify(payload)).not.toContain("script");
    expect(JSON.stringify(payload)).not.toContain("javascript");
  });

  it("sends a new content's note as plain words and rich text, and nothing when it is empty", () => {
    expect(createPayload(filled({ noteHtml: "<p>Hello <strong>there</strong></p>" }), { routeId: 3 })).toMatchObject({ note: "Hello there", customContentTheme: { note: { richText: true, htmlContent: "<p>Hello <strong>there</strong></p>" } } });
    const none = createPayload(filled({ noteHtml: "<p><br></p>" }), { routeId: 3 });
    expect(none).not.toHaveProperty("note");
    expect(none).not.toHaveProperty("customContentTheme");
  });
});
