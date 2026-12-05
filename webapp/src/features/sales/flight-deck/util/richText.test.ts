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

import { describe, expect, it, vi } from "vitest";
import { canonicalNote, isBlankNote, noteHtmlToPlain, normaliseLists, plainToNoteHtml, sanitizeNoteHtml } from "./richText";

describe("sanitizeNoteHtml: what is kept", () => {
  it("keeps the formatting a note can have", () => {
    const html = "<p><strong>Bold</strong> <em>it</em> <u>under</u> H<sub>2</sub>O x<sup>2</sup></p><blockquote>Quote</blockquote><ul><li>One</li></ul><ol><li>Two</li></ol>";
    expect(sanitizeNoteHtml(html)).toBe(html);
  });
  it("keeps colours, weight, style and size as inline styles, and drops any other style", () => {
    const out = sanitizeNoteHtml('<span style="color: red; background-color: #ff0; position: fixed; font-size: 18px; width: 100%">x</span>');
    expect(out).toContain("color: red");
    expect(out).toContain("background-color: #ff0");
    expect(out).toContain("font-size: 18px");
    expect(out).not.toContain("position");
    expect(out).not.toContain("width");
  });
  it("keeps the editor's size classes and drops every other class", () => {
    expect(sanitizeNoteHtml('<span class="ql-size-18px ql-font-roboto evil">x</span>')).toBe('<span class="ql-size-18px">x</span>');
    expect(sanitizeNoteHtml('<p class="ql-align-center">x</p>')).toBe("<p>x</p>");
  });
  it("opens links in a new tab without handing over the page, for web, mail and phone links", () => {
    for (const href of ["https://example.com/a", "http://example.com", "mailto:a@example.com", "tel:+94123"]) {
      const out = sanitizeNoteHtml(`<a href="${href}">go</a>`);
      expect(out).toContain(`href="${href}"`);
      expect(out).toContain('target="_blank"');
      expect(out).toContain('rel="noopener noreferrer"');
    }
  });
});

describe("sanitizeNoteHtml: what is not", () => {
  it("removes scripts, frames, event handlers and images, and the content of a script", () => {
    expect(sanitizeNoteHtml("<p>Hi</p><script>alert(1)</script>")).toBe("<p>Hi</p>");
    expect(sanitizeNoteHtml('<iframe src="https://x.com"></iframe><p>ok</p>')).toBe("<p>ok</p>");
    expect(sanitizeNoteHtml('<p onclick="alert(1)" onmouseover="x()">ok</p>')).toBe("<p>ok</p>");
    expect(sanitizeNoteHtml('<img src=x onerror="alert(1)"><p>ok</p>')).toBe("<p>ok</p>");
    expect(sanitizeNoteHtml("<style>p{display:none}</style><p>ok</p>")).toBe("<p>ok</p>");
  });
  it("keeps a text size within the range a title may use, and drops one that would break the layout", () => {
    for (const size of ["8px", "18px", "200px"]) expect(sanitizeNoteHtml(`<span style="font-size: ${size}">x</span>`)).toContain(`font-size: ${size}`);
    // pt and rem are written out as pixels, so what is kept doesn't depend on anything else on the page.
    expect(sanitizeNoteHtml('<span style="font-size: 12pt">x</span>')).toContain("font-size: 16px");
    expect(sanitizeNoteHtml('<span style="font-size: 1rem">x</span>')).toContain("font-size: 16px");
    expect(sanitizeNoteHtml('<span style="font-size: 12.5rem">x</span>')).toContain("font-size: 200px");
    for (const size of ["2000px", "7px", "0px", "13rem", "9999pt", "200.1px", "1.5em", "2em", "100%", "50vw", "large", "-18px", "calc(1px + 1px)", "18"]) expect(sanitizeNoteHtml(`<span style="font-size: ${size}; color: red">x</span>`)).not.toContain("font-size");
    expect(sanitizeNoteHtml('<span style="font-size: 2000px; color: red">x</span>')).toContain("color: red");
  });
  it("can't be made larger than the limit by sizes inside sizes", () => {
    const out = sanitizeNoteHtml('<span style="font-size: 200px"><span style="font-size: 2em">x</span></span>');
    expect(out).toContain("font-size: 200px");
    expect(out).not.toMatch(/\bem\b|[0-9]em/);
    expect(sanitizeNoteHtml('<span style="font-size: 200px"><span style="font-size: 200%">x</span></span>')).not.toContain("%");
  });
  it("drops data-* and aria-* attributes, even on an allowed tag, and a stray list marker", () => {
    const out = sanitizeNoteHtml('<p data-x="1" aria-label="hi">a</p><li data-list="bullet" data-id="2">loose item</li><span data-y="z">b</span>');
    expect(out).not.toMatch(/data-|aria-/);
    expect(out).toContain("a");
    expect(out).toContain("b");
  });
  it("drops a link that isn't a safe one, keeping its words", () => {
    for (const href of ["javascript:alert(1)", "data:text/html,<script>alert(1)</script>", "vbscript:x", " JaVaScRiPt:alert(1)", "ftp://example.com/x"]) {
      const out = sanitizeNoteHtml(`<a href="${href}">words</a>`);
      expect(out).not.toMatch(/href=/i);
      expect(out).toContain("words");
    }
  });
  it("drops styles that load or run something", () => {
    expect(sanitizeNoteHtml('<span style="color: red; background-color: url(https://x.com/t.png)">x</span>')).not.toContain("url(");
    expect(sanitizeNoteHtml('<span style="color: expression(alert(1))">x</span>')).not.toContain("expression");
    expect(sanitizeNoteHtml('<span style="color: red; font-size: 12px; background-color: red; x: y">x</span>')).toContain("color: red");
  });
  it("unwraps what isn't allowed and keeps the words", () => {
    expect(sanitizeNoteHtml("<h1>Title</h1><p>Body</p>")).toBe("Title<p>Body</p>");
    expect(sanitizeNoteHtml("<div><p>a</p></div>")).toBe("<p>a</p>");
    expect(sanitizeNoteHtml("<table><tr><td>cell</td></tr></table>")).toContain("cell");
  });
  it("is empty for nothing", () => {
    expect(sanitizeNoteHtml("")).toBe("");
    expect(sanitizeNoteHtml(null)).toBe("");
    expect(sanitizeNoteHtml("   ")).toBe("");
  });
});

describe("lists", () => {
  it("writes the editor's bullets as <ul> and its numbers as <ol>", () => {
    const quill = '<ol><li data-list="bullet"><span class="ql-ui" contenteditable="false"></span>One</li><li data-list="bullet">Two</li></ol><ol><li data-list="ordered">First</li><li data-list="ordered">Second</li></ol>';
    expect(normaliseLists(quill)).toBe("<ul><li>One</li><li>Two</li></ul><ol><li>First</li><li>Second</li></ol>");
  });
  it("splits a list that mixes both kinds, in order", () => {
    expect(normaliseLists('<ol><li data-list="ordered">1</li><li data-list="bullet">b</li><li data-list="ordered">2</li></ol>')).toBe("<ol><li>1</li></ol><ul><li>b</li></ul><ol><li>2</li></ol>");
  });
  it("leaves an ordinary list, and text with no list, alone", () => {
    expect(normaliseLists("<ul><li>a</li></ul>")).toBe("<ul><li>a</li></ul>");
    expect(normaliseLists("<p>x</p>")).toBe("<p>x</p>");
  });
  it("shows the editor's bullets as bullets", () => {
    expect(sanitizeNoteHtml('<ol><li data-list="bullet">One</li></ol>')).toBe("<ul><li>One</li></ul>");
  });
});

describe("plain text and rich text", () => {
  it("makes a note's plain words from its rich text", () => {
    expect(noteHtmlToPlain("<p>First <strong>line</strong></p><p>Second</p>")).toBe("First line\nSecond");
    expect(noteHtmlToPlain("<p>a<br>b</p><ul><li>x</li><li>y</li></ul>")).toBe("a\nb\nx\ny");
    expect(noteHtmlToPlain("<script>alert(1)</script><p>safe</p>")).toBe("safe");
    // The editor writes a space between words as a non-breaking one at times; the plain words use ordinary spaces.
    expect(noteHtmlToPlain("<p>Typed&nbsp;words</p>")).toBe("Typed words");
  });
  it("knows an empty note, as the editor writes it", () => {
    expect(isBlankNote("<p><br></p>")).toBe(true);
    expect(isBlankNote("")).toBe(true);
    expect(isBlankNote(null)).toBe(true);
    expect(isBlankNote("<p> </p>")).toBe(true);
    expect(isBlankNote("<p>x</p>")).toBe(false);
  });
  it("opens a plain note as paragraphs, with its text made safe", () => {
    expect(plainToNoteHtml("One\n\nTwo\nlines")).toBe("<p>One</p><p>Two<br>lines</p>");
    expect(plainToNoteHtml('<b>x</b> & "y"')).toBe("<p>&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;</p>");
    expect(plainToNoteHtml("  ")).toBe("");
    expect(plainToNoteHtml(null)).toBe("");
  });
  it("stores a note cleaned, or nothing when it is empty", () => {
    expect(canonicalNote('<p>Hi</p><script>x</script>')).toBe("<p>Hi</p>");
    expect(canonicalNote("<p><br></p>")).toBe("");
  });
});

describe("reading a note before it is cleaned", () => {
  it("does not build anything in the live page, so nothing in a note can load or run", () => {
    const create = vi.spyOn(document, "createElement");
    const out = normaliseLists('<ol><li data-list="bullet">one</li></ol><img src="x" onerror="alert(1)">');
    expect(create).not.toHaveBeenCalled();
    expect(out).toContain("<ul>");
    create.mockRestore();
  });

  it("still ends with the markup that could run removed", () => {
    const clean = sanitizeNoteHtml('<ol><li data-list="bullet">one</li></ol><img src="x" onerror="alert(1)">');
    expect(clean).toBe("<ul><li>one</li></ul>");
  });
});
