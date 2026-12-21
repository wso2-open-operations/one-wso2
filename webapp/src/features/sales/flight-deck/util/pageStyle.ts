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

import type { CSSProperties } from "react";
import type { CustomStylingInfo, CustomTheme } from "../api/flightDeckTypes";

// Values come from the backend, so each is checked before it is drawn.

export const STYLE_SIZES: readonly number[] = [10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100];
/** The smallest and largest text size, in pixels, that a stored style may ask for. */
export const FONT_SIZE_MIN = 8;
export const FONT_SIZE_MAX = 200;
export const STYLE_FONTS: readonly string[] = ["Arial", "Times New Roman", "Courier New", "Ruda"];

const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/i;
const FONT = /^[A-Za-z0-9 ,'-]{1,60}$/;

/** A colour that is a hex, rgb(a) or plain colour name, or undefined: never a url or anything else a style could carry. */
const safeColor = (value: string | undefined): string | undefined => (typeof value === "string" && COLOR.test(value.trim()) ? value.trim() : undefined);

export function cssOf(info: CustomStylingInfo | null | undefined): CSSProperties {
  if (!info || typeof info !== "object") return {};
  const css: CSSProperties = {};
  if (info.fontWeight === "bolder" || info.fontWeight === "bold") css.fontWeight = "bold";
  else if (info.fontWeight === "normal") css.fontWeight = "normal";
  if (info.fontStyle === "italic" || info.fontStyle === "normal") css.fontStyle = info.fontStyle;
  else if (info.fontStyle === "initial") css.fontStyle = "normal";
  const color = safeColor(info.color);
  if (color) css.color = color;
  const background = safeColor(info.background);
  if (background) css.backgroundColor = background;
  if (typeof info.fontSize === "number" && info.fontSize >= FONT_SIZE_MIN && info.fontSize <= FONT_SIZE_MAX) css.fontSize = info.fontSize;
  if (typeof info.fontFamily === "string" && FONT.test(info.fontFamily)) css.fontFamily = info.fontFamily;
  if (info.underline === true) css.textDecoration = "underline";
  return css;
}

export const hasStyle = (info: CustomStylingInfo | null | undefined): boolean => Object.keys(cssOf(info)).length > 0;

/** The parts of a style the picker sets, so notes' rich text or other keys never travel with a title's style. */
export function pickStyle(info: CustomStylingInfo | null | undefined): CustomStylingInfo {
  const out: CustomStylingInfo = {};
  if (!info) return out;
  if (info.fontWeight) out.fontWeight = info.fontWeight;
  if (info.fontStyle) out.fontStyle = info.fontStyle;
  if (info.color) out.color = info.color;
  if (info.background) out.background = info.background;
  if (info.fontSize) out.fontSize = info.fontSize;
  if (info.fontFamily) out.fontFamily = info.fontFamily;
  if (info.underline) out.underline = true;
  return out;
}

export const sameStyle = (a: CustomStylingInfo | null | undefined, b: CustomStylingInfo | null | undefined): boolean => JSON.stringify(pickStyle(a)) === JSON.stringify(pickStyle(b));

const STYLE_KEYS: readonly string[] = ["fontWeight", "fontStyle", "color", "background", "fontSize", "fontFamily", "underline"];

/** What a stored style holds besides what the picker sets (rich text and the like), so a style change doesn't drop it. */
const beyondPicker = (info: CustomStylingInfo | null | undefined): CustomStylingInfo =>
  info && typeof info === "object" ? (Object.fromEntries(Object.entries(info).filter(([key]) => !STYLE_KEYS.includes(key))) as CustomStylingInfo) : {};

/** The style as the picker left it, plus whatever else was stored with it; nothing at all when both are empty. */
function rebuilt(stored: CustomStylingInfo | null | undefined, edited: CustomStylingInfo, html?: string): CustomStylingInfo | undefined {
  const kept = beyondPicker(stored);
  // `html` is the rich text the admin ended with ("" for none); left out, whatever was stored stays.
  if (html !== undefined) {
    delete kept.richText;
    delete kept.htmlContent;
  }
  const next = { ...kept, ...(hasStyle(edited) ? pickStyle(edited) : {}), ...(html ? { richText: true, htmlContent: html } : {}) };
  return Object.keys(next).length > 0 ? next : undefined;
}

export function themeWithStyles(theme: CustomTheme | null | undefined, title: CustomStylingInfo, description: CustomStylingInfo, rich?: { title?: string; description?: string }): CustomTheme {
  const { title: storedTitle, description: storedDescription, ...rest } = theme ?? {};
  const nextTitle = rebuilt(storedTitle, title, rich?.title);
  const nextDescription = rebuilt(storedDescription, description, rich?.description);
  return { ...rest, ...(nextTitle ? { title: nextTitle } : {}), ...(nextDescription ? { description: nextDescription } : {}) };
}
