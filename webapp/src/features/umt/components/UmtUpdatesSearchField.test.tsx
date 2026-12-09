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

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import UmtUpdatesSearchField from "./UmtUpdatesSearchField";

// The search box with a button and a link beside it, as on the Updates page.
function renderPage(value: string) {
  render(
    <>
      <button type="button">Export page</button>
      <a href="#issue">Issue</a>
      <UmtUpdatesSearchField value={value} onSearch={vi.fn()} />
    </>,
  );
  return {
    box: screen.getByRole("textbox", { name: "Search updates" }),
    button: screen.getByRole("button", { name: "Export page" }),
    link: screen.getByRole("link", { name: "Issue" }),
  };
}

function pressOnPage(key: string) {
  (document.activeElement as HTMLElement | null)?.blur();
  fireEvent.keyDown(document.body, { key });
}

describe("UmtUpdatesSearchField page-wide keys", () => {
  it("moves focus to the box when a letter is typed on the page", () => {
    const { box } = renderPage("");
    pressOnPage("a");
    expect(box).toHaveFocus();
  });

  it("leaves Space to the page while the box is empty", () => {
    const { box } = renderPage("");
    pressOnPage(" ");
    expect(box).not.toHaveFocus();
  });

  it("moves focus to the box on Space when the box has text and nothing has focus", () => {
    const { box } = renderPage("apim");
    pressOnPage(" ");
    expect(box).toHaveFocus();
  });

  it("leaves Space to a focused button when the box has text", () => {
    const { button } = renderPage("apim");
    button.focus();
    fireEvent.keyDown(button, { key: " " });
    expect(button).toHaveFocus();
  });

  it("leaves Space to a focused link when the box has text", () => {
    const { link } = renderPage("apim");
    link.focus();
    fireEvent.keyDown(link, { key: " " });
    expect(link).toHaveFocus();
  });

  it("moves focus to the box when a letter is typed on a focused button", () => {
    const { box, button } = renderPage("apim");
    button.focus();
    fireEvent.keyDown(button, { key: "a" });
    expect(box).toHaveFocus();
  });
});
