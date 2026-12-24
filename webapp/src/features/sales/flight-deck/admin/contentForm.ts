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

import type { AdminContentRow, CustomTheme } from "../api/flightDeckTypes";
import { canonicalNote, isBlankNote, noteHtmlToPlain, plainToNoteHtml } from "../util/richText";
import { isValidPictureValue } from "../util/contentPicture";

export const CONTENT_TYPES: readonly { value: string; label: string }[] = [
  { value: "slides", label: "Google Slides" },
  { value: "youtube", label: "YouTube video" },
  { value: "gsheet", label: "Google Sheet" },
  { value: "lms", label: "LMS course" },
  { value: "salesforce", label: "Salesforce" },
  { value: "external", label: "Link" },
];

export const LINK_KINDS: readonly { value: string; label: string }[] = [
  { value: "generic", label: "Web page" },
  { value: "pdf", label: "PDF" },
  { value: "video", label: "Video" },
  { value: "gdoc", label: "Google Doc" },
];

export function typeName(type: string | null, subtype: string | null): string {
  if (type === "route_content") return "Page tile";
  if (type === "external") return LINK_KINDS.find((k) => k.value === subtype)?.label ?? "Link";
  return CONTENT_TYPES.find((t) => t.value === type)?.label ?? "Content";
}

/** Material Smart Search can't read itself: it is found through a stand-in Google Doc, so the form asks for one. */
export function needsTranscript(type: string, subtype: string): boolean {
  return (type === "external" && subtype === "video") || type === "lms" || type === "salesforce";
}

/** A web page Smart Search reads directly. A stand-in Google Doc is only for a site it can't open, such as a private or internal one. */
export function allowsOptionalTranscript(type: string, subtype: string): boolean {
  return type === "external" && subtype === "generic";
}

/** Whether the form has a stand-in document field at all: asked for by some material, and offered, optionally, for a web page. */
export const hasTranscriptField = (type: string, subtype: string): boolean => needsTranscript(type, subtype) || allowsOptionalTranscript(type, subtype);

/** A Google Docs or Drive link: the only kind a stand-in document can be read from. */
export function isGoogleDriveLink(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" && (url.hostname === "docs.google.com" || url.hostname === "drive.google.com");
  } catch {
    return false;
  }
}

const URL_RULE = /^(https?|ftp|smtp):\/\/(?:www\.)?[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/\S*)?$/;
export const isValidLink = (value: string): boolean => URL_RULE.test(value.trim());

export const TITLE_MAX_LENGTH = 300;
export const TILE = "tile";

export interface ContentForm {
  /** For a new content: the page's path, then the section's id as text, or TILE. */
  pagePath: string;
  where: string;
  contentLink: string;
  transcriptLink: string;
  contentType: string;
  contentSubtype: string;
  description: string;
  thumbnail: string;
  /** The note as rich text (HTML); empty when there is none. A note from before rich text opens as paragraphs. */
  noteHtml: string;
  tags: string[];
  /** A second copy of a content that is also somewhere else, so What's new and Trending count it once. */
  reused: boolean;
  verify: boolean;
}

export const BLANK_FORM: ContentForm = {
  pagePath: "",
  where: "",
  contentLink: "",
  transcriptLink: "",
  contentType: "slides",
  contentSubtype: "generic",
  description: "",
  thumbnail: "",
  noteHtml: "",
  tags: [],
  reused: false,
  verify: false,
};

export const splitTags = (tags: string | null | undefined): string[] => (tags ?? "").split(",").map((t) => t.trim()).filter(Boolean);

export function themeOfRow(row: Pick<AdminContentRow, "stylingInfo">): CustomTheme {
  if (!row.stylingInfo) return {};
  try {
    const parsed: unknown = JSON.parse(row.stylingInfo);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as CustomTheme) : {};
  } catch {
    return {};
  }
}

export function noteHtmlOf(row: Pick<AdminContentRow, "stylingInfo" | "note">): string {
  const html = canonicalNote(themeOfRow(row).note?.htmlContent);
  return html !== "" ? html : plainToNoteHtml(row.note);
}

function themeWithNote(theme: CustomTheme, noteHtml: string): CustomTheme {
  const { note: _old, ...rest } = theme;
  void _old;
  const clean = canonicalNote(noteHtml);
  return clean === "" ? rest : { ...rest, note: { ...(theme.note ?? {}), richText: true, htmlContent: clean } };
}

/** A form filled with an existing content. The transcript link arrives separately, so it starts empty. */
export function formFromRow(row: AdminContentRow, transcriptLink = ""): ContentForm {
  return {
    ...BLANK_FORM,
    contentLink: row.contentLink ?? "",
    transcriptLink,
    contentType: row.contentType === "route_content" ? "external" : (row.contentType ?? "slides"),
    contentSubtype: row.contentSubtype ?? "generic",
    description: row.description ?? "",
    thumbnail: row.thumbnail ?? "",
    noteHtml: noteHtmlOf(row),
    tags: splitTags(row.tags),
    reused: row.isReused === true,
  };
}

export type FormErrors = Partial<Record<"where" | "contentLink" | "transcriptLink" | "description" | "thumbnail", string>>;

/** `mode` "add" also needs a place; a page tile has no type, and the stand-in document is only asked for when it applies. */
export function validateForm(form: ContentForm, mode: "add" | "edit", isTile = false, placed = false, original?: { contentLink: string; transcriptLink: string; thumbnail?: string }): FormErrors {
  const errors: FormErrors = {};
  // `placed`: the place is already decided (Essentials), so there is no page and section to choose.
  if (mode === "add" && !placed && (!form.pagePath || !form.where)) errors.where = "Choose the page and the section.";
  if (form.description.trim() === "") errors.description = "Give it a title.";
  else if (form.description.trim().length > TITLE_MAX_LENGTH) errors.description = `Keep the title under ${TITLE_MAX_LENGTH} characters.`;
  if (form.contentLink.trim() === "") errors.contentLink = "Add the link.";
  else if (form.contentLink.trim() !== original?.contentLink.trim() && !isValidLink(form.contentLink)) errors.contentLink = "That doesn't look like a web address, such as https://example.com/page.";
  if (!isTile && hasTranscriptField(form.contentType, form.contentSubtype) && form.transcriptLink.trim() !== "" && form.transcriptLink.trim() !== original?.transcriptLink.trim()) {
    if (!isValidLink(form.transcriptLink)) errors.transcriptLink = "That doesn't look like a web address.";
    else if (allowsOptionalTranscript(form.contentType, form.contentSubtype) && !isGoogleDriveLink(form.transcriptLink)) errors.transcriptLink = "Use a Google Docs or Drive link.";
  }
  // A picture saved before this check was stricter stays as it is, so it never blocks an edit of something else.
  const pictureUnchanged = original?.thumbnail !== undefined && form.thumbnail.trim() === original.thumbnail.trim();
  if (!pictureUnchanged && !isValidPictureValue(form.thumbnail)) errors.thumbnail = "A picture address must start with https://";
  return errors;
}

export function createPayload(form: ContentForm, page: { routeId: number | null }): Record<string, unknown> {
  const tile = form.where === TILE;
  return {
    ...(tile ? { routeId: page.routeId } : { sectionId: Number(form.where) }),
    contentLink: form.contentLink.trim(),
    contentType: tile ? "route_content" : form.contentType,
    ...(!tile && form.contentType === "external" ? { contentSubtype: form.contentSubtype } : {}),
    ...(!tile && hasTranscriptField(form.contentType, form.contentSubtype) && form.transcriptLink.trim() ? { transcriptLink: form.transcriptLink.trim() } : {}),
    description: form.description.trim(),
    ...(form.thumbnail.trim() ? { thumbnail: form.thumbnail.trim() } : {}),
    ...(isBlankNote(form.noteHtml) ? {} : { note: noteHtmlToPlain(form.noteHtml), customContentTheme: themeWithNote({}, form.noteHtml) }),
    tags: form.tags.join(","),
    isReused: !tile && form.reused,
  };
}

/** Only the fields that differ, so an edit of the title doesn't make Smart Search read the link again. Null when nothing changed. */
export function updatePayload(row: AdminContentRow, originalTranscript: string, form: ContentForm): Record<string, unknown> | null {
  const original = formFromRow(row, originalTranscript);
  const tile = row.contentType === "route_content";
  const payload: Record<string, unknown> = {};
  if (form.description.trim() !== original.description.trim()) payload.description = form.description.trim();
  if (form.contentLink.trim() !== original.contentLink.trim()) payload.contentLink = form.contentLink.trim();
  if (!tile) {
    if (form.contentType !== original.contentType) payload.contentType = form.contentType;
    if (form.contentType === "external" && (form.contentSubtype !== original.contentSubtype || form.contentType !== original.contentType)) payload.contentSubtype = form.contentSubtype;
    if (hasTranscriptField(form.contentType, form.contentSubtype) && form.transcriptLink.trim() !== original.transcriptLink.trim()) payload.transcriptLink = form.transcriptLink.trim();
  }
  if (form.thumbnail.trim() !== original.thumbnail.trim()) payload.thumbnail = form.thumbnail.trim();
  if (canonicalNote(form.noteHtml) !== canonicalNote(original.noteHtml)) {
    // The plain words and the rich text go together; the rest of the content's styling is kept.
    payload.note = isBlankNote(form.noteHtml) ? "" : noteHtmlToPlain(form.noteHtml);
    payload.customContentTheme = themeWithNote(themeOfRow(row), form.noteHtml);
  }
  if (form.tags.join(",") !== original.tags.join(",")) payload.tags = form.tags.join(",");
  if (!tile && form.reused !== original.reused) payload.isReused = form.reused;
  if (form.verify) payload.verifyContent = true;
  return Object.keys(payload).length > 0 ? payload : null;
}
