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
import type { AdminContentRow } from "../api/flightDeckTypes";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  update: vi.fn(),
  transcript: { data: undefined as string | null | undefined, isPending: false, isError: false },
}));

vi.mock("../api/useFlightDeckPages", () => ({ useRoutes: () => ({ data: [], isPending: false, isError: false }), usePageSections: () => ({ data: undefined, isPending: false, isError: false }) }));
vi.mock("../api/useLibrary", () => ({ useTags: () => ({ data: [], isPending: false }), useTrackSearch: () => vi.fn() }));
vi.mock("./useAdminContent", () => ({
  useCreateContent: () => ({ mutateAsync: mocks.create, isPending: false }),
  useUpdateContent: () => ({ mutateAsync: mocks.update, isPending: false }),
  useTranscriptLink: () => mocks.transcript,
  useChange: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import ContentEditorDialog from "./ContentEditorDialog";

const DOC = "https://docs.google.com/document/d/abc/edit";
const FIELD = /^Transcript link \(Google Doc, optional\)/;

const row = (over: Partial<AdminContentRow> = {}): AdminContentRow => ({
  contentId: 7,
  description: "Intranet page",
  contentLink: "https://intranet.example.com/page",
  contentType: "external",
  contentSubtype: "generic",
  tags: "",
  note: null,
  thumbnail: null,
  isVisible: true,
  isReused: false,
  createdOn: "2026-11-01 10:00:00.000000",
  createdBy: null,
  lastVerifiedOn: null,
  lastVerifiedBy: null,
  stylingInfo: null,
  mustReadSince: null,
  sectionId: 9,
  sectionTitle: "Section",
  pageName: "Page",
  ...over,
} as AdminContentRow);

const noop = () => undefined;
const choose = async (user: ReturnType<typeof userEvent.setup>, label: string, option: string) => {
  await user.click(screen.getByRole("combobox", { name: label }));
  await user.click(within(screen.getByRole("listbox")).getByRole("option", { name: option }));
};
const addPage = async (user: ReturnType<typeof userEvent.setup>) => {
  render(<ContentEditorDialog row={null} open onClose={noop} onDone={noop} fixedSection={{ id: -4, label: "Essentials" }} />);
  await user.type(screen.getByLabelText(/^Title/), "Intranet page");
  await user.type(screen.getAllByLabelText(/^Link/)[0], "https://intranet.example.com/page");
  await choose(user, "Type", "Link");
};

beforeEach(() => {
  mocks.create.mockReset().mockResolvedValue(undefined);
  mocks.update.mockReset().mockResolvedValue(undefined);
  mocks.transcript.data = undefined;
  mocks.transcript.isPending = false;
  mocks.transcript.isError = false;
});

describe("adding a web page", () => {
  it("offers an optional transcript link for a web page, and for no other kind of link", async () => {
    const user = userEvent.setup();
    await addPage(user);
    expect(screen.getByLabelText(FIELD)).toBeInTheDocument();
    expect(screen.getByText(/Only if Smart Search can't read this web page/)).toBeInTheDocument();
    await choose(user, "Kind of link", "Google Doc");
    expect(screen.queryByLabelText(FIELD)).not.toBeInTheDocument();
    await choose(user, "Kind of link", "Video");
    expect(screen.queryByLabelText(FIELD)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Video transcript \(Google Doc\)/)).toBeInTheDocument();
  });

  it("adds it without a transcript link, which is optional", async () => {
    const user = userEvent.setup();
    await addPage(user);
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.create.mock.calls[0][0]).not.toHaveProperty("transcriptLink");
    expect(mocks.create.mock.calls[0][0]).toMatchObject({ contentType: "external", contentSubtype: "generic" });
  });

  it("drops a transcript typed for a video when the item is switched to a web page", async () => {
    const user = userEvent.setup();
    await addPage(user);
    await choose(user, "Kind of link", "Video");
    await user.type(screen.getByLabelText(/^Video transcript/), DOC);
    await choose(user, "Kind of link", "Web page");
    expect((screen.getByLabelText(FIELD) as HTMLInputElement).value).toBe("");
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(mocks.create.mock.calls[0][0]).not.toHaveProperty("transcriptLink");
  });

  it("keeps a transcript typed after switching from a video to a web page", async () => {
    const user = userEvent.setup();
    await addPage(user);
    await choose(user, "Kind of link", "Video");
    await user.type(screen.getByLabelText(/^Video transcript/), DOC);
    await choose(user, "Kind of link", "Web page");
    await user.type(screen.getByLabelText(FIELD), DOC);
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(mocks.create.mock.calls[0][0]).toMatchObject({ contentSubtype: "generic", transcriptLink: DOC });
  });

  it("adds it with a transcript link when one is given", async () => {
    const user = userEvent.setup();
    await addPage(user);
    await user.type(screen.getByLabelText(FIELD), DOC);
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(mocks.create.mock.calls[0][0]).toMatchObject({ contentSubtype: "generic", transcriptLink: DOC });
  });

  it("refuses a transcript link that is not a Google Docs or Drive link, and sends nothing", async () => {
    const user = userEvent.setup();
    await addPage(user);
    await user.type(screen.getByLabelText(FIELD), "https://intranet.example.com/text");
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(screen.getByText("Use a Google Docs or Drive link.")).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe("editing a web page", () => {
  it("shows its transcript link, and sends only that when it is taken away", async () => {
    mocks.transcript.data = DOC;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row()} open onClose={noop} onDone={noop} />);
    const box = screen.getByLabelText(FIELD) as HTMLInputElement;
    expect(box.value).toBe(DOC);
    await user.clear(box);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mocks.update).toHaveBeenCalledWith({ contentId: 7, payload: { transcriptLink: "" } });
  });

  it("sends a new transcript link when one is added to a page that had none", async () => {
    mocks.transcript.data = "";
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row()} open onClose={noop} onDone={noop} />);
    await user.type(screen.getByLabelText(FIELD), DOC);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mocks.update).toHaveBeenCalledWith({ contentId: 7, payload: { transcriptLink: DOC } });
  });

  it("does not send the transcript link when only the title changes", async () => {
    mocks.transcript.data = DOC;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row()} open onClose={noop} onDone={noop} />);
    await user.type(screen.getByLabelText(/^Title/), " 2");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mocks.update).toHaveBeenCalledWith({ contentId: 7, payload: { description: "Intranet page 2" } });
  });

  it("can still be saved when the current transcript link could not be loaded, and then never sends it", async () => {
    mocks.transcript.data = undefined;
    mocks.transcript.isError = true;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row()} open onClose={noop} onDone={noop} />);
    expect(screen.getByText("Couldn't load the current one.")).toBeInTheDocument();
    expect(screen.getByText(/Other changes can still be saved/)).toBeInTheDocument();
    expect(screen.queryByText(/can't be saved yet/)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Title/), " 2");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mocks.update).toHaveBeenCalledWith({ contentId: 7, payload: { description: "Intranet page 2" } });
  });

  it("lets the link of a web page be corrected when its saved transcript could not be loaded, and warns that one may need updating", async () => {
    mocks.transcript.data = undefined;
    mocks.transcript.isError = true;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row()} open onClose={noop} onDone={noop} />);
    const link = screen.getAllByLabelText(/^Link/)[0];
    await user.clear(link);
    await user.type(link, "https://intranet.example.com/new");
    expect(screen.getByText(/If this page has one, saving a new link will ask you to update it too/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mocks.update).toHaveBeenCalledWith({ contentId: 7, payload: { contentLink: "https://intranet.example.com/new" } });
  });

  it("holds a web page's link change only while its saved transcript is still loading", async () => {
    mocks.transcript.data = undefined;
    mocks.transcript.isPending = true;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row()} open onClose={noop} onDone={noop} />);
    const link = screen.getAllByLabelText(/^Link/)[0];
    await user.clear(link);
    await user.type(link, "https://intranet.example.com/new");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("lets the link of a video turned into a web page be changed even if the saved transcript could not be loaded", async () => {
    mocks.transcript.data = undefined;
    mocks.transcript.isError = true;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row({ contentSubtype: "video" })} open onClose={noop} onDone={noop} />);
    await choose(user, "Kind of link", "Web page");
    const link = screen.getAllByLabelText(/^Link/)[0];
    await user.clear(link);
    await user.type(link, "https://intranet.example.com/new");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("tells the admin that saving removes the video's transcript when it became a web page and the saved one could not be loaded", async () => {
    mocks.transcript.data = undefined;
    mocks.transcript.isError = true;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row({ contentSubtype: "video" })} open onClose={noop} onDone={noop} />);
    expect(screen.queryByText(/Saving will remove/)).not.toBeInTheDocument();
    await choose(user, "Kind of link", "Web page");
    expect(screen.getByText(/Saving will remove the video's transcript link/)).toBeInTheDocument();
    expect(screen.queryByText(/stays as it is/)).not.toBeInTheDocument();
  });

  it("starts a web page that becomes a video with no transcript, so one is chosen for the video", async () => {
    mocks.transcript.data = DOC;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row()} open onClose={noop} onDone={noop} />);
    expect((screen.getByLabelText(FIELD) as HTMLInputElement).value).toBe(DOC);
    await choose(user, "Kind of link", "Video");
    const box = screen.getByLabelText(/^Video transcript/) as HTMLInputElement;
    expect(box.value).toBe("");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(screen.getByText(/web page's document isn't carried over/)).toBeInTheDocument();
    const other = "https://docs.google.com/document/d/other/edit";
    await user.type(box, other);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(mocks.update).toHaveBeenCalledWith({ contentId: 7, payload: expect.objectContaining({ transcriptLink: other }) });
  });

  it("does not wait for the web page's saved transcript when it becomes a video", async () => {
    mocks.transcript.data = undefined;
    mocks.transcript.isError = true;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row()} open onClose={noop} onDone={noop} />);
    await choose(user, "Kind of link", "Video");
    expect(screen.queryByText(/can't be saved yet/)).not.toBeInTheDocument();
    expect(screen.queryByText("Couldn't load the current one.")).not.toBeInTheDocument();
  });

  it("does not carry a video's transcript over to a web page", async () => {
    mocks.transcript.data = DOC;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row({ contentSubtype: "video" })} open onClose={noop} onDone={noop} />);
    expect((screen.getByLabelText(/^Video transcript/) as HTMLInputElement).value).toBe(DOC);
    await choose(user, "Kind of link", "Web page");
    expect((screen.getByLabelText(FIELD) as HTMLInputElement).value).toBe("");
  });

  it("says outright that a video's transcript is removed when it becomes a web page", async () => {
    mocks.transcript.data = DOC;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row({ contentSubtype: "video" })} open onClose={noop} onDone={noop} />);
    await choose(user, "Kind of link", "Web page");
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(mocks.update).toHaveBeenCalledWith({ contentId: 7, payload: { contentSubtype: "generic", transcriptLink: "" } });
  });

  it("drops a new transcript typed on a saved video when it is switched to a web page", async () => {
    mocks.transcript.data = DOC;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row({ contentSubtype: "video" })} open onClose={noop} onDone={noop} />);
    await user.clear(screen.getByLabelText(/^Video transcript/));
    await user.type(screen.getByLabelText(/^Video transcript/), "https://docs.google.com/document/d/new/edit");
    await choose(user, "Kind of link", "Web page");
    expect((screen.getByLabelText(FIELD) as HTMLInputElement).value).toBe("");
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(mocks.update).toHaveBeenCalledWith({ contentId: 7, payload: { contentSubtype: "generic", transcriptLink: "" } });
  });

  it("sends the transcript typed for the web page, even when it is the same link the video had", async () => {
    mocks.transcript.data = DOC;
    const user = userEvent.setup();
    render(<ContentEditorDialog row={row({ contentSubtype: "video" })} open onClose={noop} onDone={noop} />);
    await choose(user, "Kind of link", "Web page");
    await user.type(screen.getByLabelText(FIELD), DOC);
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(mocks.update).toHaveBeenCalledWith({ contentId: 7, payload: { contentSubtype: "generic", transcriptLink: DOC } });
  });
});
