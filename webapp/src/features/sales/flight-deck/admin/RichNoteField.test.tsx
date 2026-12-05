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
