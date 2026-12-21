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

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FlightDeckContent, FlightDeckCustomButton } from "../api/flightDeckTypes";

// Stand-ins for the data hooks: they pull Asgardeo in, which does not resolve under vitest's ESM loader.
const mocks = vi.hoisted(() => ({ buttons: { data: [] as unknown[] } }));
vi.mock("../api/useContentButtons", () => ({ useContentButtons: () => mocks.buttons }));

import ContentCard from "./ContentCard";

beforeEach(() => {
  mocks.buttons = { data: [] };
});

const base = { contentId: 5, contentLink: "https://docs.google.com/presentation/d/abc123/edit", contentType: "slides", contentSubtype: null, description: "Deck", likesCount: 0, commentCount: 0, createdOn: "2026-01-01 00:00:00.000000", thumbnail: null } as unknown as FlightDeckContent;

const onOpen = vi.fn();
const show = (over: Partial<FlightDeckContent>, deck?: boolean) => {
  onOpen.mockReset();
  return render(<ContentCard deck={deck} item={{ ...base, ...over }} pinned={false} onOpen={onOpen} onTogglePin={vi.fn()} onToggleLike={vi.fn()} />);
};

describe("a card's cover", () => {
  it("shows the document itself when no picture was chosen", () => {
    const { container } = show({});
    expect(container.querySelector("iframe")?.getAttribute("src")).toBe("https://docs.google.com/presentation/d/abc123/embed");
  });

  it("shows the picture address that was given, not the document", () => {
    const { container } = show({ thumbnail: "https://x.com/a.png" });
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://x.com/a.png");
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("shows a chosen flight picture, not the document", () => {
    const { container } = show({ thumbnail: "scene:radar" });
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("img[src='https://x.com/a.png']")).toBeNull();
    expect(screen.getByRole("button", { name: "View Deck" })).toBeInTheDocument();
  });

  it("shows a flight picture when the item can't be framed", () => {
    const { container } = show({ contentType: "lms", contentLink: "https://lms.example.com/c/1" });
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("shows a video live, with its own play button", () => {
    const { container } = show({ contentType: "youtube", contentLink: "https://youtu.be/abcdefghijk" });
    expect(container.querySelector("iframe")?.getAttribute("src")).toBe("https://www.youtube.com/embed/abcdefghijk");
  });

  it("puts a video's play button in the middle, but in the corner over the Choreo Labs picture so its logo stays visible", () => {
    const playBox = (c: HTMLElement) => getComputedStyle(c.querySelector("button svg")!.parentElement as Element);
    const plain = show({ contentType: "external", contentSubtype: "video", contentLink: "https://example.com/v.mp4", thumbnail: "scene:cockpit" });
    expect(playBox(plain.container).left).toBe("50%");
    plain.unmount();
    const choreo = show({ contentType: "external", contentSubtype: "video", contentLink: "https://example.com/v.mp4", thumbnail: "scene:choreo" });
    expect(playBox(choreo.container).left).toBe("14px");
    expect(playBox(choreo.container).bottom).toBe("14px");
  });
});

describe("what else a card shows", () => {
  const button = (id: number, over: Partial<FlightDeckCustomButton> = {}): FlightDeckCustomButton => ({ id, contentId: "5", label: `Button ${id}`, icon: "none", action: "link", actionValue: `https://example.com/${id}`, isVisible: true, order: id, ...over });

  it("shows when it was added, under the title", () => {
    show({ createdOn: "2026-08-22 09:30:00.123456" });
    expect(screen.getByText("22 Aug 2026")).toBeInTheDocument();
  });

  it("shows nothing extra for a content with no note, no more tags and no buttons", () => {
    show({ note: undefined, tags: ["Only"] });
    expect(screen.queryByTestId("card-note")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Buttons" })).not.toBeInTheDocument();
    expect(screen.queryByText("Read more")).not.toBeInTheDocument();
  });

  it("shows a short plain note in full", () => {
    show({ note: "A short note" });
    expect(screen.getByTestId("card-note")).toHaveTextContent("A short note");
    expect(screen.queryByText("Read more")).not.toBeInTheDocument();
  });

  it("offers 'Read more' for a long note, which opens the details", async () => {
    const user = userEvent.setup();
    show({ note: "word ".repeat(40) });
    await user.click(screen.getByRole("button", { name: "Read more" }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("shows a rich-text note with its formatting, and nothing unsafe in it", () => {
    show({ note: "Read this", customContentTheme: { note: { richText: true, htmlContent: '<p>Read <strong>this</strong></p><script>window.__ran = true</script><img src=x onerror="window.__ran = true">' } } });
    const note = screen.getByTestId("card-note");
    expect(within(note).getByText("this").tagName).toBe("STRONG");
    expect(note.querySelector("script, img")).toBeNull();
    expect((window as unknown as { __ran?: boolean }).__ran).toBeUndefined();
  });

  it("uses the plain note when the rich text is empty", () => {
    show({ note: "Plain words", customContentTheme: { note: { richText: true, htmlContent: "<p><br></p>" } } });
    expect(screen.getByTestId("card-note")).toHaveTextContent("Plain words");
  });

  it("shows every tag on a deck card (which is the default), shortened to 12 characters", () => {
    show({ tags: ["APIM", "Banking", "A very long tag name", " "] });
    expect(screen.getByText("APIM")).toBeInTheDocument();
    expect(screen.getByText("Banking")).toBeInTheDocument();
    expect(screen.getByTitle("A very long tag name")).toHaveTextContent("A very long …");
    expect(screen.queryByText(" ")).not.toBeInTheDocument();
  });

  it("shows a plain card's first tag on its cover, and only the rest below", () => {
    show({ tags: ["APIM", "Banking"] }, false);
    expect(screen.getByText("Banking")).toBeInTheDocument();
    expect(screen.getAllByText("APIM")).toHaveLength(1);
  });

  it("shows the content's visible buttons, which open their address", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    mocks.buttons = { data: [button(1), button(2, { isVisible: false })] };
    show({});
    const group = screen.getByRole("group", { name: "Buttons" });
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual(["Button 1"]);
    await user.click(within(group).getByRole("button", { name: "Button 1" }));
    expect(open).toHaveBeenCalledWith("https://example.com/1", "_blank", "noopener,noreferrer");
    expect(onOpen).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("puts the buttons last, after the title, the date, the note and the tags", () => {
    mocks.buttons = { data: [button(1)] };
    show({ description: "Pricing guide", note: "A short note", tags: ["Main", "Extra"] });
    const group = screen.getByRole("group", { name: "Buttons" });
    for (const text of ["Pricing guide", "A short note", "Extra"]) {
      expect(screen.getByText(text).compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});

describe("a retired content, which only admins are sent", () => {
  it("is marked as retired on its card, so an admin can tell", () => {
    show({ isVisible: false });
    expect(screen.getByText("Retired")).toBeInTheDocument();
  });

  it("is not marked when it is shown to people, or when nothing says either way", () => {
    const { unmount } = show({ isVisible: true });
    expect(screen.queryByText("Retired")).not.toBeInTheDocument();
    unmount();
    show({});
    expect(screen.queryByText("Retired")).not.toBeInTheDocument();
  });
});

