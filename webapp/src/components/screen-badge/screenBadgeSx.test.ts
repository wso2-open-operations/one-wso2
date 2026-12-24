/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { render, screen } from "@testing-library/react";
import { Box } from "@wso2/oxygen-ui";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { screenBadgePillSx, VISUALLY_HIDDEN_SX } from "./screenBadgeSx";

describe("screenBadgePillSx", () => {
  it("draws a one-character badge, such as a single-digit count, as a circle", () => {
    const sx = screenBadgePillSx({ label: "3" });
    expect(sx.width).toBe(sx.height);
  });

  it("lets a longer badge grow into a pill", () => {
    expect(screenBadgePillSx({ label: "12" }).width).toBeUndefined();
    expect(screenBadgePillSx({ label: "Fix" }).width).toBeUndefined();
  });
});

describe("screenBadgePillSx tone", () => {
  it("leaves an attention badge to the Chip's filled colour", () => {
    const sx = screenBadgePillSx({ label: "Fix" });
    expect(sx).not.toHaveProperty("bgcolor");
    expect(sx).not.toHaveProperty("border");
    expect(screenBadgePillSx({ label: "Fix", tone: "attention" })).toEqual(sx);
  });

  it("draws an info badge outlined, in a neutral colour", () => {
    expect(screenBadgePillSx({ label: "Preview", tone: "info" })).toMatchObject({
      bgcolor: "transparent",
      color: "text.secondary",
      border: 1,
      borderColor: "divider",
    });
  });
});

describe("VISUALLY_HIDDEN_SX", () => {
  // The sx prop reads a size of 1 or less as a fraction, so `1` would be 100%, a box that overflows its container.
  it("shrinks the text to a single pixel, on one line", () => {
    render(createElement(Box, { sx: VISUALLY_HIDDEN_SX }, "Read out, not shown"));
    const style = getComputedStyle(screen.getByText("Read out, not shown"));
    expect(style.width).toBe("1px");
    expect(style.height).toBe("1px");
    expect(style.whiteSpace).toBe("nowrap");
  });
});
