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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpError } from "@api/http";
import type { FlightDeckRoute, FlightDeckSection } from "../api/flightDeckTypes";

vi.setConfig({ testTimeout: 20_000 });

/** Writes words into one of the rich text editors of the dialog, as the editor sees them typed. */
async function writeIn(dialog: HTMLElement, name: RegExp, html: string) {
  const box = within(dialog).getByRole("textbox", { name });
  await act(async () => {
    box.innerHTML = html;
    await new Promise((r) => setTimeout(r, 40));
  });
}

// Dragging can't run in the test browser (no layout), so a drop is made by calling the drag library's handler.
const drag = vi.hoisted(() => ({ end: null as null | ((event: { active: { id: number }; over: { id: number } | null }) => void) }));
vi.mock("@dnd-kit/core", async (original) => ({
  ...(await original<typeof import("@dnd-kit/core")>()),
  DndContext: ({ children, onDragEnd }: { children: React.ReactNode; onDragEnd: typeof drag.end }) => {
    drag.end = onDragEnd;
    return <>{children}</>;
  },
}));
vi.mock("@dnd-kit/sortable", async (original) => ({
  ...(await original<typeof import("@dnd-kit/sortable")>()),
  SortableContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useSortable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => undefined, transform: null, transition: undefined, isDragging: false }),
}));
const drop = async (active: number, over: number) => {
  await act(async () => {
    await drag.end?.({ active: { id: active }, over: { id: over } });
  });
};

// Mocked: the Asgardeo package does not resolve under vitest's ESM loader.
const usage = vi.hoisted(() => ({ now: { isPending: false, isError: false, data: [] as string[] } }));
vi.mock("./useHomeUsage", () => ({ useHomeUsage: () => usage.now }));
const mocks = vi.hoisted(() => ({
  routes: {} as Record<string, unknown>,
  sections: {} as Record<string, unknown>,
  details: {} as Record<string, unknown>,
  contents: {} as Record<string, unknown>,
  contentsFor: vi.fn(),
  updateContent: vi.fn(),
  pathAsked: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  remove: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock("../api/useFlightDeckPages", () => ({
  useRoutes: () => mocks.routes,
  usePageDetails: () => mocks.details,
  useAllSectionContents: (id: number | null) => {
    mocks.contentsFor(id);
    return mocks.contents;
  },
  usePageSections: (path: string | null) => {
    mocks.pathAsked(path);
    return mocks.sections;
  },
}));
vi.mock("./useAdminContent", () => ({ useUpdateContent: () => ({ mutateAsync: mocks.updateContent, isPending: false }) }));
vi.mock("./useStructureAdmin", () => ({
  useCreateSection: () => ({ mutateAsync: mocks.create, isPending: false }),
  useUpdateSection: () => ({ mutateAsync: mocks.update, isPending: false }),
  useDeleteSection: () => ({ mutateAsync: mocks.remove, isPending: false }),
}));

import SectionsAdminTab from "./SectionsAdminTab";

const r = (routeId: number, path: string, menuItem: string, children: FlightDeckRoute[] = []): FlightDeckRoute => ({ routeId, path, menuItem, routeOrder: routeId, children, isRouteVisible: true });
const section = (sectionId: number, title: string, over: Partial<FlightDeckSection> = {}): FlightDeckSection => ({ sectionId, title, sectionType: "section", sectionOrder: sectionId, ...over });
const q = (over: Record<string, unknown>) => ({ data: undefined, isPending: false, isError: false, refetch: mocks.refetch, ...over });

const onMessage = vi.fn();
const renderTab = () => render(<SectionsAdminTab onMessage={onMessage} />);
const pick = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole("combobox", { name: "Area" }));
  await user.click(within(screen.getByRole("listbox")).getByRole("option", { name }));
};
const openPage = async () => {
  const user = userEvent.setup();
  renderTab();
  await pick(user, "Products");
  return user;
};

beforeEach(() => {
  usage.now = { isPending: false, isError: false, data: [] as string[] };
  mocks.routes = q({ data: [r(3, "/products", "Products", [r(4, "/products/api", "API Platform")]), r(2, "/essential", "Essential")] });
  mocks.sections = q({ data: [section(9, "Decks", { description: "Slide decks" }), section(10, "Banner", { sectionType: "image", imageUrl: "https://x.com/a.png", redirectUrl: "https://x.com" })] });
  mocks.details = q({ data: { title: "Products", routeContents: [] } });
  mocks.contents = q({ data: [] });
  [mocks.pathAsked, mocks.create, mocks.update, mocks.remove, mocks.refetch, mocks.contentsFor, mocks.updateContent, onMessage].forEach((m) => m.mockReset());
  mocks.updateContent.mockResolvedValue(undefined);
  mocks.create.mockResolvedValue(undefined);
  mocks.update.mockResolvedValue(undefined);
  mocks.remove.mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("choosing a page", () => {
  it("says the pages couldn't load, with a Retry, instead of asking for a page; and waits while they load", async () => {
    const user = userEvent.setup();
    mocks.routes = q({ data: undefined, isError: true });
    const { unmount } = renderTab();
    expect(screen.getByText("Couldn't load the pages.")).toBeInTheDocument();
    expect(screen.queryByText("Choose a page to manage its sections.")).not.toBeInTheDocument();
    mocks.refetch.mockClear();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    unmount();
    mocks.routes = q({ data: undefined, isPending: true });
    renderTab();
    expect(screen.getByLabelText("Loading the pages")).toBeInTheDocument();
    expect(screen.queryByText("That page is no longer there.")).not.toBeInTheDocument();
  });

  it("asks for a page first, and asks for no sections until there is one", () => {
    renderTab();
    expect(screen.getByText("Choose a page to manage its sections.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add section" })).toBeDisabled();
    expect(mocks.pathAsked).toHaveBeenLastCalledWith(null);
  });

  it("lists the sections of the page that was chosen, any page of the tree", async () => {
    const user = userEvent.setup();
    renderTab();
    await pick(user, "Products");
    await user.click(screen.getByRole("combobox", { name: "Pages under the area" }));
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: "API Platform" }));
    expect(mocks.pathAsked).toHaveBeenLastCalledWith("/products/api");
    expect(screen.getByRole("table", { name: "Sections" })).toBeInTheDocument();
    expect(screen.getByText("Decks")).toBeInTheDocument();
    expect(screen.getByText("Contents")).toBeInTheDocument();
    expect(screen.getByText("Image banner")).toBeInTheDocument();
    expect(screen.getByText("https://x.com")).toBeInTheDocument();
  });

  it("shows loading, an error with a retry, and an empty state", async () => {
    const user = userEvent.setup();
    mocks.sections = q({ isPending: true });
    const first = renderTab();
    await pick(user, "Products");
    expect(screen.getByLabelText("Loading the sections")).toBeInTheDocument();
    first.unmount();
    mocks.sections = q({ isError: true });
    const second = renderTab();
    await pick(user, "Products");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
    second.unmount();
    mocks.sections = q({ data: [] });
    renderTab();
    await pick(user, "Products");
    expect(screen.getByText("This page has no sections yet.")).toBeInTheDocument();
  });
});

describe("adding a section", () => {
  it("adds a section of contents to the chosen page", async () => {
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Add section" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/on the page “Products”/i)).toBeInTheDocument();
    await writeIn(dialog, /^title/i, "<p>Playbooks</p>");
    await user.click(within(dialog).getByRole("button", { name: "Add section" }));
    expect(mocks.create).toHaveBeenCalledWith({ routeId: 3, sectionType: "section", title: "Playbooks" });
    expect(onMessage).toHaveBeenCalledWith("Section added.", "success");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("lets the title be styled, and sends the style with the section", async () => {
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Add section" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("group", { name: "Description style" })).toBeInTheDocument();
    await writeIn(dialog, /^title/i, "<p>Playbooks</p>");
    await user.click(within(dialog).getByRole("button", { name: "Bold Title style" }));
    await user.click(within(dialog).getByRole("button", { name: "Add section" }));
    expect(mocks.create).toHaveBeenCalledWith({ routeId: 3, sectionType: "section", title: "Playbooks", customSectionTheme: { title: { fontWeight: "bolder" } } });
  });

  it("sends words the admin formatted as rich text, with the plain words beside them", async () => {
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Add section" }));
    const dialog = screen.getByRole("dialog");
    await writeIn(dialog, /^title/i, "<h2>Big</h2><p><strong>Playbooks</strong></p>");
    await writeIn(dialog, /^description/i, '<p class="ql-align-center">Read <em>all</em> of it</p>');
    await user.click(within(dialog).getByRole("button", { name: "Add section" }));
    expect(mocks.create).toHaveBeenCalledTimes(1);
    const sent = mocks.create.mock.calls[0][0] as { title: string; description: string; customSectionTheme: { title: { richText: boolean; htmlContent: string }; description: { richText: boolean; htmlContent: string } } };
    expect(sent.title).toBe("Big Playbooks");
    expect(sent.description).toBe("Read all of it");
    expect(sent.customSectionTheme.title).toMatchObject({ richText: true, htmlContent: expect.stringContaining("<strong>Playbooks</strong>") });
    expect(sent.customSectionTheme.description).toMatchObject({ richText: true, htmlContent: expect.stringContaining("ql-align-center") });
  });

  it("sends words typed plainly as plain words, with no rich text stored", async () => {
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Add section" }));
    const dialog = screen.getByRole("dialog");
    await writeIn(dialog, /^title/i, "<p>Playbooks</p>");
    await writeIn(dialog, /^description/i, "<p>Plain description</p>");
    await user.click(within(dialog).getByRole("button", { name: "Add section" }));
    expect(mocks.create).toHaveBeenCalledWith({ routeId: 3, sectionType: "section", title: "Playbooks", description: "Plain description" });
  });

  it("offers to crop a banner's picture once it has an image link", async () => {
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Add section" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("combobox", { name: /^kind/i }));
    await user.click(screen.getByRole("option", { name: "Image banner" }));
    expect(within(dialog).queryByText("Image preview & crop")).not.toBeInTheDocument();
    await user.type(within(dialog).getByRole("textbox", { name: /image link/i }), "https://cdn.example.com/a.png");
    expect(within(dialog).getByText("Image preview & crop")).toBeInTheDocument();
    expect(within(dialog).getByRole("slider", { name: "Zoom the picture" })).toBeInTheDocument();
  });

  it("adds an image banner, which needs its image", async () => {
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Add section" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("combobox", { name: "Kind" }));
    await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: "Image banner" }));
    await user.click(within(dialog).getByRole("button", { name: "Add section" }));
    expect(within(dialog).getByText("Add the image link.")).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
    await user.type(within(dialog).getByRole("textbox", { name: /image link/i }), "https://x.com/banner.png");
    await user.click(within(dialog).getByRole("button", { name: "Add section" }));
    expect(mocks.create).toHaveBeenCalledWith({ routeId: 3, sectionType: "image", title: "", imageUrl: "https://x.com/banner.png" });
  });

  it("refuses a title under 4 letters, and a link that isn't https", async () => {
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Add section" }));
    const dialog = screen.getByRole("dialog");
    await writeIn(dialog, /^title/i, "<p>abc</p>");
    await user.type(within(dialog).getByRole("textbox", { name: /link it leads to/i }), "http://x.com");
    await user.click(within(dialog).getByRole("button", { name: "Add section" }));
    expect(within(dialog).getByText(/at least 4 letters/)).toBeInTheDocument();
    expect(within(dialog).getByText("A link must start with https://")).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("stays open and shows the backend's reason when it refuses", async () => {
    mocks.create.mockRejectedValueOnce(new HttpError("u", 400, JSON.stringify({ message: "Bad link" })));
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Add section" }));
    const dialog = screen.getByRole("dialog");
    await writeIn(dialog, /^title/i, "<p>Playbooks</p>");
    await user.click(within(dialog).getByRole("button", { name: "Add section" }));
    expect(await within(dialog).findByText("Bad link")).toBeInTheDocument();
  });
});

describe("a section that already exists", () => {
  async function addDuplicate(body: string) {
    mocks.create.mockRejectedValueOnce(new HttpError("u", 409, body));
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Add section" }));
    const dialog = screen.getByRole("dialog");
    await writeIn(dialog, /^title/i, "<p>Playbooks</p>");
    await user.click(within(dialog).getByRole("button", { name: "Add section" }));
    return dialog;
  }

  it("says the page already has a section with that title, when the backend gave no words", async () => {
    const dialog = await addDuplicate("");
    expect(await within(dialog).findByText("This page already has a section with that title.")).toBeInTheDocument();
    expect(within(dialog).queryByText(/Couldn't add the section/)).not.toBeInTheDocument();
  });

  it("says the same when the backend did give its own words", async () => {
    const dialog = await addDuplicate(JSON.stringify("Section already exists in this page."));
    expect(await within(dialog).findByText("This page already has a section with that title.")).toBeInTheDocument();
  });
});

describe("editing a section", () => {
  const openEdit = async (name = "Decks") => {
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: `Edit ${name}` }));
    return { user, dialog: screen.getByRole("dialog") };
  };

  it("shows the section, with nothing to save until something changes", async () => {
    const { dialog } = await openEdit();
    expect(within(dialog).getByRole("textbox", { name: /^title/i })).toHaveTextContent("Decks");
    expect(within(dialog).getByRole("textbox", { name: /description/i })).toHaveTextContent("Slide decks");
    expect(within(dialog).getByText("Nothing has changed yet.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("saves only the title it changed", async () => {
    const { user, dialog } = await openEdit();
    await writeIn(dialog, /^title/i, "<p>Playbooks</p>");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(mocks.update).toHaveBeenCalledWith({ sectionId: 9, payload: { title: "Playbooks" } });
    expect(onMessage).toHaveBeenCalledWith("Changes saved.", "success");
  });

  it("opens a section written with rich text showing its formatting, and saves nothing until something changes", async () => {
    mocks.sections = q({ data: [section(12, "Big news", { description: "Read on", customSectionTheme: { title: { richText: true, htmlContent: "<h2>Big</h2><p><strong>news</strong></p>" } } })] });
    const { dialog } = await openEdit("Big news");
    const title = within(dialog).getByRole("textbox", { name: /^title/i });
    expect(title.querySelector("h2")?.textContent).toBe("Big");
    expect(title.querySelector("strong")?.textContent).toBe("news");
    expect(within(dialog).getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("takes the formatting off a section when its words are written plainly again", async () => {
    mocks.sections = q({ data: [section(12, "Big news", { customSectionTheme: { title: { fontSize: 30, richText: true, htmlContent: "<p><strong>Big</strong> news</p>" } } })] });
    const { user, dialog } = await openEdit("Big news");
    await writeIn(dialog, /^title/i, "<p>Big news</p>");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(mocks.update).toHaveBeenCalledWith({ sectionId: 12, payload: { customSectionTheme: { title: { fontSize: 30 } } } });
  });

  it("changes the formatting of a section that already has some, and keeps its other styling", async () => {
    mocks.sections = q({ data: [section(12, "Big news", { customSectionTheme: { title: { fontSize: 30, richText: true, htmlContent: "<p><strong>Big</strong> news</p>" } } })] });
    const { user, dialog } = await openEdit("Big news");
    await writeIn(dialog, /^title/i, "<p><em>Big</em> news</p>");
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(mocks.update).toHaveBeenCalledWith({ sectionId: 12, payload: { customSectionTheme: { title: { fontSize: 30, richText: true, htmlContent: expect.stringContaining("<em>Big</em>") } } } });
  });

  it("shows a banner's picture and where it leads", async () => {
    const { dialog } = await openEdit("Banner");
    expect(within(dialog).getByRole("textbox", { name: /image link/i })).toHaveValue("https://x.com/a.png");
    expect(within(dialog).getByRole("textbox", { name: /link it leads to/i })).toHaveValue("https://x.com");
  });

  it("keeps an older vertical section's kind, and asks for its tag", async () => {
    mocks.sections = q({ data: [section(11, "By tag", { sectionType: "vertical", tags: "APIM" })] });
    const { user, dialog } = await openEdit("By tag");
    expect(within(dialog).getByRole("combobox", { name: "Kind" })).toHaveTextContent("Vertical (by tag)");
    const tag = within(dialog).getByRole("textbox", { name: /^tag/i });
    expect(tag).toHaveValue("APIM");
    await user.clear(tag);
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(within(dialog).getByText("A vertical section needs its tag.")).toBeInTheDocument();
  });
});

describe("deleting a section", () => {
  it("waits for the check of what Home shows from the section before Delete can be used", async () => {
    usage.now = { isPending: true, isError: false, data: [] };
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Delete Decks" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" })).toBeDisabled();
  });

  it("lists the Home cards that go with it", async () => {
    usage.now = { isPending: false, isError: false, data: ["Card: Launch deck"] };
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Delete Decks" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("These will also be removed from Home:")).toBeInTheDocument();
    expect(within(dialog).getByText("Card: Launch deck")).toBeInTheDocument();
  });

  it("asks first, saying its contents go too, then deletes", async () => {
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Delete Decks" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/with every content in it/)).toBeInTheDocument();
    expect(mocks.remove).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(mocks.remove).toHaveBeenCalledWith({ sectionId: 9 });
    expect(onMessage).toHaveBeenCalledWith("Section deleted.", "success");
  });

  it("keeps the dialog and says why when it can't", async () => {
    mocks.remove.mockRejectedValueOnce(new Error("nope"));
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Delete Decks" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Couldn't delete it. Try again.")).toBeInTheDocument();
  });

  it("backs out", async () => {
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Delete Decks" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});

describe("putting sections, contents and links in order", () => {
  const content = (contentId: number, description: string) => ({ contentId, description, contentType: "slides", contentSubtype: null, contentLink: "https://x.com", likesCount: 0, commentCount: 0, createdOn: "" });

  it("reorders the page's sections, giving the top one the biggest number", async () => {
    mocks.sections = q({ data: [section(9, "Decks"), section(10, "Banner", { sectionType: "image" }), section(11, "Guides")] });
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Reorder sections" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);
    await drop(11, 9);
    expect(mocks.update).toHaveBeenCalledWith({ sectionId: 11, payload: { reorderSections: [{ sectionId: 11, sectionOrder: 2 }, { sectionId: 9, sectionOrder: 1 }, { sectionId: 10, sectionOrder: 0 }] } });
  });

  it("can't reorder one section, or before a page is chosen", async () => {
    renderTab();
    expect(screen.getByRole("button", { name: "Reorder sections" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reorder links" })).toBeDisabled();
    mocks.sections = q({ data: [section(9, "Decks")] });
    const user = userEvent.setup();
    await pick(user, "Products");
    expect(screen.getByRole("button", { name: "Reorder sections" })).toBeDisabled();
  });

  it("reorders the contents of a section, within that section", async () => {
    mocks.contents = q({ data: [content(21, "Deck A"), content(22, "Deck B"), content(23, "Deck C")] });
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Reorder the contents of Decks" }));
    expect(mocks.contentsFor).toHaveBeenLastCalledWith(9);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(3);
    await drop(21, 23);
    expect(mocks.updateContent).toHaveBeenCalledWith({ contentId: 21, payload: { reorderContents: [{ contentId: 22, contentOrder: 3 }, { contentId: 23, contentOrder: 2 }, { contentId: 21, contentOrder: 1 }], sectionId: 9 } });
  });

  it("offers no content reorder for an image banner", async () => {
    const user = await openPage();
    expect(screen.queryByRole("button", { name: "Reorder the contents of Banner" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reorder the contents of Decks" })).toBeInTheDocument();
    expect(user).toBeDefined();
  });

  it("waits for the contents, and offers a retry when they can't load", async () => {
    mocks.contents = q({ isPending: true });
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Reorder the contents of Decks" }));
    expect(screen.getByLabelText("Loading the contents")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Close" }));
    mocks.contents = q({ isError: true });
    await user.click(screen.getByRole("button", { name: "Reorder the contents of Decks" }));
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("reorders the links on the page itself, within that page", async () => {
    mocks.details = q({ data: { title: "Products", routeContents: [content(31, "Link A"), content(32, "Link B")] } });
    const user = await openPage();
    await user.click(screen.getByRole("button", { name: "Reorder links" }));
    await drop(32, 31);
    expect(mocks.updateContent).toHaveBeenCalledWith({ contentId: 32, payload: { reorderContents: [{ contentId: 32, contentOrder: 2 }, { contentId: 31, contentOrder: 1 }], routeId: 3 } });
  });
});
