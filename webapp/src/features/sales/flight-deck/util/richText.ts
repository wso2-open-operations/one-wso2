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
import { FONT_SIZE_MAX, FONT_SIZE_MIN } from "./pageStyle";

// The allow-list a note is shown through; everything else is dropped and the text kept.

// Its own DOMPurify instance, so these hooks never touch another feature's sanitizing.
const purify = typeof window === "undefined" ? null : DOMPurify(window);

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

purify?.addHook("uponSanitizeAttribute", (_node, data) => {
  if (data.attrName === "style") {
    const kept: string[] = [];
    for (const part of data.attrValue.split(";")) {
      const i = part.indexOf(":");
      if (i < 0) continue;
      const prop = part.slice(0, i).trim().toLowerCase();
      const value = part.slice(i + 1).trim();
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
    const kept = data.attrValue.split(/\s+/).filter((c) => /^ql-size-[a-z0-9]+$/.test(c));
    if (kept.length === 0) data.keepAttr = false;
    else data.attrValue = kept.join(" ");
  }
});
purify?.addHook("afterSanitizeAttributes", (node) => {
  // Links open in a new tab, without handing over the page.
  if (node.nodeName === "A") {
    node.setAttribute("target", "_blank");
    node.setAttribute("rel", "noopener noreferrer");
  }
});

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
