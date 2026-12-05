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
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpError } from "@api/http";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => ({ sections: [] as Record<string, unknown>[], create: vi.fn() }));
const route = (routeId: number, path: string, menuItem: string) => ({ routeId, path, menuItem, routeOrder: routeId, children: [], isRouteVisible: true });
vi.mock("../api/useFlightDeckPages", () => ({
  useRoutes: () => ({ data: [{ ...route(1, "/channel-sales", "Channel Sales"), children: [route(3, "/channel-sales/partners", "Partner Program Guide")] }, route(2, "/kickoff", "Sales Kickoff 2026")], isPending: false, isError: false }),
  usePageSections: (path: string | null) => ({ data: path ? mocks.sections : undefined, isPending: false, isError: false }),
}));
vi.mock("../api/useLibrary", () => ({ useTags: () => ({ data: [], isPending: false }), useTrackSearch: () => vi.fn() }));
vi.mock("./useAdminContent", () => ({
  useCreateContent: () => ({ mutateAsync: mocks.create, isPending: false }),
  useUpdateContent: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useTranscriptLink: () => ({ data: undefined, isPending: false, isError: false }),
  useChange: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import ContentEditorDialog from "./ContentEditorDialog";

const section = (sectionId: number, title: string | null, sectionType = "section") => ({ sectionId, title, sectionType, sectionOrder: sectionId });

beforeEach(() => {
  mocks.sections = [];
  mocks.create.mockReset();
});

async function openSectionList() {
  const user = userEvent.setup();
  render(<ContentEditorDialog row={null} open onClose={vi.fn()} onDone={vi.fn()} />);
  await user.click(screen.getByRole("combobox", { name: /^Page/ }));
  await user.click(screen.getByRole("option", { name: "Channel Sales" }));
  await user.click(screen.getByRole("combobox", { name: /^Section/ }));
  return within(screen.getByRole("listbox"));
}

describe("the reused content box", () => {
  it("is offered for a new content, and is sent when ticked", async () => {
    mocks.sections = [section(321, "Decks")];
    const user = userEvent.setup();
    render(<ContentEditorDialog row={null} open onClose={vi.fn()} onDone={vi.fn()} />);
    await user.click(screen.getByRole("combobox", { name: /^Page/ }));
    await user.click(screen.getByRole("option", { name: "Channel Sales" }));
    await user.click(screen.getByRole("combobox", { name: /^Section/ }));
    await user.click(screen.getByRole("option", { name: "Decks" }));
    await user.type(screen.getByLabelText(/^Title/), "Enablement deck");
    await user.type(screen.getAllByLabelText(/^Link/)[0], "https://example.com/deck");
    await user.click(screen.getByRole("checkbox", { name: /Reused content/ }));
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ isReused: true }));
  });
});

describe("choosing the page of a new content", () => {
  it("narrows the pages to those whose name has every word typed", async () => {
    const user = userEvent.setup();
    render(<ContentEditorDialog row={null} open onClose={vi.fn()} onDone={vi.fn()} />);
    await user.type(screen.getByRole("combobox", { name: /^Page/ }), "partner guide");
    const list = within(screen.getByRole("listbox"));
    expect(list.getAllByRole("option")).toHaveLength(1);
    expect(list.getByRole("option", { name: "Channel Sales › Partner Program Guide" })).toBeInTheDocument();
  });
});

describe("choosing the section of a new content", () => {
  it("lets a choice be taken back, so the page itself is not stuck as a tile", async () => {
    mocks.sections = [section(321, "Decks")];
    const user = userEvent.setup();
    render(<ContentEditorDialog row={null} open onClose={vi.fn()} onDone={vi.fn()} />);
    await user.click(screen.getByRole("combobox", { name: /^Page/ }));
    await user.click(screen.getByRole("option", { name: "Channel Sales" }));
    await user.click(screen.getByRole("combobox", { name: /^Section/ }));
    await user.click(screen.getByRole("option", { name: "A tile on the page itself" }));
    await user.click(screen.getByRole("combobox", { name: /^Section/ }));
    await user.click(screen.getByRole("option", { name: "Choose a section, or the page itself" }));
    expect(screen.getByRole("combobox", { name: /^Section/ })).toHaveTextContent("Choose a section, or the page itself");
    expect(screen.getByRole("combobox", { name: /^Section/ })).toBeEnabled();
  });

  it("lists a section that has no title as '(No title)', where there used to be a blank row", async () => {
    mocks.sections = [section(321, "")];
    const list = await openSectionList();
    expect(list.getByRole("option", { name: "(No title)" })).toBeInTheDocument();
    expect(list.getByRole("option", { name: "A tile on the page itself" })).toBeInTheDocument();
    expect(list.getAllByRole("option")).toHaveLength(3);
  });

  it("shows the chosen untitled section in the box once picked", async () => {
    mocks.sections = [section(321, null)];
    const user = userEvent.setup();
    const list = await openSectionList();
    await user.click(list.getByRole("option", { name: "(No title)" }));
    expect(screen.getByRole("combobox", { name: /^Section/ })).toHaveTextContent("(No title)");
  });

  it("tells several sections apart by their place when their names are the same", async () => {
    mocks.sections = [section(1, "Decks"), section(2, ""), section(3, null), section(4, "Decks")];
    const list = await openSectionList();
    expect(list.getAllByRole("option").map((o) => o.textContent)).toEqual(["Choose a section, or the page itself", "Decks #1", "(No title) #2", "(No title) #3", "Decks #4", "A tile on the page itself"]);
  });

  it("leaves titled sections as they are, and leaves banners out, as before", async () => {
    mocks.sections = [section(1, "Decks"), section(2, "Launch banner", "image"), section(3, "Price lists")];
    const list = await openSectionList();
    expect(list.getAllByRole("option").map((o) => o.textContent)).toEqual(["Choose a section, or the page itself", "Decks", "Price lists", "A tile on the page itself"]);
  });
});

describe("a link that is already where it was meant to go", () => {
  async function add(where: string) {
    const user = userEvent.setup();
    render(<ContentEditorDialog row={null} open onClose={vi.fn()} onDone={vi.fn()} />);
    await user.click(screen.getByRole("combobox", { name: /^Page/ }));
    await user.click(screen.getByRole("option", { name: "Channel Sales" }));
    await user.click(screen.getByRole("combobox", { name: /^Section/ }));
    await user.click(screen.getByRole("option", { name: where }));
    await user.type(screen.getByLabelText(/^Title/), "Enablement deck");
    await user.type(screen.getAllByLabelText(/^Link/)[0], "https://example.com/deck");
    await user.click(screen.getByRole("button", { name: "Add content" }));
  }

  it("says it is already in that section, in the dialog, not only in the console", async () => {
    mocks.sections = [section(321, "Decks")];
    mocks.create.mockRejectedValueOnce(new HttpError("u", 409, ""));
    await add("Decks");
    expect(await screen.findByText("That link is already in this section.")).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't add the content/)).not.toBeInTheDocument();
  });

  it("says it is already a tile on the page, when it was meant to be one", async () => {
    mocks.sections = [section(321, "Decks")];
    mocks.create.mockRejectedValueOnce(new HttpError("u", 409, JSON.stringify("Content already exists in this section.")));
    await add("A tile on the page itself");
    expect(await screen.findByText("That link is already a tile on this page.")).toBeInTheDocument();
  });

  it("still gives the generic sentence for a failure that isn't a duplicate", async () => {
    mocks.sections = [section(321, "Decks")];
    mocks.create.mockRejectedValueOnce(new HttpError("u", 500, ""));
    await add("Decks");
    expect(await screen.findByText("Couldn't add the content. Try again.")).toBeInTheDocument();
  });
});
