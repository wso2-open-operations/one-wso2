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

// The onboarding email's body, edited where it stands. jsdom neither loads a
// frame's srcdoc nor edits text, so each test puts the email into the frame's
// document itself, says it loaded, and plays the browser's part from there.

import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";

const { default: OnboardingEmailBodyEditor } = await import("./OnboardingEmailBodyEditor");
import type { BodyEditorHandle } from "./OnboardingEmailBodyEditor";

const HTML = "<p>Dear Jane,</p><!-- a note --><p>Welcome aboard.</p>";

function setUp(editable = true) {
  const onChange = vi.fn();
  const view = render(<OnboardingEmailBodyEditor html={HTML} editable={editable} onChange={onChange} />);
  const frame = screen.getByTitle("Onboarding email") as HTMLIFrameElement;
  const doc = frame.contentDocument!;
  doc.body.innerHTML = HTML;
  fireEvent.load(frame);
  return { onChange, frame, doc, view };
}

const firstParagraph = (doc: Document) => doc.querySelector("p")!;

describe("OnboardingEmailBodyEditor", () => {
  it("shows the email in a frame that runs nothing", () => {
    // allow-same-origin only lets One WSO2 read the edited email back; without
    // allow-scripts, nothing in the template can run.
    const { frame } = setUp();
    expect(frame.tagName).toBe("IFRAME");
    expect(frame).toHaveAttribute("sandbox", "allow-same-origin");
    expect(frame).toHaveAttribute("srcdoc", HTML);
  });

  it("lets HR type into the email once it has loaded", () => {
    const { doc } = setUp();
    expect(doc.designMode).toBe("on");
  });

  it("asks writing checkers such as Grammarly to stay out of the email", () => {
    const { doc } = setUp();
    expect(doc.body).toHaveAttribute("data-gramm", "false");
    expect(doc.body).toHaveAttribute("data-gramm_editor", "false");
    expect(doc.body).toHaveAttribute("data-enable-grammarly", "false");
  });

  it("keeps a checker's own markup out of the edited email", () => {
    const { doc, onChange } = setUp();
    doc.body.setAttribute("data-gr-ext-installed", "");
    doc.body.append(doc.createElement("grammarly-desktop-integration"));
    firstParagraph(doc).textContent = "Dear Janet,";
    fireEvent.input(doc.body);
    const edited = onChange.mock.lastCall?.[0] as string;
    expect(edited).not.toMatch(/grammarly|data-gr|data-gramm|data-enable-grammarly/);
  });

  it("still reports no change once an edit is undone after a checker has marked the page", () => {
    const { doc, onChange } = setUp();
    doc.body.setAttribute("data-new-gr-c-s-check-loaded", "14.1356.0");
    firstParagraph(doc).textContent = "Dear Janet,";
    fireEvent.input(doc.body);
    firstParagraph(doc).textContent = "Dear Jane,";
    fireEvent.input(doc.body);
    expect(onChange).toHaveBeenLastCalledWith(HTML);
  });

  it("reports the edited email, whole", () => {
    const { doc, onChange } = setUp();
    firstParagraph(doc).textContent = "Dear Janet,";
    fireEvent.input(doc.body);
    const edited = onChange.mock.lastCall?.[0] as string;
    expect(edited).toContain("<p>Dear Janet,</p><!-- a note --><p>Welcome aboard.</p>");
    expect(edited).toMatch(/^<html><head><\/head><body>/);
  });

  it("reports the email unchanged once an edit is undone", () => {
    const { doc, onChange } = setUp();
    firstParagraph(doc).textContent = "Dear Janet,";
    fireEvent.input(doc.body);
    firstParagraph(doc).textContent = "Dear Jane,";
    fireEvent.input(doc.body);
    expect(onChange).toHaveBeenLastCalledWith(HTML);
  });

  it("pastes plain text only, so nothing pasted brings in outside HTML", () => {
    const { doc } = setUp();
    const insert = vi.fn();
    doc.execCommand = insert;
    const paste = new Event("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(paste, "clipboardData", {
      value: { getData: (type: string) => (type === "text/plain" ? "Plain words" : '<b style="color:red">Plain words</b>') },
    });
    doc.body.dispatchEvent(paste);
    expect(paste.defaultPrevented).toBe(true);
    expect(insert).toHaveBeenCalledWith("insertText", false, "Plain words");
  });

  it("won't take anything dropped into it", () => {
    const { doc } = setUp();
    const drop = new Event("drop", { bubbles: true, cancelable: true });
    doc.body.dispatchEvent(drop);
    expect(drop.defaultPrevented).toBe(true);
  });

  it("stops editing while the email can't be changed", () => {
    const { doc, onChange, view } = setUp();
    view.rerender(<OnboardingEmailBodyEditor html={HTML} editable={false} onChange={onChange} />);
    expect(doc.designMode).toBe("off");
    firstParagraph(doc).textContent = "Dear Janet,";
    fireEvent.input(doc.body);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("is read-only from the start when it can't be changed", () => {
    const { doc } = setUp(false);
    expect(doc.designMode).toBe("off");
  });

  it("inserts HTML at the caret for a handle, and reports the result", () => {
    const onChange = vi.fn();
    const handle = createRef<BodyEditorHandle>();
    render(<OnboardingEmailBodyEditor html={HTML} editable onChange={onChange} handle={handle} />);
    const frame = screen.getByTitle("Onboarding email") as HTMLIFrameElement;
    const doc = frame.contentDocument!;
    doc.body.innerHTML = HTML;
    fireEvent.load(frame);
    doc.execCommand = vi.fn();
    handle.current!.insertHtml("<b>x</b>");
    expect(doc.execCommand).toHaveBeenCalledWith("insertHTML", false, "<b>x</b>");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.lastCall?.[0]).toContain("<p>Dear Jane,</p>");
  });

  it("reports an insert that changed nothing as the email as loaded", () => {
    const onChange = vi.fn();
    const handle = createRef<BodyEditorHandle>();
    render(<OnboardingEmailBodyEditor html={HTML} editable onChange={onChange} handle={handle} />);
    const frame = screen.getByTitle("Onboarding email") as HTMLIFrameElement;
    frame.contentDocument!.body.innerHTML = HTML;
    fireEvent.load(frame);
    frame.contentDocument!.execCommand = vi.fn();
    handle.current!.insertHtml("<b>x</b>");
    expect(onChange).toHaveBeenCalledWith(HTML);
  });

  it("reports the inserted HTML in the edited email", () => {
    const onChange = vi.fn();
    const handle = createRef<BodyEditorHandle>();
    render(<OnboardingEmailBodyEditor html={HTML} editable onChange={onChange} handle={handle} />);
    const frame = screen.getByTitle("Onboarding email") as HTMLIFrameElement;
    const doc = frame.contentDocument!;
    doc.body.innerHTML = HTML;
    fireEvent.load(frame);
    doc.execCommand = vi.fn(() => {
      doc.body.insertAdjacentHTML("beforeend", "<b>x</b>");
      return true;
    });
    handle.current!.insertHtml("<b>x</b>");
    expect(onChange.mock.lastCall?.[0]).toContain("<b>x</b>");
  });

  it("inserts nothing while the email can't be changed", () => {
    const onChange = vi.fn();
    const handle = createRef<BodyEditorHandle>();
    render(<OnboardingEmailBodyEditor html={HTML} editable={false} onChange={onChange} handle={handle} />);
    const frame = screen.getByTitle("Onboarding email") as HTMLIFrameElement;
    const doc = frame.contentDocument!;
    doc.body.innerHTML = HTML;
    fireEvent.load(frame);
    doc.execCommand = vi.fn();
    handle.current!.insertHtml("<b>x</b>");
    expect(doc.execCommand).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does nothing when the frame has no document", () => {
    const onChange = vi.fn();
    const handle = createRef<BodyEditorHandle>();
    render(<OnboardingEmailBodyEditor html={HTML} editable onChange={onChange} handle={handle} />);
    const frame = screen.getByTitle("Onboarding email") as HTMLIFrameElement;
    Object.defineProperty(frame, "contentDocument", { value: null });
    expect(() => handle.current!.insertHtml("<b>x</b>")).not.toThrow();
    expect(onChange).not.toHaveBeenCalled();
  });
});
