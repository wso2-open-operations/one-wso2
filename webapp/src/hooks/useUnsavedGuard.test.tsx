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

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { useUnsavedGuard } from "./useUnsavedGuard";

const FORM_PATH = "/form";

function Form({ dirty }: { readonly dirty: boolean }) {
  const guard = useUnsavedGuard(dirty);
  return (
    <>
      <Link to="/other">In-app link</Link>
      <Link to={FORM_PATH}>This page</Link>
      <a href="https://example.com/elsewhere">External link</a>
      <a href="/other" target="_blank" rel="noopener noreferrer">
        New tab link
      </a>
      <a href="/other" target="report">
        Named target link
      </a>
      <Link to="/other" target="_self">
        Same tab link
      </Link>
      <a href="/files/report.csv" download="report.csv">
        Download link
      </a>
      <button type="button" onClick={() => guard.leave("/list")}>
        Cancel
      </button>
      {guard.prompt}
    </>
  );
}

function CurrentPath() {
  return <p>At {useLocation().pathname}</p>;
}

function renderForm(dirty: boolean) {
  return render(
    <MemoryRouter initialEntries={[FORM_PATH]}>
      <Routes>
        <Route path={FORM_PATH} element={<Form dirty={dirty} />} />
        <Route path="*" element={<CurrentPath />} />
      </Routes>
    </MemoryRouter>,
  );
}

/**
 * Clicks a link and reports whether the guard prevented its default. The recorder listens in the capture phase
 * after the guard, so it still runs when the guard stops propagation. It then prevents the click anyway, because
 * jsdom cannot follow a link the guard leaves to the browser.
 */
function clickAndReportPrevented(link: HTMLElement, init?: MouseEventInit): boolean {
  let prevented = false;
  const record = (e: MouseEvent) => {
    prevented = e.defaultPrevented;
    e.preventDefault();
  };
  document.addEventListener("click", record, true);
  fireEvent.click(link, init);
  document.removeEventListener("click", record, true);
  return prevented;
}

const dialogTitle = () => screen.queryByText("Discard Changes");

beforeEach(() => {
  // The hook compares a link with the browser's address, which MemoryRouter leaves alone.
  window.history.replaceState(null, "", FORM_PATH);
});

describe("without changes", () => {
  it("follows an in-app link without asking", async () => {
    renderForm(false);
    await userEvent.click(screen.getByText("In-app link"));
    expect(dialogTitle()).toBeNull();
    expect(screen.getByText("At /other")).toBeInTheDocument();
  });

  it("lets the browser leave without asking", () => {
    renderForm(false);
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
  });

  it("leaves at once through leave(path)", async () => {
    renderForm(false);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(dialogTitle()).toBeNull();
    expect(screen.getByText("At /list")).toBeInTheDocument();
  });
});

describe("with changes", () => {
  it("asks before following an in-app link", async () => {
    renderForm(true);
    await userEvent.click(screen.getByText("In-app link"));
    expect(dialogTitle()).toBeInTheDocument();
    expect(
      screen.getByText("You have changes that are not saved. Discard them and leave this page?"),
    ).toBeInTheDocument();
    expect(screen.queryByText("At /other")).toBeNull();
  });

  it("stays on the form after Keep Editing", async () => {
    renderForm(true);
    await userEvent.click(screen.getByText("In-app link"));
    await userEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
    expect(dialogTitle()).toBeNull();
    expect(screen.getByText("In-app link")).toBeInTheDocument();
    expect(screen.queryByText("At /other")).toBeNull();
  });

  it("follows the link after Discard", async () => {
    renderForm(true);
    await userEvent.click(screen.getByText("In-app link"));
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByText("At /other")).toBeInTheDocument();
  });

  it("asks before leave(path), then leaves on Discard", async () => {
    renderForm(true);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(dialogTitle()).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByText("At /list")).toBeInTheDocument();
  });

  it("stays on the form after leave(path) and Keep Editing", async () => {
    renderForm(true);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
    expect(dialogTitle()).toBeNull();
    expect(screen.getByText("In-app link")).toBeInTheDocument();
    expect(screen.queryByText("At /list")).toBeNull();
  });

  it("asks the browser to confirm a reload or a closed tab", () => {
    renderForm(true);
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
  });

  it("stops asking the browser once the form unmounts", () => {
    const { unmount } = renderForm(true);
    unmount();
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(false);
  });

  it("leaves an external link to the browser", () => {
    renderForm(true);
    expect(clickAndReportPrevented(screen.getByText("External link"))).toBe(false);
    expect(dialogTitle()).toBeNull();
  });

  it("leaves a link that opens a new tab to the browser", () => {
    renderForm(true);
    expect(clickAndReportPrevented(screen.getByText("New tab link"))).toBe(false);
    expect(dialogTitle()).toBeNull();
  });

  it("leaves a link that opens in a named target to the browser", () => {
    renderForm(true);
    expect(clickAndReportPrevented(screen.getByText("Named target link"))).toBe(false);
    expect(dialogTitle()).toBeNull();
  });

  it("asks before following a link that targets this tab", async () => {
    renderForm(true);
    await userEvent.click(screen.getByText("Same tab link"));
    expect(dialogTitle()).toBeInTheDocument();
  });

  it("leaves a download link to the browser", () => {
    renderForm(true);
    expect(clickAndReportPrevented(screen.getByText("Download link"))).toBe(false);
    expect(dialogTitle()).toBeNull();
  });

  it.each(["metaKey", "ctrlKey", "shiftKey", "altKey"] as const)(
    "leaves a click with %s held to the browser",
    (modifier) => {
      renderForm(true);
      expect(clickAndReportPrevented(screen.getByText("In-app link"), { [modifier]: true })).toBe(false);
      expect(dialogTitle()).toBeNull();
    },
  );

  it("leaves a link to the current page alone", async () => {
    renderForm(true);
    await userEvent.click(screen.getByText("This page"));
    expect(dialogTitle()).toBeNull();
    expect(screen.getByText("In-app link")).toBeInTheDocument();
  });
});
