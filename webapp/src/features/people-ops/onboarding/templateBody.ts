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

export type PlaceholderName = "FIRST_NAME" | "LAST_NAME" | "YEAR" | "DOCUMENTS_LINK" | "REQUIRED_DOCUMENTS";

export const PLACEHOLDERS: readonly { name: PlaceholderName; label: string; inSubject: boolean }[] = [
  { name: "FIRST_NAME", label: "First name", inSubject: true },
  { name: "LAST_NAME", label: "Last name", inSubject: true },
  { name: "YEAR", label: "Year", inSubject: true },
  { name: "DOCUMENTS_LINK", label: "Documents button", inSubject: false },
  // A bulleted list in the body, so not in the one-line subject.
  { name: "REQUIRED_DOCUMENTS", label: "Required documents", inSubject: false },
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

/** The names of placeholders in the text that aren't one of the known ones. */
export function unknownPlaceholders(text: string): string[] {
  const names = Array.from(text.matchAll(PLACEHOLDER_COMMENT), (m) => m[1]);
  return names.filter((n) => !isKnown(n));
}

const hasPlaceholder = (html: string, name: PlaceholderName) =>
  Array.from(html.matchAll(PLACEHOLDER_COMMENT)).some((m) => m[1] === name);

export function hasDocumentsButton(html: string): boolean {
  return hasPlaceholder(html, "DOCUMENTS_LINK");
}

/** Whether the body shows the required documents list. */
export function hasRequiredDocumentsList(html: string): boolean {
  return hasPlaceholder(html, "REQUIRED_DOCUMENTS");
}

// The People App's limits on a template's required documents.
export const MAX_REQUIRED_DOCUMENTS = 20;
const REQUIRED_DOCUMENT_NAME_MAX_LENGTH = 100;
export const TOO_MANY_REQUIRED_DOCUMENTS = `List up to ${MAX_REQUIRED_DOCUMENTS} required documents.`;

// Counts characters as the People App does, by code point.
const lengthOf = (text: string) => Array.from(text).length;
// The People App compares names ignoring the case of ASCII letters only.
const lowerAscii = (text: string) => text.replace(/[A-Z]/g, (c) => c.toLowerCase());
// Whether a name has a slash or a control character (C0, DEL or C1), which can't be in a file name.
const notAFileName = (name: string) =>
  name.includes("/") ||
  name.includes("\\") ||
  Array.from(name).some((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code < 32 || (code >= 127 && code < 160);
  });

/**
 * What is wrong with each required document's name, as the People App checks
 * it on save: one entry per name, null for a name that's fine. A name that
 * repeats an earlier one (ignoring case) is the one flagged.
 */
export function requiredDocumentProblems(names: string[]): (string | null)[] {
  const seen = new Set<string>();
  return names.map((entry) => {
    const name = entry.trim();
    if (name === "") return "A required document needs a name.";
    if (lengthOf(name) > REQUIRED_DOCUMENT_NAME_MAX_LENGTH) {
      return `Keep each required document's name to ${REQUIRED_DOCUMENT_NAME_MAX_LENGTH} characters.`;
    }
    if (name === "." || name === ".." || notAFileName(name)) {
      return `"${name}" can't be a document name. Leave out slashes and control characters.`;
    }
    const key = lowerAscii(name);
    if (seen.has(key)) return `"${name}" is listed twice.`;
    seen.add(key);
    return null;
  });
}

const NO_DOCUMENTS_BUTTON =
  "This email has no Documents button, so new joiners won't get a link to upload their documents.";
const NO_REQUIRED_DOCUMENTS_LIST =
  "The email doesn't show the required documents. Insert the Required documents chip so candidates see the list.";
const NO_REQUIRED_DOCUMENTS = "No required documents are listed, so this email can't be sent until you add some.";

/** What a save would leave out, in order; none of it stops the save. */
export function templateSaveWarnings(body: string, requiredDocuments: string[]): string[] {
  const warnings: string[] = [];
  if (!hasDocumentsButton(body)) warnings.push(NO_DOCUMENTS_BUTTON);
  if (!hasRequiredDocumentsList(body)) warnings.push(NO_REQUIRED_DOCUMENTS_LIST);
  if (requiredDocuments.length === 0) warnings.push(NO_REQUIRED_DOCUMENTS);
  return warnings;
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
 * Swaps every chip back for its comment, and un-escapes the known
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
