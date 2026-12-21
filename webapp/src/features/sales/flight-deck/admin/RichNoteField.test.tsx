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
import { render, screen, waitFor } from "@testing-library/react";
import RichNoteField from "./RichNoteField";

// The editor loads slowly while other test files run alongside.
vi.setConfig({ testTimeout: 20_000 });

const editor = (container: HTMLElement) => container.querySelector(".ql-editor") as HTMLElement;

describe("the note editor", () => {
  it("offers what a note can show, each button with a name", async () => {
    render(<RichNoteField label="Note (optional)" value="" onChange={vi.fn()} />);
    expect(screen.getByRole("group", { name: "Note (optional)" })).toBeInTheDocument();
    for (const name of ["Bold", "Italic", "Underline", "Subscript", "Superscript", "Numbered list", "Bulleted list", "Quote", "Link", "Clear formatting"]) {
      await waitFor(() => expect(screen.getByRole("button", { name })).toBeInTheDocument());
    }
    expect(document.querySelector(".ql-header, .ql-font, .ql-size, .ql-align")).toBeNull();
  });

  it("opens with the note it was given, cleaned of anything unsafe", () => {
    const { container } = render(<RichNoteField label="Note" value={'<p>Hello <strong>there</strong></p><script>alert(1)</script><img src=x onerror="alert(1)">'} onChange={vi.fn()} />);
    expect(editor(container).innerHTML).toContain("<strong>there</strong>");
    expect(editor(container).innerHTML).not.toMatch(/script|onerror|<img/i);
  });

  it("says nothing until the admin changes the note", async () => {
    const onChange = vi.fn();
    render(<RichNoteField label="Note" value="<p>Already here</p>" onChange={onChange} />);
    await new Promise((r) => setTimeout(r, 50));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("reports what the admin types, and an empty string when they clear it", async () => {
    const onChange = vi.fn();
    const { container } = render(<RichNoteField label="Note" value="" onChange={onChange} />);
    editor(container).innerHTML = "<p>Typed words</p>";
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.stringMatching(/Typed(&nbsp;| )words/)));
    onChange.mockClear();
    editor(container).innerHTML = "<p><br></p>";
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(""));
  });

  it("shows the help text under it", () => {
    render(<RichNoteField label="Note" value="" onChange={vi.fn()} helperText="Select words to format them." />);
    expect(screen.getByText("Select words to format them.")).toBeInTheDocument();
  });
});

describe("the full editor of a section's title and description", () => {
  it("offers every option, each with a name, and names the text box", async () => {
    render(<RichNoteField variant="full" label="Title" value="" onChange={vi.fn()} />);
    expect(screen.getByRole("textbox", { name: "Title" })).toBeInTheDocument();
    for (const name of ["Bold", "Italic", "Underline", "Strikethrough", "Subscript", "Superscript", "Numbered list", "Bulleted list", "Decrease indent", "Increase indent", "Quote", "Link", "Clear formatting"]) {
      await waitFor(() => expect(screen.getByRole("button", { name })).toBeInTheDocument());
    }
    // The pickers: a colour is chosen from a palette, the others from a list.
    for (const name of ["Text colour", "Background colour"]) {
      await waitFor(() => expect(document.querySelector(`.ql-picker[aria-label="${name}"]`)).not.toBeNull());
    }
    for (const name of ["Heading", "Font", "Text size", "Alignment"]) {
      await waitFor(() => expect(document.querySelector(`.ql-picker-label[aria-label="${name}"]`)).not.toBeNull());
    }
  });

  it("lists the fonts and sizes of the full editor", async () => {
    render(<RichNoteField variant="full" label="Title" value="" onChange={vi.fn()} />);
    await waitFor(() => expect(document.querySelector(".ql-picker.ql-font")).not.toBeNull());
    const fonts = Array.from(document.querySelectorAll(".ql-picker.ql-font .ql-picker-item")).map((e) => e.getAttribute("data-value"));
    expect(fonts).toEqual(expect.arrayContaining(["roboto", "open-sans", "lato", "serif", "monospace", "cursive"]));
    const sizes = Array.from(document.querySelectorAll(".ql-picker.ql-size .ql-picker-item")).map((e) => e.getAttribute("data-value"));
    expect(sizes).toEqual(expect.arrayContaining(["14px", "16px", "18px", "20px"]));
  });

  it("opens with formatting a note would lose, cleaned of anything unsafe", () => {
    const { container } = render(<RichNoteField variant="full" label="Title" value={'<h2 class="ql-align-center">Heading</h2><p class="ql-font-serif"><s>old</s></p><script>alert(1)</script>'} onChange={vi.fn()} />);
    const html = editor(container).innerHTML;
    expect(html).toContain("<h2");
    expect(html).toContain("ql-align-center");
    expect(html).toContain("ql-font-serif");
    expect(html).toMatch(/<s[ >][^]*old<\/s>/);
    expect(html).not.toMatch(/script/i);
  });

  it("keeps the fonts and sizes of the full editor, which the editor does not know by itself", () => {
    const { container } = render(<RichNoteField variant="full" label="Title" value={'<p><span class="ql-font-roboto">a</span> <span class="ql-font-cursive ql-size-18px">b</span></p>'} onChange={vi.fn()} />);
    const html = editor(container).innerHTML;
    expect(html).toContain("ql-font-roboto");
    expect(html).toContain("ql-font-cursive");
    expect(html).toContain("ql-size-18px");
  });

  it("adds to what other editors in the app allow, and takes nothing away", async () => {
    const { Quill } = await import("react-quill-new");
    const size = Quill.import("formats/size") as unknown as { whitelist: string[] | null };
    const font = Quill.import("formats/font") as unknown as { whitelist: string[] | null };
    expect(size.whitelist).toEqual(expect.arrayContaining(["small", "large", "huge", "14px", "20px"]));
    expect(font.whitelist).toEqual(expect.arrayContaining(["serif", "monospace", "roboto", "cursive"]));
  });

  it("reports the formatting the admin writes, and an empty string when they clear it", async () => {
    const onChange = vi.fn();
    const { container } = render(<RichNoteField variant="full" label="Title" value="" onChange={onChange} />);
    editor(container).innerHTML = '<h1>Big</h1><p class="ql-align-right">Right</p>';
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.stringContaining("ql-align-right")));
    onChange.mockClear();
    editor(container).innerHTML = "<p><br></p>";
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(""));
  });

  it("uses its own placeholder", () => {
    const { container } = render(<RichNoteField variant="full" label="Title" value="" onChange={vi.fn()} placeholder="Section title" />);
    expect(editor(container).getAttribute("data-placeholder")).toBe("Section title");
  });

  it("leaves the note editor as it was: no headings, fonts, sizes or alignment", () => {
    render(<RichNoteField label="Note" value="" onChange={vi.fn()} />);
    expect(document.querySelector(".ql-header, .ql-font, .ql-size, .ql-align, .ql-strike, .ql-indent")).toBeNull();
  });
});
