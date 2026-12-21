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


import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FlightDeckSection } from "../api/flightDeckTypes";

vi.mock("../api/useContentActions", () => ({ useContentActions: () => ({}) }));
vi.mock("../api/useFlightDeckHome", () => ({ usePinnedIds: () => ({ data: [] }), BOARD_PAGE_SIZE: 12 }));
const mocks = vi.hoisted(() => ({ contents: {} as Record<string, unknown>, fetchNextPage: vi.fn(), refetch: vi.fn() }));
vi.mock("../api/useFlightDeckPages", () => ({ useSectionContents: () => mocks.contents }));
vi.mock("./ContentCard", () => ({ default: () => null }));

import PageSection from "./PageSection";

const banner = (imageUrl: string): FlightDeckSection => ({ sectionId: 1, title: "Banner", sectionType: "image", sectionOrder: 1, imageUrl });
const renderBanner = (imageUrl: string) => <PageSection section={banner(imageUrl)} onOpen={vi.fn()} onProblem={vi.fn()} />;
const picture = (container: HTMLElement) => container.querySelector("img");
const sectionOfCards = (over: Record<string, unknown>) => ({ data: { pages: [{ items: [{ contentId: 1, description: "Deck" }], hasMore: false }] }, isPending: false, isError: false, isFetchNextPageError: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: mocks.fetchNextPage, refetch: mocks.refetch, ...over });

beforeEach(() => {
  mocks.contents = { data: undefined, isPending: true, isError: false };
  mocks.fetchNextPage.mockReset();
  mocks.refetch.mockReset();
});

describe("a banner whose picture fails", () => {
  it("hides the picture that failed, and shows a replacement picture when the section gets one", () => {
    const { container, rerender } = render(renderBanner("https://example.com/old.jpg"));
    expect(picture(container)?.getAttribute("src")).toBe("https://example.com/old.jpg");
    fireEvent.error(picture(container) as HTMLImageElement);
    expect(picture(container)).toBeNull();
    rerender(renderBanner("https://example.com/new.jpg"));
    expect(picture(container)?.getAttribute("src")).toBe("https://example.com/new.jpg");
  });

  it("keeps a failed picture hidden when the same address comes back", () => {
    const { container, rerender } = render(renderBanner("https://example.com/old.jpg"));
    fireEvent.error(picture(container) as HTMLImageElement);
    rerender(renderBanner("https://example.com/old.jpg"));
    expect(picture(container)).toBeNull();
  });
});

describe("a section of contents whose list couldn't be loaded in full", () => {
  const contentsSection = (): FlightDeckSection => ({ sectionId: 2, title: "Decks", sectionType: "section", sectionOrder: 2 });
  const show = () => render(<PageSection section={contentsSection()} onOpen={vi.fn()} onProblem={vi.fn()} />);

  it("asks for the next page again when that is what failed", async () => {
    mocks.contents = sectionOfCards({ isError: true, isFetchNextPageError: true, hasNextPage: true });
    show();
    expect(screen.getByText("Couldn't load more.")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.fetchNextPage).toHaveBeenCalledTimes(1);
    expect(mocks.refetch).not.toHaveBeenCalled();
  });

  it("refreshes the loaded pages when a refresh is what failed, even with no next page", async () => {
    mocks.contents = sectionOfCards({ isError: true, isRefetchError: true, hasNextPage: false });
    show();
    expect(screen.getByText("Couldn't refresh this list.")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    expect(mocks.fetchNextPage).not.toHaveBeenCalled();
  });
});

describe("a banner whose picture is cropped", () => {
  type Crop = { x: number; y: number; width: number; height: number };
  const withCrop = (crop?: Crop): FlightDeckSection => ({ sectionId: 3, title: "Banner", sectionType: "image", sectionOrder: 3, imageUrl: "https://example.com/a.jpg", customSectionTheme: crop ? { cropSizing: crop } : null });
  const view = (section: FlightDeckSection) => <PageSection section={section} onOpen={vi.fn()} onProblem={vi.fn()} />;
  const load = (container: HTMLElement, width: number, height: number) => {
    const img = picture(container) as HTMLImageElement;
    Object.defineProperty(img, "naturalWidth", { value: width, configurable: true });
    Object.defineProperty(img, "naturalHeight", { value: height, configurable: true });
    fireEvent.load(img);
    return img;
  };

  it("shows the picture itself, the original address, cut by the layout to exactly the cropped part", () => {
    const { container } = render(view(withCrop({ x: 200, y: 100, width: 600, height: 150 })));
    const img = load(container, 1200, 800);
    expect(img.getAttribute("src")).toBe("https://example.com/a.jpg");
    expect(img.style.width).toBe("200%");
    expect(img.style.left).toBe("-33.33333333333333%");
    expect(img.style.top).toBe("-66.66666666666666%");
    expect(img.style.visibility).toBe("visible");
  });

  it("keeps the picture out of sight until its size is known, so the uncropped picture never shows for a moment", () => {
    const { container } = render(view(withCrop({ x: 0, y: 0, width: 600, height: 150 })));
    expect((picture(container) as HTMLImageElement).style.visibility).toBe("hidden");
  });

  it("shows the whole picture when there is no crop, and when the crop does not fit the picture", () => {
    const { container, rerender } = render(view(withCrop()));
    const img = load(container, 1200, 800);
    expect(img.style.position).toBe("");
    rerender(view(withCrop({ x: 1000, y: 0, width: 600, height: 150 })));
    expect((picture(container) as HTMLImageElement).style.position).toBe("");
  });

  it("shows the whole picture when the picture's own size is unknown (a picture with no size of its own)", () => {
    const { container } = render(view(withCrop({ x: 0, y: 0, width: 600, height: 150 })));
    load(container, 0, 0);
    // The picture leaves the cropping frame, so it is a new element.
    const img = picture(container) as HTMLImageElement;
    expect(img.style.visibility).toBe("");
    expect(img.style.position).toBe("");
  });

  it("follows a new crop, and the whole picture again when the crop is taken away", () => {
    const { container, rerender } = render(view(withCrop({ x: 0, y: 0, width: 600, height: 150 })));
    load(container, 1200, 800);
    expect((picture(container) as HTMLImageElement).style.width).toBe("200%");
    rerender(view(withCrop({ x: 0, y: 0, width: 400, height: 100 })));
    expect((picture(container) as HTMLImageElement).style.width).toBe("300%");
    rerender(view(withCrop()));
    expect((picture(container) as HTMLImageElement).style.position).toBe("");
  });
});


describe("a section with a rich title and description", () => {
  const rich = (over: Record<string, unknown> = {}): FlightDeckSection => ({
    sectionId: 7,
    title: "Big news",
    description: "Read all about it",
    sectionType: "section",
    sectionOrder: 1,
    customSectionTheme: { title: { richText: true, htmlContent: '<p><strong>Big</strong> <em class="ql-font-serif">news</em></p>' }, description: { richText: true, htmlContent: '<h3>Read</h3><p class="ql-align-center">all about it</p>' } },
    ...over,
  });
  const show = (section: FlightDeckSection) => render(<PageSection section={section} onOpen={vi.fn()} onProblem={vi.fn()} />);

  it("shows the formatting the admin gave the words", () => {
    show(rich());
    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading.querySelector("strong")?.textContent).toBe("Big");
    expect(heading.querySelector("em")?.className).toBe("ql-font-serif");
    expect(heading).toHaveTextContent("Big news");
    expect(document.querySelector("h3")?.textContent).toBe("Read");
    expect(document.querySelector(".ql-align-center")?.textContent).toBe("all about it");
  });

  it("shows the plain words when the section has no rich text, as before", () => {
    show(rich({ customSectionTheme: { title: { fontSize: 30 } } }));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Big news");
    expect(screen.queryByTestId("rich-html")).not.toBeInTheDocument();
    expect(screen.getByText("Read all about it")).toBeInTheDocument();
  });

  it("never shows anything unsafe that was stored with it", () => {
    show(rich({ customSectionTheme: { title: { richText: true, htmlContent: '<p>Safe</p><img src=x onerror="alert(1)"><script>alert(1)</script>' } } }));
    expect(screen.getByRole("heading", { level: 2 }).innerHTML).not.toMatch(/script|onerror|<img/i);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Safe");
  });

  it("keeps block text out of a real heading or paragraph, which is not valid, and still announces the title as a level 2 heading", () => {
    show(rich());
    expect(document.querySelector("h2")).toBeNull();
    expect(document.querySelector("p p, p h3")).toBeNull();
    expect(screen.getByRole("heading", { level: 2 })).toHaveAttribute("aria-level", "2");
  });

  it("shows it on a banner too", () => {
    show(rich({ sectionType: "image", imageUrl: "https://example.com/a.jpg" }));
    expect(screen.getByRole("heading", { level: 2 }).querySelector("strong")?.textContent).toBe("Big");
  });

  it("keeps a clickable banner's own link as its only link: links inside its title and description show as plain words", () => {
    const links = { title: { richText: true, htmlContent: '<p>Go <a href="https://other.example.com/t">here</a></p>' }, description: { richText: true, htmlContent: '<p>See <a href="https://other.example.com/d">this</a></p>' } };
    const { container, unmount } = show(rich({ sectionType: "image", imageUrl: "https://example.com/a.jpg", redirectUrl: "https://example.com/go", customSectionTheme: links }));
    const anchors = Array.from(container.querySelectorAll("a"));
    expect(anchors.map((a) => a.getAttribute("href"))).toEqual(["https://example.com/go"]);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Go here");
    expect(container).toHaveTextContent("See this");
    unmount();
    const plain = show(rich({ sectionType: "image", imageUrl: "https://example.com/a.jpg", customSectionTheme: links }));
    expect(plain.container.querySelectorAll("a")).toHaveLength(2);
  });
});
