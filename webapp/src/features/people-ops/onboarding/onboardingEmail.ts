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

// Small helpers for the onboarding email dialog (OnboardingEmailDialog).

import type { OnboardingEmailDraft } from "../api/peopleOpsTypes";

const KB = 1024;
const MB = KB * 1024;

// A file's size as People Ops read it: bytes, then KB and MB to one decimal
// place, without a trailing ".0".
export function fileSize(bytes: number): string {
  if (bytes < KB) return `${bytes} B`;
  const [value, unit] = bytes < MB ? [bytes / KB, "KB"] : [bytes / MB, "MB"];
  return `${Number(value.toFixed(1))} ${unit}`;
}

// An edited email's HTML, read back from the frame HR typed in: the whole
// document, so the doctype, the head's styles and the template's comments go
// out as they came in — but not what browser extensions put into the page.
export function serializeDocument(doc: Document): string {
  const parts: string[] = [];
  for (const node of Array.from(withoutExtensions(doc).childNodes)) {
    if (node.nodeType === Node.DOCUMENT_TYPE_NODE) {
      parts.push(doctypeOf(node as DocumentType));
    } else if (node.nodeType === Node.COMMENT_NODE) {
      parts.push(`<!--${(node as Comment).data}-->`);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      parts.push((node as Element).outerHTML);
    }
  }
  return parts.join("\n");
}

// Writing checkers write into editable pages. Grammarly and LanguageTool add
// their own elements — custom elements, with a hyphen in the tag name, which
// email HTML never uses — and data-gr…, data-gramm… and data-lt-… markers.
const EXTENSION_ATTRIBUTE = /^data-(gr-|new-gr-|gramm|enable-grammarly|lt-)/i;

// A copy of the page without them; the page itself is left alone, so the
// extensions keep working while HR types.
function withoutExtensions(doc: Document): Document {
  const copy = doc.cloneNode(true) as Document;
  for (const element of Array.from(copy.querySelectorAll("*"))) {
    if (element.localName.includes("-")) {
      element.remove();
      continue;
    }
    for (const { name } of Array.from(element.attributes)) {
      if (EXTENSION_ATTRIBUTE.test(name)) element.removeAttribute(name);
    }
  }
  return copy;
}

function doctypeOf({ name, publicId, systemId }: DocumentType): string {
  const ids = publicId ? ` PUBLIC "${publicId}"${systemId ? ` "${systemId}"` : ""}` : systemId ? ` SYSTEM "${systemId}"` : "";
  return `<!DOCTYPE ${name}${ids}>`;
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((item, i) => item === b[i]);

// Whether HR has changed anything since the email was last loaded or saved.
export function emailChanged(current: OnboardingEmailDraft, saved: OnboardingEmailDraft): boolean {
  return (
    current.subject !== saved.subject ||
    current.body !== saved.body ||
    !sameList(current.cc, saved.cc) ||
    !sameList(current.requiredDocuments, saved.requiredDocuments)
  );
}

// Text compared the way People Ops read it: case and spacing don't matter.
const loose = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();

// The listed documents the email's text doesn't mention, in the list's order.
// A name not typed yet is left out.
export function missingDocuments(html: string, names: string[]): string[] {
  const text = loose(new DOMParser().parseFromString(html, "text/html").body.textContent ?? "");
  return names.filter((name) => loose(name) !== "" && !text.includes(loose(name)));
}

// The People App marks the bulleted list it writes for the Required documents
// placeholder, so the bullets can follow the joiner's list.
const REQUIRED_DOCUMENTS_LIST = "ul[data-required-documents]";

// Writes one bullet per document into each marked list in the email, as text,
// leaving out names not typed yet. The list keeps its own style. Returns false,
// changing nothing, when the email has no marked list.
export function fillRequiredDocuments(doc: Document, names: string[]): boolean {
  const lists = Array.from(doc.querySelectorAll(REQUIRED_DOCUMENTS_LIST));
  for (const list of lists) {
    list.replaceChildren(
      ...names
        .map((name) => name.trim())
        .filter((name) => name !== "")
        .map((name) => {
          const item = doc.createElement("li");
          item.textContent = name;
          return item;
        }),
    );
  }
  return lists.length > 0;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// A People App time, "YYYY-MM-DD HH:mm:ss" in UTC, as a moment; null when it
// isn't one.
function utcMoment(time: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(time);
  if (!match || !MONTHS[Number(match[2]) - 1]) return null;
  const [, year, month, day, hour, minute, second = "0"] = match;
  return new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)),
  );
}

const twoDigits = (n: number) => String(n).padStart(2, "0");

// When something happened, as People Ops read it on their own clock:
// "19 Dec 2026, 21:50". The People App sends its times in UTC.
export function sentOnLabel(sentOn: string | null): string {
  if (!sentOn) return "";
  const at = utcMoment(sentOn);
  if (!at) return sentOn;
  return `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}, ${twoDigits(at.getHours())}:${twoDigits(at.getMinutes())}`;
}

// The day of a People App time, in the viewer's own time zone: "20 Dec 2026".
// A day with no time has no time zone, so it shows as it came.
export function dayLabel(time: string): string {
  const at = utcMoment(time);
  if (at) return `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}`;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(time);
  const monthName = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && monthName ? `${Number(match[3])} ${monthName} ${match[1]}` : time;
}

// Addresses typed into the cc box, one or several at a time.
export function splitAddresses(text: string): string[] {
  return text.split(/[\s,;]+/).filter((address) => address !== "");
}
