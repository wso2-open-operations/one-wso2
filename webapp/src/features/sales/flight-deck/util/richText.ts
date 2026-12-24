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

import DOMPurify from "dompurify";
import type { CustomStylingInfo } from "../api/flightDeckTypes";
import { FONT_SIZE_MAX, FONT_SIZE_MIN } from "./pageStyle";

// The allow-list a note is shown through; everything else is dropped and the text kept.

type Purifier = ReturnType<typeof DOMPurify>;

/** The editor's size classes only: what a note can carry. */
const NOTE_CLASS = /^ql-size-[a-z0-9]+$/;
/** What a section's title and description can carry besides: fonts, alignment and indent, which the editor writes as classes. */
const RICH_CLASS = /^ql-(?:size-[a-z0-9]+|font-[a-z-]+|align-(?:center|right|justify)|indent-[1-8])$/;

/**
 * A text size as plain pixels, from px, pt or rem, when it is in the range a page's title and description may use; else null.
 * Never em or %: those follow the parent's size, so one inside another could grow past the limit. rem follows only the page's
 * own base size, and is written out as pixels here so it can't change with it.
 */
function fontSizePx(value: string): string | null {
  const m = /^(\d+(?:\.\d+)?)(px|pt|rem)$/i.exec(value);
  if (!m) return null;
  const px = Number(m[1]) * ({ px: 1, pt: 4 / 3, rem: 16 } as Record<string, number>)[m[2].toLowerCase()];
  return px >= FONT_SIZE_MIN && px <= FONT_SIZE_MAX ? `${Math.round(px * 100) / 100}px` : null;
}

const ALLOWED_STYLE_PROPS = new Set(["color", "background-color", "font-weight", "font-style", "text-decoration", "font-size"]);

// Each has its own DOMPurify instance, so these hooks never touch another feature's sanitizing.
function makePurifier(classPattern: RegExp, alignAsClass = false): Purifier | null {
  if (typeof window === "undefined") return null;
  const purify = DOMPurify(window);
  purify.addHook("uponSanitizeAttribute", (node, data) => {
    if (data.attrName === "style") {
      const kept: string[] = [];
      for (const part of data.attrValue.split(";")) {
        const i = part.indexOf(":");
        if (i < 0) continue;
        const prop = part.slice(0, i).trim().toLowerCase();
        const value = part.slice(i + 1).trim();
        // Another editor in the app can make the full editor write its alignment as a style; it is kept as the class the page draws.
        if (alignAsClass && prop === "text-align") {
          const align = value.toLowerCase();
          if (align === "center" || align === "right" || align === "justify" || align === "left") {
            // The style is the later word, so a class already saying otherwise is replaced, not left to win by stylesheet order. Left is the plain look: no class.
            (node as Element).classList.remove("ql-align-center", "ql-align-right", "ql-align-justify");
            if (align !== "left") (node as Element).classList.add(`ql-align-${align}`);
          }
          continue;
        }
        if (!ALLOWED_STYLE_PROPS.has(prop) || value === "") continue;
        const size = prop === "font-size" ? fontSizePx(value) : null;
        if (prop === "font-size" && size === null) continue;
        if (/(javascript:|expression\(|url\(|@import|[<>\\])/i.test(value)) continue;
        kept.push(`${prop}: ${size ?? value}`);
      }
      if (kept.length === 0) data.keepAttr = false;
      else data.attrValue = kept.join("; ");
      return;
    }
    if (data.attrName === "class") {
      const kept = data.attrValue.split(/\s+/).filter((c) => classPattern.test(c));
      if (kept.length === 0) data.keepAttr = false;
      else data.attrValue = kept.join(" ");
    }
  });
  purify.addHook("afterSanitizeAttributes", (node) => {
    // A class list emptied on the way (an alignment replaced by plain left) leaves no empty attribute behind.
    if (node.getAttribute?.("class") === "") node.removeAttribute("class");
    // Links open in a new tab, without handing over the page.
    if (node.nodeName === "A") {
      node.setAttribute("target", "_blank");
      node.setAttribute("rel", "noopener noreferrer");
    }
  });
  return purify;
}

const purify = makePurifier(NOTE_CLASS);
const richPurify = makePurifier(RICH_CLASS, true);

const CONFIG = {
  ALLOWED_TAGS: ["p", "br", "strong", "b", "em", "i", "u", "sub", "sup", "ul", "ol", "li", "blockquote", "code", "pre", "span", "a"],
  ALLOWED_ATTR: ["href", "target", "rel", "style", "class"],
  ALLOWED_URI_REGEXP: /^(?:https?|mailto|tel):/i,
  // The allow-list is the whole list: no data-* or aria-* attributes ride along on an allowed tag.
  ALLOW_DATA_ATTR: false,
  ALLOW_ARIA_ATTR: false,
};

/** The editor (Quill 2) writes bullets as <ol> with data-list on each item; this writes <ul> and <ol> the usual way. */
export function normaliseLists(html: string): string {
  if (typeof document === "undefined" || !/data-list/i.test(html)) return html;
  // An inert document: markup parsed here never loads an image or runs a handler, unlike a box in the live page.
  const inert = document.implementation.createHTMLDocument("");
  const box = inert.createElement("div");
  box.innerHTML = html;
  box.querySelectorAll("ol").forEach((list) => {
    const items = Array.from(list.children).filter((c) => c.tagName === "LI");
    if (items.length === 0 || !items.some((li) => li.hasAttribute("data-list"))) return;
    const runs: { ordered: boolean; items: Element[] }[] = [];
    for (const li of items) {
      const ordered = li.getAttribute("data-list") === "ordered";
      const last = runs[runs.length - 1];
      if (last && last.ordered === ordered) last.items.push(li);
      else runs.push({ ordered, items: [li] });
    }
    for (const run of runs) {
      const replacement = inert.createElement(run.ordered ? "ol" : "ul");
      for (const li of run.items) {
        li.removeAttribute("data-list");
        // The editor's own marker for a bullet, which isn't text.
        li.querySelectorAll(".ql-ui").forEach((m) => m.remove());
        replacement.appendChild(li);
      }
      list.before(replacement);
    }
    list.remove();
  });
  return box.innerHTML;
}

export function sanitizeNoteHtml(html: string | null | undefined): string {
  const text = (html ?? "").trim();
  if (!text || !purify) return "";
  return String(purify.sanitize(normaliseLists(text), CONFIG));
}

/** A note's words, without markup (blocks and line breaks become line breaks). */
export function noteHtmlToPlain(html: string | null | undefined): string {
  const clean = sanitizeNoteHtml(html);
  if (!clean || typeof document === "undefined") return "";
  const box = document.implementation.createHTMLDocument("").createElement("div");
  box.innerHTML = clean.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|li|blockquote|pre)>/gi, "\n");
  return (box.textContent ?? "").replace(/\u00a0/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

/** Whether a note has nothing in it: no text (the editor's empty note is <p><br></p>). */
export const isBlankNote = (html: string | null | undefined): boolean => noteHtmlToPlain(html) === "";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function plainToNoteHtml(text: string | null | undefined): string {
  const s = (text ?? "").trim();
  if (!s) return "";
  return s
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** A note's rich text as it is stored: cleaned, with lists written the usual way, or "" when there is nothing in it. */
export function canonicalNote(html: string | null | undefined): string {
  return isBlankNote(html) ? "" : sanitizeNoteHtml(html);
}

const RICH_CONFIG = { ...CONFIG, ALLOWED_TAGS: [...CONFIG.ALLOWED_TAGS, "h1", "h2", "h3", "s"] };

/** A section's title or description as it may be shown: a note's allow-list plus headings, strikethrough, fonts, alignment and indent. */
export function sanitizeRichHtml(html: string | null | undefined): string {
  const text = (html ?? "").trim();
  if (!text || !richPurify) return "";
  return String(richPurify.sanitize(normaliseLists(text), RICH_CONFIG));
}

/** The words of rich text, without markup. Blocks and line breaks become line breaks, or single spaces when `lines` is "join". */
export function richHtmlToPlain(html: string | null | undefined, lines: "keep" | "join" = "keep"): string {
  const clean = sanitizeRichHtml(html);
  if (!clean || typeof document === "undefined") return "";
  const box = document.implementation.createHTMLDocument("").createElement("div");
  box.innerHTML = clean.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|li|blockquote|pre|h[1-3])>/gi, "\n");
  const text = (box.textContent ?? "").replace(/\u00a0/g, " ");
  return (lines === "join" ? text.replace(/\s*\n+\s*/g, " ") : text.replace(/\n{3,}/g, "\n\n")).trim();
}

/** Whether rich text has nothing in it: no words (an empty editor holds <p><br></p>). */
export const isBlankRich = (html: string | null | undefined): boolean => richHtmlToPlain(html) === "";

/** Rich text as it is stored: cleaned, with lists written the usual way, or "" when there is nothing in it. */
export function canonicalRich(html: string | null | undefined): string {
  return isBlankRich(html) ? "" : sanitizeRichHtml(html);
}

/** The rich text a section's title or description was written with, cleaned; null when it was typed as plain words. */
export function richHtmlOf(info: CustomStylingInfo | null | undefined): string | null {
  if (!info || typeof info !== "object" || info.richText !== true || typeof info.htmlContent !== "string") return null;
  return canonicalRich(info.htmlContent) || null;
}

/** Whether rich text has any formatting: it is more than the same words typed plainly. Only then is it kept as rich text. */
export function hasRichFormatting(html: string | null | undefined): boolean {
  const clean = sanitizeRichHtml(html);
  // A quotation mark is the same whether written as &quot; or as itself; a space the editor writes as a non-breaking one is still a space, and spaces at the ends of a paragraph are not formatting.
  const spaced = (text: string) => text.replace(/&quot;/g, '"').replace(/&nbsp;|\u00a0/g, " ").replace(/\s+<\/p>/g, "</p>").replace(/<p>\s+/g, "<p>");
  return clean !== "" && !isBlankRich(clean) && spaced(clean) !== spaced(plainToNoteHtml(richHtmlToPlain(clean)));
}
