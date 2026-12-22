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
import type { Theme } from "@wso2/oxygen-ui";
import { schemePalette, textTint, tint } from "@utils/schemeColors";

const palette = { primary: { main: "#123456" }, text: { primary: "#000000" } };
const cssVars = { primary: { main: "var(--p)" }, text: { primary: "var(--t)" } };

describe("schemeColors", () => {
  it("reads the CSS variables when the theme has them", () => {
    expect(schemePalette({ palette, vars: { palette: cssVars } } as unknown as Theme)).toBe(cssVars);
  });

  it("falls back to the palette without CSS variables", () => {
    expect(schemePalette({ palette } as unknown as Theme)).toBe(palette);
  });

  it("tints over transparent and towards the text colour", () => {
    const t = { palette, vars: { palette: cssVars } } as unknown as Theme;
    expect(tint("var(--p)", 10)).toBe("color-mix(in srgb, var(--p) 10%, transparent)");
    expect(textTint(t, "var(--p)", 55)).toBe("color-mix(in srgb, var(--p) 55%, var(--t))");
  });
});
