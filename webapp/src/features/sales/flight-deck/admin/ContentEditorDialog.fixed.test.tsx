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
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpError } from "@api/http";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => ({ create: vi.fn(), sections: vi.fn() }));
vi.mock("../api/useFlightDeckPages", () => ({ useRoutes: () => ({ data: [], isPending: false, isError: false }), usePageSections: (path: string | null) => { mocks.sections(path); return { data: undefined, isPending: false, isError: false }; } }));
vi.mock("../api/useLibrary", () => ({ useTags: () => ({ data: [], isPending: false }), useTrackSearch: () => vi.fn() }));
vi.mock("./useAdminContent", () => ({
  useCreateContent: () => ({ mutateAsync: mocks.create, isPending: false }),
  useUpdateContent: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useTranscriptLink: () => ({ data: undefined, isPending: false, isError: false }),
  // The tags field makes its own changes through this; it is not used unless a tag is added or removed.
  useChange: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import ContentEditorDialog from "./ContentEditorDialog";

const onClose = vi.fn();
const onDone = vi.fn();
const renderIt = (fixed = true) => render(<ContentEditorDialog row={null} open onClose={onClose} onDone={onDone} fixedSection={fixed ? { id: -4, label: "Essentials" } : undefined} />);

beforeEach(() => {
  [mocks.create, mocks.sections, onClose, onDone].forEach((m) => m.mockReset());
  mocks.create.mockResolvedValue(undefined);
});

describe("adding to a fixed place", () => {
  it("asks for no page or section, and says where it will go", () => {
    renderIt();
    expect(screen.getByRole("heading", { name: "Add to Essentials" })).toBeInTheDocument();
    expect(screen.getByText("It will appear in Essentials for everyone.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Page")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Section")).not.toBeInTheDocument();
    expect(mocks.sections).toHaveBeenCalledWith(null);
    expect(screen.queryByText(/A tile on the page itself/)).not.toBeInTheDocument();
  });

  it("saves into the Essentials section with what was typed, says so, and closes", async () => {
    const user = userEvent.setup();
    renderIt();
    await user.type(screen.getByLabelText(/^Title/), "Pricing guide");
    await user.type(screen.getAllByLabelText(/^Link/)[0], "https://example.com/pricing");
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.create.mock.calls[0][0]).toMatchObject({ sectionId: -4, description: "Pricing guide", contentLink: "https://example.com/pricing", isReused: false });
    expect(mocks.create.mock.calls[0][0]).not.toHaveProperty("routeId");
    expect(onDone).toHaveBeenCalledWith("Added to Essentials.");
    expect(onClose).toHaveBeenCalled();
  });

  it("asks only for what is missing, never for a page, and sends nothing", async () => {
    const user = userEvent.setup();
    renderIt();
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(await screen.findByText("Give it a title.")).toBeInTheDocument();
    expect(screen.getByText("Add the link.")).toBeInTheDocument();
    expect(screen.queryByText("Choose the page and the section.")).not.toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("stays open and says why when the backend refuses", async () => {
    const user = userEvent.setup();
    mocks.create.mockRejectedValueOnce(new Error("nope"));
    renderIt();
    await user.type(screen.getByLabelText(/^Title/), "Pricing guide");
    await user.type(screen.getAllByLabelText(/^Link/)[0], "https://example.com/pricing");
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(await screen.findByText(/Couldn't add the content/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("a link that is already in Essentials", () => {
  it("says so in plain words, and stays open", async () => {
    const user = userEvent.setup();
    mocks.create.mockRejectedValueOnce(new HttpError("u", 409, ""));
    renderIt();
    await user.type(screen.getByLabelText(/^Title/), "Pricing guide");
    await user.type(screen.getAllByLabelText(/^Link/)[0], "https://example.com/pricing");
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(await screen.findByText("That link is already in Essentials.")).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't add the content/)).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("adding anywhere else is unchanged", () => {
  it("still asks for a page and a section", async () => {
    const user = userEvent.setup();
    renderIt(false);
    expect(screen.getByRole("heading", { name: "Add content" })).toBeInTheDocument();
    expect(screen.getByLabelText("Page")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(await screen.findByText("Choose the page and the section.")).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
