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

import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({
  data: [] as { ref: string; kind: "PERSON" | "ORGANIZATION"; displayName: string; team?: string | null }[],
  asked: [] as (string | null)[],
  error: false,
  refetch: vi.fn(),
  // The settled query; null means "debounce off" (the query goes straight through).
  settled: null as string | null | undefined,
}));
// The debounce has its own test (hooks/useDebouncedValue.test.ts); here it is off unless a test pins a settled value.
vi.mock("@hooks/useDebouncedValue", () => ({
  useDebouncedValue: <T,>(v: T) => (h.settled === undefined ? v : (h.settled as T)),
}));
vi.mock("../api/useMentions", () => ({
  useMentionSuggestions: (q: string | null) => {
    h.asked.push(q);
    if (h.error) return { data: undefined, isFetching: false, isError: true, refetch: h.refetch };
    return { data: q ? h.data : undefined, isFetching: false, isError: false, refetch: h.refetch };
  },
}));

import MentionTextField, { MENTION_LOOKUP_FAILED, MENTION_NO_ROOM } from "./MentionTextField";
import { mentionToken } from "../util/mentions";

const seen = { latest: "" };
function Harness({
  initial = "",
  maxLength,
  required,
  maxTags,
}: {
  initial?: string;
  maxLength?: number;
  required?: boolean;
  maxTags?: number;
}) {
  const [value, setValue] = useState(initial);
  const change = (next: string) => {
    seen.latest = next;
    setValue(next);
  };
  return (
    <MentionTextField value={value} onChange={change} label="Your post" maxLength={maxLength} required={required} maxTags={maxTags} />
  );
}

const box = () => screen.getByRole("combobox", { name: "Your post" }) as HTMLTextAreaElement;
const type = (text: string) => {
  const el = box();
  act(() => {
    fireEvent.change(el, { target: { value: text } });
    el.setSelectionRange(text.length, text.length);
    fireEvent.select(el);
  });
};

describe("MentionTextField", () => {
  beforeEach(() => {
    h.data = [
      { ref: "org", kind: "ORGANIZATION", displayName: "Choreo Labs" },
      { ref: "person:e1", kind: "PERSON", displayName: "Jane Perera", team: "Platform" },
    ];
    h.asked = [];
    h.error = false;
    h.refetch.mockReset();
    h.settled = undefined;
    seen.latest = "";
  });

  it("lists who can be tagged after @, page first, with names and teams", () => {
    render(<Harness />);
    type("Thanks @j");
    expect(box().getAttribute("aria-expanded")).toBe("true");
    const options = screen.getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["CLChoreo LabsCompany page", "JPJane PereraPlatform"]);
    expect(h.asked).toContain("j");
  });

  it("picks with the keyboard and stores a token while showing the name", () => {
    render(<Harness />);
    type("Thanks @j");
    fireEvent.keyDown(box(), { key: "ArrowDown" });
    expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(seen.latest).toBe(`Thanks ${mentionToken({ label: "Jane Perera", ref: "person:e1" })} `);
    expect(box().value).toBe("Thanks Jane Perera ");
    expect(screen.getByText("Tagged 1/5")).toBeTruthy();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("closes on Escape and picks with the mouse", () => {
    render(<Harness />);
    type("@c");
    fireEvent.keyDown(box(), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    type("@ch");
    fireEvent.click(screen.getByText("Choreo Labs"));
    expect(seen.latest).toBe(`${mentionToken({ label: "Choreo Labs", ref: "org" })} `);
  });

  it("says when nobody matches", () => {
    h.data = [];
    render(<Harness />);
    type("@zz");
    expect(screen.getByText("No colleagues match. Only colleagues who allow tagging appear.")).toBeTruthy();
  });

  it("removes the whole tag on Backspace and untags from the chip", () => {
    const tag = mentionToken({ label: "Jane Perera", ref: "person:e1" });
    const first = render(<Harness initial={`Hi ${tag}`} />);
    act(() => {
      fireEvent.change(box(), { target: { value: "Hi Jane Perer" } });
    });
    expect(seen.latest).toBe("Hi ");
    first.unmount();
    render(<Harness initial={`Hi ${tag}`} />);
    fireEvent.click(screen.getByLabelText("Untag Jane Perera"));
    expect(seen.latest).toBe("Hi Jane Perera");
  });

  it("follows the limit it is given (mention.max_per_post)", () => {
    const two = Array.from({ length: 2 }, (_, i) => mentionToken({ label: `P${i}`, ref: `person:e${i}` })).join(" ");
    render(<Harness initial={two} maxTags={2} />);
    expect(screen.getByText("Tagged 2/2")).toBeTruthy();
    type(`${box().value} @j`);
    expect(screen.getByText("You can tag up to 2 people or pages in one post.")).toBeTruthy();
    expect(screen.queryByRole("option")).toBeNull();
  });

  it("lets more people be tagged when the limit is raised", () => {
    const five = Array.from({ length: 5 }, (_, i) => mentionToken({ label: `P${i}`, ref: `person:e${i}` })).join(" ");
    render(<Harness initial={five} maxTags={10} />);
    expect(screen.getByText("Tagged 5/10")).toBeTruthy();
  });

  it("stops offering people at 5 tags", () => {
    const five = Array.from({ length: 5 }, (_, i) => mentionToken({ label: `P${i}`, ref: `person:e${i}` })).join(" ");
    render(<Harness initial={five} />);
    type(`${box().value} @j`);
    expect(screen.getByText("You can tag up to 5 people or pages in one post.")).toBeTruthy();
    expect(screen.queryByRole("option")).toBeNull();
  });

  it("moves up with wrap-around, picks with Tab, and points aria-activedescendant at the selected option", () => {
    render(<Harness />);
    type("Thanks @j");
    const options = () => screen.getAllByRole("option");
    expect(box().getAttribute("aria-activedescendant")).toBe(options()[0].id);
    fireEvent.keyDown(box(), { key: "ArrowUp" });
    expect(options()[1].getAttribute("aria-selected")).toBe("true");
    expect(box().getAttribute("aria-activedescendant")).toBe(options()[1].id);
    fireEvent.keyDown(box(), { key: "ArrowDown" });
    expect(box().getAttribute("aria-activedescendant")).toBe(options()[0].id);
    fireEvent.keyDown(box(), { key: "Tab" });
    expect(seen.latest).toBe(`Thanks ${mentionToken({ label: "Choreo Labs", ref: "org" })} `);
  });

  it("leaves Enter to the IME while it is composing", () => {
    render(<Harness />);
    type("@j");
    fireEvent.keyDown(box(), { key: "Enter", isComposing: true });
    fireEvent.keyDown(box(), { key: "Enter", keyCode: 229 });
    fireEvent.compositionStart(box());
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(seen.latest).toBe("@j");
    fireEvent.compositionEnd(box());
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(seen.latest).toBe(`${mentionToken({ label: "Choreo Labs", ref: "org" })} `);
  });

  it("says Searching and picks nobody until the suggestions match the query on screen", () => {
    h.settled = "j";
    render(<Harness />);
    type("@ja");
    expect(screen.queryByRole("option")).toBeNull();
    expect(screen.getByText("Searching…")).toBeTruthy();
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(seen.latest).toBe("@ja");
    expect(box().getAttribute("aria-expanded")).toBe("false");
    expect(box().getAttribute("aria-controls")).toBeNull();
  });

  it("points aria-controls only at a rendered listbox, not at the limit or empty lines", () => {
    h.data = [];
    render(<Harness />);
    type("@zz");
    expect(box().getAttribute("aria-expanded")).toBe("false");
    expect(box().getAttribute("aria-controls")).toBeNull();
  });

  it("tells a failed lookup apart from nobody matching, with a retry", () => {
    h.error = true;
    render(<Harness />);
    type("@j");
    expect(screen.getByRole("alert").textContent).toBe(MENTION_LOOKUP_FAILED);
    expect(screen.queryByText(/No colleagues match/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(h.refetch).toHaveBeenCalledTimes(1);
  });

  it("closes the suggestions when the box loses focus", () => {
    render(<Harness />);
    type("@j");
    expect(screen.getByRole("listbox")).toBeTruthy();
    fireEvent.blur(box());
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("refuses a name that doesn't fit, leaving the draft as it was", () => {
    render(<Harness maxLength={12} />);
    type("Hi there @j");
    fireEvent.keyDown(box(), { key: "ArrowDown" });
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(seen.latest).toBe("Hi there @j");
    expect(box().value).toBe("Hi there @j");
    expect(screen.getByRole("alert").textContent).toBe(MENTION_NO_ROOM);
  });

  it("keeps the post field required for assistive technology", () => {
    render(<Harness required />);
    expect(box().required).toBe(true);
    expect(box().getAttribute("aria-required")).toBe("true");
  });

  it("keeps pasted tag syntax as plain text", () => {
    render(<Harness />);
    const pasted = Array.from({ length: 6 }, (_, i) => mentionToken({ label: `P${i}`, ref: `person:e${i}` })).join(" ");
    type(pasted);
    expect(seen.latest).toBe("P0 P1 P2 P3 P4 P5");
    expect(screen.queryByText(/Tagged/)).toBeNull();
  });

  it("tells the writer tagged people are notified", () => {
    render(<Harness />);
    expect(screen.getByText(/People you tag are notified on LinkedIn\./)).toBeTruthy();
  });
});
