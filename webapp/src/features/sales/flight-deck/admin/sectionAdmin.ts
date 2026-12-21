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

import type { CropSizing, CustomStylingInfo, CustomTheme, FlightDeckSection } from "../api/flightDeckTypes";
import { pickStyle, sameStyle, themeWithStyles } from "../util/pageStyle";
import { canonicalRich, richHtmlOf } from "../util/richText";

export const SECTION_TITLE_MIN = 4;
export const SECTION_TITLE_MAX = 300;
export const SECTION_TAG_MAX = 50;

export const SECTION_TYPES: readonly { value: string; label: string }[] = [
  { value: "section", label: "Contents" },
  { value: "image", label: "Image banner" },
];

/** What a section's type is called. "vertical" is an older kind that lists the contents carrying a tag. */
export const sectionTypeName = (type: string): string => (type === "vertical" ? "Vertical (by tag)" : (SECTION_TYPES.find((t) => t.value === type)?.label ?? type));

export interface SectionForm {
  sectionType: string;
  title: string;
  description: string;
  imageUrl: string;
  redirectUrl: string;
  tags: string;
  titleStyle: CustomStylingInfo;
  descriptionStyle: CustomStylingInfo;
  /** The title and description as rich text (HTML), or "" when they are plain words. `title` and `description` always hold the plain words. */
  titleHtml: string;
  descriptionHtml: string;
  crop: CropSizing | null;
  /** Everything stored with the section's styling, so a change keeps what the form doesn't edit. */
  theme: CustomTheme;
}

export const BLANK_SECTION_FORM: SectionForm = { sectionType: "section", title: "", description: "", imageUrl: "", redirectUrl: "", tags: "", titleStyle: {}, descriptionStyle: {}, titleHtml: "", descriptionHtml: "", crop: null, theme: {} };

export function formFromSection(s: FlightDeckSection): SectionForm {
  return { sectionType: s.sectionType, title: s.title ?? "", description: s.description ?? "", imageUrl: s.imageUrl ?? "", redirectUrl: s.redirectUrl ?? "", tags: s.tags ?? "", titleStyle: pickStyle(s.customSectionTheme?.title), descriptionStyle: pickStyle(s.customSectionTheme?.description), titleHtml: richHtmlOf(s.customSectionTheme?.title) ?? "", descriptionHtml: richHtmlOf(s.customSectionTheme?.description) ?? "", crop: s.customSectionTheme?.cropSizing ?? null, theme: s.customSectionTheme ?? {} };
}

const isHttps = (value: string) => /^https:\/\/\S+$/i.test(value.trim());

export type SectionFormErrors = Partial<Record<"title" | "imageUrl" | "redirectUrl" | "tags", string>>;

export function validateSectionForm(form: SectionForm): SectionFormErrors {
  const errors: SectionFormErrors = {};
  const title = form.title.trim();
  if (title !== "" && title.length < SECTION_TITLE_MIN) errors.title = `Title should contain at least ${SECTION_TITLE_MIN} letters.`;
  else if (title.length > SECTION_TITLE_MAX) errors.title = `Keep the title under ${SECTION_TITLE_MAX} characters.`;
  if (form.sectionType === "image") {
    if (form.imageUrl.trim() === "") errors.imageUrl = "Add the image link.";
    else if (!isHttps(form.imageUrl)) errors.imageUrl = "An image link must start with https://";
  }
  if (form.redirectUrl.trim() !== "" && !isHttps(form.redirectUrl)) errors.redirectUrl = "A link must start with https://";
  if (form.sectionType === "vertical") {
    if (form.tags.trim() === "") errors.tags = "A vertical section needs its tag.";
    else if (form.tags.trim().length > SECTION_TAG_MAX) errors.tags = `Keep the tag under ${SECTION_TAG_MAX} characters.`;
  }
  return errors;
}

function themeOf(base: CustomTheme, form: SectionForm): CustomTheme {
  const { cropSizing: _c, ...rest } = themeWithStyles(base, form.titleStyle, form.descriptionStyle, { title: canonicalRich(form.titleHtml), description: canonicalRich(form.descriptionHtml) });
  void _c;
  return { ...rest, ...(form.sectionType === "image" && form.crop ? { cropSizing: form.crop } : {}) };
}

const sameCrop = (a: CropSizing | null, b: CropSizing | null): boolean => JSON.stringify(a) === JSON.stringify(b);

export function createSectionPayload(form: SectionForm, routeId: number): Record<string, unknown> {
  return {
    routeId,
    sectionType: form.sectionType,
    title: form.title.trim(),
    ...(form.description.trim() ? { description: form.description.trim() } : {}),
    ...(form.sectionType === "image" ? { imageUrl: form.imageUrl.trim() } : {}),
    ...(form.redirectUrl.trim() ? { redirectUrl: form.redirectUrl.trim() } : {}),
    ...(form.sectionType === "vertical" ? { tags: form.tags.trim() } : {}),
    ...(Object.keys(themeOf({}, form)).length > 0 ? { customSectionTheme: themeOf({}, form) } : {}),
  };
}

export function updateSectionPayload(original: SectionForm, form: SectionForm): Record<string, unknown> | null {
  const payload: Record<string, unknown> = {};
  if (form.sectionType !== original.sectionType) payload.sectionType = form.sectionType;
  if (form.title.trim() !== original.title.trim()) payload.title = form.title.trim();
  if (form.description.trim() !== original.description.trim()) payload.description = form.description.trim();
  if (form.sectionType === "image" && form.imageUrl.trim() !== original.imageUrl.trim()) payload.imageUrl = form.imageUrl.trim();
  if (form.redirectUrl.trim() !== original.redirectUrl.trim()) payload.redirectUrl = form.redirectUrl.trim();
  if (form.sectionType === "vertical" && form.tags.trim() !== original.tags.trim()) payload.tags = form.tags.trim();
  const cropChanged = form.sectionType === "image" && !sameCrop(form.crop, original.crop);
  const richChanged = canonicalRich(form.titleHtml) !== canonicalRich(original.titleHtml) || canonicalRich(form.descriptionHtml) !== canonicalRich(original.descriptionHtml);
  if (!sameStyle(form.titleStyle, original.titleStyle) || !sameStyle(form.descriptionStyle, original.descriptionStyle) || richChanged || cropChanged) payload.customSectionTheme = themeOf(original.theme, form);
  return Object.keys(payload).length > 0 ? payload : null;
}

/** A section with no title is "(No title)"; names that would repeat get their place on the page, "(No title) #2". Keyed by section id. */
export function sectionLabels(sections: readonly Pick<FlightDeckSection, "sectionId" | "title">[]): Map<number, string> {
  const base = sections.map((s) => s.title?.trim() || "(No title)");
  const count = new Map<string, number>();
  base.forEach((label) => count.set(label, (count.get(label) ?? 0) + 1));
  const labels = new Map<number, string>();
  // A title that is only used once keeps its name, so a made-up "#2" never takes it.
  const taken = new Set(base.filter((label) => count.get(label) === 1));
  sections.forEach((s, i) => {
    if (count.get(base[i]) === 1) {
      labels.set(s.sectionId, base[i]);
      return;
    }
    let label = `${base[i]} #${i + 1}`;
    while (taken.has(label)) label = `${label} (${s.sectionId})`;
    taken.add(label);
    labels.set(s.sectionId, label);
  });
  return labels;
}
