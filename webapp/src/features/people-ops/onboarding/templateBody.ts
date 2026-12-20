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

// The onboarding email template's body. Placeholders are HTML comments such as
// <!-- [FIRST_NAME] -->, which a visual editor can't show, so while editing
// they stand as labelled chips and are turned back into comments to save.

import { serializeDocument } from "./onboardingEmail";

export type PlaceholderName = "FIRST_NAME" | "LAST_NAME" | "YEAR" | "DOCUMENTS_LINK";

export const PLACEHOLDERS: readonly { name: PlaceholderName; label: string; inSubject: boolean }[] = [
  { name: "FIRST_NAME", label: "First name", inSubject: true },
  { name: "LAST_NAME", label: "Last name", inSubject: true },
  { name: "YEAR", label: "Year", inSubject: true },
  { name: "DOCUMENTS_LINK", label: "Documents button", inSubject: false },
];

const PLACEHOLDER_COMMENT = /<!--\s*\[([A-Z_]+)\]\s*-->/g;
// A placeholder the browser escaped while writing it into an attribute.
const ESCAPED_PLACEHOLDER = /&lt;!--\s*\[([A-Z_]+)\]\s*--&gt;/g;
const CHIP = /<span\b[^>]*\sdata-placeholder="([A-Z_]+)"[^>]*>[\s\S]*?<\/span>/g;
const COMMENT_DATA = /^\s*\[([A-Z_]+)\]\s*$/;

const labelOf = (name: string) => PLACEHOLDERS.find((p) => p.name === name)?.label ?? name;
const isKnown = (name: string): name is PlaceholderName => PLACEHOLDERS.some((p) => p.name === name);

export function placeholder(name: PlaceholderName): string {
  return `<!-- [${name}] -->`;
}

/** The names of placeholders in the text that aren't one of the known four. */
export function unknownPlaceholders(text: string): string[] {
  const names = Array.from(text.matchAll(PLACEHOLDER_COMMENT), (m) => m[1]);
  return names.filter((n) => !isKnown(n));
}

export function hasDocumentsButton(html: string): boolean {
  return Array.from(html.matchAll(PLACEHOLDER_COMMENT)).some((m) => m[1] === "DOCUMENTS_LINK");
}

export const DOCUMENTS_BUTTON_HTML =
  '<a href="<!-- [DOCUMENTS_LINK] -->" style="display:inline-block;padding:12px 24px;background-color:#ff7300;color:#ffffff;' +
  'font-family:Arial,Helvetica,sans-serif;font-size:16px;text-decoration:none;border-radius:4px;">Upload your documents</a>';

const CHIP_STYLE =
  "display:inline-block;padding:0 8px;margin:0 2px;border-radius:10px;background:#e3edfb;color:#1a4a8a;" +
  "font-size:0.9em;font-family:Arial,Helvetica,sans-serif;user-select:all;";

export function chipHtml(name: PlaceholderName): string {
  return `<span data-placeholder="${name}" contenteditable="false" style="${CHIP_STYLE}">${labelOf(name)}</span>`;
}

/** Swaps every placeholder comment for its chip. Placeholders in attributes stay. */
export function toEditable(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT);
  const comments: Comment[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) comments.push(node as Comment);
  for (const comment of comments) {
    const name = COMMENT_DATA.exec(comment.data)?.[1];
    if (!name || !isKnown(name)) continue;
    const template = doc.createElement("template");
    template.innerHTML = chipHtml(name);
    comment.replaceWith(template.content);
  }
  return serializeDocument(doc);
}

/**
 * Swaps every chip back for its comment, and un-escapes the four known
 * placeholders the browser escaped in an attribute. Only known names are
 * restored. The same applies to body text: a known placeholder HR types as
 * literal text in Visual becomes a real placeholder, on purpose.
 */
export function fromEditable(html: string): string {
  return html
    .replace(CHIP, (_all, name: string) => `<!-- [${name}] -->`)
    .replace(ESCAPED_PLACEHOLDER, (all, name: string) => (isKnown(name) ? `<!-- [${name}] -->` : all));
}

/** The People App's rule for an email address. */
export function isEmailAddress(text: string): boolean {
  return /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(text);
}

/** The cc addresses that aren't email addresses. */
export const invalidAddresses = (cc: string[]) => cc.filter((address) => !isEmailAddress(address));
