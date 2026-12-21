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
import { cssOf, hasStyle, pickStyle, sameStyle, STYLE_FONTS, STYLE_SIZES, themeWithStyles } from "./pageStyle";

describe("cssOf", () => {
  it("turns what the picker stores into CSS", () => {
    expect(cssOf({ fontWeight: "bolder", fontStyle: "italic", color: "#112233", background: "rgb(1, 2, 3)", fontSize: 30, fontFamily: "Arial" })).toEqual({ fontWeight: "bold", fontStyle: "italic", color: "#112233", backgroundColor: "rgb(1, 2, 3)", fontSize: 30, fontFamily: "Arial" });
  });
  it("reads the older 'initial' style as normal, and underline", () => {
    expect(cssOf({ fontStyle: "initial", underline: true, fontWeight: "normal" })).toEqual({ fontStyle: "normal", textDecoration: "underline", fontWeight: "normal" });
  });
  it("uses nothing from an empty or odd style", () => {
    expect(cssOf(undefined)).toEqual({});
    expect(cssOf(null)).toEqual({});
    expect(cssOf({})).toEqual({});
    expect(cssOf("x" as never)).toEqual({});
  });
  it("never uses a colour that could load something, a size out of range, or a font that isn't a name", () => {
    expect(cssOf({ color: "url(https://x.com/t.png)", background: "red; position: fixed" })).toEqual({});
    expect(cssOf({ background: "expression(alert(1))" })).toEqual({});
    expect(cssOf({ fontSize: 5 })).toEqual({});
    expect(cssOf({ fontSize: 500 })).toEqual({});
    expect(cssOf({ fontSize: "30" as never })).toEqual({});
    expect(cssOf({ fontFamily: "Arial; color: red" })).toEqual({});
    expect(cssOf({ fontFamily: "x".repeat(80) })).toEqual({});
    expect(cssOf({ fontWeight: "900; x" })).toEqual({});
  });
  it("takes a plain colour name too", () => {
    expect(cssOf({ color: "tomato" })).toEqual({ color: "tomato" });
  });
});

describe("the rest", () => {
  it("knows a style that changes something", () => {
    expect(hasStyle({ color: "#fff" })).toBe(true);
    expect(hasStyle({})).toBe(false);
    expect(hasStyle({ color: "url(x)" })).toBe(false);
    expect(hasStyle({ richText: true, htmlContent: "<p>x</p>" })).toBe(false);
  });
  it("keeps only what the picker sets", () => {
    expect(pickStyle({ color: "#fff", richText: true, htmlContent: "<p>x</p>", fontSize: 20 })).toEqual({ color: "#fff", fontSize: 20 });
    expect(pickStyle(undefined)).toEqual({});
  });
  it("compares styles by what the picker sets", () => {
    expect(sameStyle({ color: "#fff" }, { color: "#fff", htmlContent: "x" })).toBe(true);
    expect(sameStyle({ color: "#fff" }, { color: "#000" })).toBe(false);
    expect(sameStyle(undefined, {})).toBe(true);
  });
  it("offers the sizes and fonts pages have always had", () => {
    expect(STYLE_SIZES).toEqual([10, 15, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(STYLE_FONTS).toEqual(["Arial", "Times New Roman", "Courier New", "Ruda"]);
  });
});

describe("themeWithStyles", () => {
  const stored = { title: { color: "#112233", richText: true, htmlContent: "<p>Hello</p>" }, description: { fontSize: 20 }, cropSizing: { x: 1 } } as never;

  it("sets the styles from the picker and keeps what the picker doesn't edit, in both title and description", () => {
    const theme = themeWithStyles(stored, { color: "#112233", fontWeight: "bold" }, { fontSize: 20, underline: true });
    expect(theme.title).toEqual({ richText: true, htmlContent: "<p>Hello</p>", color: "#112233", fontWeight: "bold" });
    expect(theme.description).toEqual({ fontSize: 20, underline: true });
    expect((theme as { cropSizing?: unknown }).cropSizing).toEqual({ x: 1 });
  });

  it("takes a style away when it is cleared, but keeps the rich text next to it", () => {
    const theme = themeWithStyles(stored, {}, { fontSize: 20 });
    expect(theme.title).toEqual({ richText: true, htmlContent: "<p>Hello</p>" });
  });

  it("leaves out a title or description with nothing in it, and copes with no theme", () => {
    expect(themeWithStyles(null, {}, {})).toEqual({});
    expect(themeWithStyles({ title: { color: "#112233" } } as never, {}, {})).toEqual({});
  });
});

describe("themeWithStyles: rich text", () => {
  const stored = { title: { fontSize: 30, richText: true, htmlContent: "<p><b>Old</b></p>" }, description: { richText: true, htmlContent: "<p>Words</p>" }, cropSizing: { width: 1, height: 1, x: 0, y: 0 } };

  it("keeps what was stored when it is not asked about, as before", () => {
    expect(themeWithStyles(stored, { fontSize: 30 }, {})).toEqual(stored);
  });

  it("replaces a style's rich text with the new one, keeping the rest", () => {
    const theme = themeWithStyles(stored, { fontSize: 30 }, {}, { title: "<p><i>New</i></p>" });
    expect(theme.title).toEqual({ fontSize: 30, richText: true, htmlContent: "<p><i>New</i></p>" });
    expect(theme.description).toEqual({ richText: true, htmlContent: "<p>Words</p>" });
    expect(theme.cropSizing).toEqual(stored.cropSizing);
  });

  it("takes the rich text away when it ends with none, and leaves no empty style behind", () => {
    const theme = themeWithStyles(stored, { fontSize: 30 }, {}, { title: "", description: "" });
    expect(theme.title).toEqual({ fontSize: 30 });
    expect(theme.description).toBeUndefined();
  });

  it("adds rich text to a style that had none", () => {
    expect(themeWithStyles({}, { color: "#112233" }, {}, { title: "<h1>Big</h1>" }).title).toEqual({ color: "#112233", richText: true, htmlContent: "<h1>Big</h1>" });
  });
});
