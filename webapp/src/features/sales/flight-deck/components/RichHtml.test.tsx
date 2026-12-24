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
import { render, screen } from "@testing-library/react";
import RichHtml, { RichOrPlain } from "./RichHtml";

describe("rich text as it is shown", () => {
  it("shows the formatting, and never anything unsafe", () => {
    render(<RichHtml html={'<h2 class="ql-align-center">Heading</h2><p class="ql-font-serif ql-size-18px"><s>old</s> <a href="javascript:alert(1)">bad</a></p><script>alert(1)</script><img src=x onerror="alert(1)">'} />);
    const box = screen.getByTestId("rich-html");
    expect(box.querySelector("h2")?.className).toBe("ql-align-center");
    expect(box.querySelector("s")?.textContent).toBe("old");
    expect(box.innerHTML).not.toMatch(/script|onerror|<img|javascript:/i);
  });

  it("draws the editor's classes: alignment, fonts, sizes and indent", () => {
    render(<RichHtml html={'<p class="ql-align-center">a</p><p class="ql-font-monospace">b</p><p class="ql-size-20px">c</p><p class="ql-indent-2">d</p>'} />);
    const [a, b, c, d] = Array.from(screen.getByTestId("rich-html").querySelectorAll("p"));
    expect(getComputedStyle(a).textAlign).toBe("center");
    expect(getComputedStyle(b).fontFamily).toContain("Courier");
    expect(getComputedStyle(c).fontSize).toBe("20px");
    expect(getComputedStyle(d).paddingLeft).toBe("6em");
  });

  it("takes the width left in a row and can still shrink, so aligned text has room and long text wraps", () => {
    render(<RichHtml html='<p class="ql-align-center">Short</p>' />);
    const box = screen.getByTestId("rich-html");
    expect(getComputedStyle(box).flex).toBe("1 1 0%");
    expect(getComputedStyle(box).minWidth).toBe("0");
  });

  it("draws the editor's named sizes as it does, once the text is saved", () => {
    render(<RichHtml html='<p><span class="ql-size-small">a</span><span class="ql-size-large">b</span><span class="ql-size-huge">c</span></p>' />);
    const size = (cls: string) => getComputedStyle(screen.getByTestId("rich-html").querySelector(`.${cls}`) as Element).fontSize;
    expect(size("ql-size-small")).toBe("0.75em");
    expect(size("ql-size-large")).toBe("1.5em");
    expect(size("ql-size-huge")).toBe("2.5em");
  });

  it("shows nothing for nothing", () => {
    const { container } = render(<RichHtml html="<p><br></p>" />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("a title or description: rich text when it has any", () => {
  it("shows the rich text of a style that holds it, and the plain words otherwise", () => {
    const { rerender } = render(<RichOrPlain info={{ richText: true, htmlContent: "<p><strong>Rich</strong> words</p>" }} text="Rich words" />);
    expect(screen.getByTestId("rich-html").querySelector("strong")?.textContent).toBe("Rich");
    rerender(<RichOrPlain info={{ fontSize: 30 }} text="Plain words" />);
    expect(screen.queryByTestId("rich-html")).not.toBeInTheDocument();
    expect(screen.getByText("Plain words")).toBeInTheDocument();
    rerender(<RichOrPlain info={{ richText: true, htmlContent: "<p><br></p>" }} text="Fallback words" />);
    expect(screen.getByText("Fallback words")).toBeInTheDocument();
    rerender(<RichOrPlain info={undefined} text="No style" />);
    expect(screen.getByText("No style")).toBeInTheDocument();
  });
});
