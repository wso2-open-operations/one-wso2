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
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => {
  const state = {
    update: vi.fn(), edit: vi.fn(), media: vi.fn(), undo: vi.fn(), setContents: vi.fn(), generate: vi.fn(), publish: vi.fn(), unpublish: vi.fn(), remove: vi.fn(), onNotice: vi.fn(), onMove: vi.fn(),
    pending: { generate: false, undo: false, publish: false, unpublish: false, remove: false } as Record<string, boolean>,
    rows: [] as unknown[],
    sizePlan: { limit: 400000, fullTotal: 600000, effectiveTotal: 600000, usesSummaries: true, fits: false, contents: [{ contentId: 12, title: "Guide", chars: 600000, state: "full", effectiveChars: 600000, minChars: 5000, canSummarize: true }] } as unknown,
    mutation: (name: "update" | "edit" | "media" | "undo" | "setContents" | "generate" | "publish" | "unpublish" | "remove") => () => ({ mutateAsync: state[name], isPending: Boolean(state.pending[name]) }),
  };
  return state;
});
vi.mock("../useJourney", () => ({
  useUpdateJourneySection: mocks.mutation("update"),
  useUndoJourneySection: mocks.mutation("undo"),
  useEditJourneyDraft: mocks.mutation("edit"),
  useSaveJourneyMedia: mocks.mutation("media"),
  useJourneySizePlan: () => ({ data: mocks.sizePlan, isPending: false, isError: false, error: null, refetch: vi.fn() }),
  useSummarizeJourneyContents: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSetJourneyContents: mocks.mutation("setContents"),
  useGenerateJourneySection: mocks.mutation("generate"),
  usePublishJourneySection: mocks.mutation("publish"),
  useUnpublishJourneySection: mocks.mutation("unpublish"),
  useDeleteJourneySection: mocks.mutation("remove"),
}));
vi.mock("../../api/useLinkCheck", () => ({ useBlockedFrames: () => ({ data: [] }), useLinkCheck: () => ({ data: { status: "SUCCESS" }, isPending: false }) }));
vi.mock("../../admin/useAdminContent", () => ({
  useAdminContentPicker: () => ({ data: { pages: [{ items: mocks.rows, total: mocks.rows.length }] }, isError: false, hasNextPage: false, isFetchingNextPage: false, fetchNextPage: vi.fn(), refetch: vi.fn() }),
}));

import { HttpError } from "@api/http";
import JourneyAdminSection from "./JourneyAdminSection";
import { readAdminSection, type AdminSection } from "../journeyTypes";

const text = { type: "text", heading: "Why it matters", paragraphs: ["Short copy."], paragraphSources: [[1]] };
const sources = [{ contentId: "12", title: "Guide", truncated: false }];
const DRAFT_AT = "2026-12-08 10:00:00";
// The server's times are UTC and are shown in the reader's own time, so what is expected here is worked out the same way.
const local = (utc: string): string => new Date(`${utc.replace(" ", "T")}Z`).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const raw = (over: Record<string, unknown> = {}) => ({ sectionId: 5, stage: "product", title: "What it is", sortOrder: 0, contents: [{ contentId: 12, title: "Guide" }], status: "empty", outOfDate: false, linksChanged: false, draft: null, published: null, ...over });
const draftCopy = (over: Record<string, unknown> = {}) => ({ blocks: [text], sources, generatedBy: "ann@x.com", generatedAt: DRAFT_AT, ...over });
const publishedCopy = (over: Record<string, unknown> = {}) => ({ blocks: [{ ...text, heading: "Live version" }], sources, publishedBy: "bob@x.com", publishedAt: "2026-12-07 09:30:00", ...over });
const section = (over: Record<string, unknown> = {}): AdminSection => readAdminSection(raw(over)) as AdminSection;
const httpError = (status: number, body = "") => new HttpError("https://x", status, body);

const show = (s: AdminSection, props: Partial<{ canMoveUp: boolean; canMoveDown: boolean }> = {}) =>
  render(<JourneyAdminSection section={s} canMoveUp={props.canMoveUp ?? true} canMoveDown={props.canMoveDown ?? true} onMove={mocks.onMove} onNotice={mocks.onNotice} />);

beforeEach(() => {
  [mocks.update, mocks.edit, mocks.media, mocks.undo, mocks.setContents, mocks.generate, mocks.publish, mocks.unpublish, mocks.remove, mocks.onNotice, mocks.onMove].forEach((m) => m.mockReset());
  mocks.pending = { generate: false, undo: false, publish: false, unpublish: false, remove: false };
  mocks.rows = [];
  mocks.update.mockResolvedValue(undefined);
  mocks.undo.mockResolvedValue(undefined);
  mocks.edit.mockResolvedValue(undefined);
  mocks.media.mockResolvedValue(undefined);
  mocks.setContents.mockResolvedValue(undefined);
  mocks.publish.mockResolvedValue(undefined);
  mocks.unpublish.mockResolvedValue(undefined);
  mocks.remove.mockResolvedValue(undefined);
  mocks.generate.mockResolvedValue(undefined);
});

describe("what an admin sees of a section", () => {
  it.each([["empty", "Empty"], ["draft", "Draft"], ["published", "Published"]] as const)("says a %s section is %s", (status, label) => {
    show(section({ status, draft: status === "draft" ? draftCopy() : null, published: status === "published" ? publishedCopy() : null }));
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("names the contents it is written from, and says how many of the most", () => {
    show(section());
    expect(screen.getByText("Written from (1 of 12)")).toBeInTheDocument();
    expect(screen.getByText("Guide")).toBeInTheDocument();
  });

  it("explains a section that is out of date, and what to do", () => {
    show(section({ status: "published", published: publishedCopy(), outOfDate: true }));
    expect(screen.getByText("Out of date")).toBeInTheDocument();
    expect(screen.getByText(/A linked content has changed since this was written\. Write it again, then publish it\./)).toBeInTheDocument();
  });

  it("explains links that no longer match the draft, and what to do", () => {
    show(section({ status: "draft", draft: draftCopy(), linksChanged: true }));
    expect(screen.getByText("Links changed")).toBeInTheDocument();
    expect(screen.getByText(/not the ones this draft was written from\. Write it again/)).toBeInTheDocument();
  });

  it("shows a draft that is not published with who wrote it and when, and says sellers can't see it", () => {
    show(section({ status: "draft", draft: draftCopy() }));
    expect(screen.getByText(/Draft, not published yet\. Sellers can't see it\./)).toBeInTheDocument();
    expect(screen.getByText(`Written by ann@x.com on ${local(DRAFT_AT)}.`, { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Why it matters")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Sources of this section" })).getByText("Guide")).toBeInTheDocument();
  });

  it("tells the admin to read an AI draft before publishing it, and not once it is published", () => {
    const { unmount } = show(section({ status: "draft", draft: draftCopy() }));
    expect(screen.getByText(/can make mistakes\. Read it before you publish/)).toBeInTheDocument();
    unmount();
    show(section({ status: "published", published: publishedCopy() }));
    expect(screen.queryByText(/can make mistakes/)).not.toBeInTheDocument();
  });

  it("shows what is published with who published it, and what sellers see", () => {
    show(section({ status: "published", published: publishedCopy() }));
    expect(screen.getByText(`Published by bob@x.com on ${local("2026-12-07 09:30:00")}.`, { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Live version")).toBeInTheDocument();
  });

  it("lets an admin switch between the draft and the published copy when both exist", async () => {
    show(section({ status: "draft", draft: draftCopy(), published: publishedCopy() }));
    expect(screen.getByText(/Sellers still see the earlier published version/)).toBeInTheDocument();
    expect(screen.getByText("Why it matters")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Published" }));
    expect(screen.getByText("Live version")).toBeInTheDocument();
    expect(screen.queryByText("Why it matters")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Draft" }));
    expect(screen.getByText("Why it matters")).toBeInTheDocument();
  });

  it("says a draft that is also what is published is what sellers see", () => {
    show(section({ status: "published", draft: draftCopy(), published: publishedCopy() }));
    expect(screen.getByRole("button", { name: "Published" })).toBeInTheDocument();
  });

  it("says when a long content was read only in part", () => {
    show(section({ status: "draft", draft: draftCopy({ sources: [{ contentId: "12", title: "Big deck", truncated: true }] }) }));
    expect(screen.getByText(/Only the first part of Big deck was used: it is long\./)).toBeInTheDocument();
  });

  it("says plainly when a copy the server says is there can't be shown", () => {
    show(section({ status: "draft", draft: { blocks: [{ type: "script" }], sources, generatedBy: "a", generatedAt: DRAFT_AT } }));
    expect(screen.getByText("This can't be shown. Write it again.")).toBeInTheDocument();
  });
});

describe("writing a section with the AI", () => {
  it("needs contents first", () => {
    show(section({ contents: [] }));
    expect(screen.getByRole("button", { name: "Write it with AI" })).toBeDisabled();
    expect(screen.getByText("Choose contents first.")).toBeInTheDocument();
  });

  it("starts the writing with the saved instruction and says it goes on without the admin", async () => {
    show(section({ prompt: "Stress cost" }));
    await userEvent.click(screen.getByRole("button", { name: "Write it with AI" }));
    expect(mocks.generate).toHaveBeenCalledWith({ sectionId: 5, prompt: "Stress cost", edit: false, confirm: false });
    expect(mocks.onNotice).toHaveBeenCalledWith(expect.stringMatching(/You can leave this page/), "success");
  });

  it("offers to write again, and to change the draft, once there is a draft", () => {
    show(section({ status: "draft", draft: draftCopy() }));
    expect(screen.getByRole("button", { name: "Write again" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Change with an instruction" })).toBeEnabled();
  });

  it("changes the draft with an instruction, which needs words", async () => {
    show(section({ status: "draft", draft: draftCopy() }));
    await userEvent.click(screen.getByRole("button", { name: "Change with an instruction" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Change it" })).toBeDisabled();
    await userEvent.type(within(dialog).getByRole("textbox", { name: "What should change?" }), "  Make it shorter ");
    await userEvent.click(within(dialog).getByRole("button", { name: "Change it" }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledWith({ sectionId: 5, prompt: "Make it shorter", edit: true, confirm: false }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the size dialog, and does not close it, when a change with an instruction finds the contents too long", async () => {
    mocks.generate.mockRejectedValue(httpError(409, JSON.stringify({ code: "toolong", message: "Too long." })));
    show(section({ status: "draft", draft: draftCopy() }));
    await userEvent.click(screen.getByRole("button", { name: "Change with an instruction" }));
    await userEvent.type(within(screen.getByRole("dialog")).getByRole("textbox", { name: "What should change?" }), "Make it shorter");
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Change it" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("These contents are too long together")).toBeInTheDocument();
  });

  it("goes on with the change that was asked for, not a fresh writing, once the contents fit", async () => {
    const before = mocks.sizePlan;
    mocks.sizePlan = { ...(before as object), fits: true, usesSummaries: false, effectiveTotal: 300000 };
    try {
      mocks.generate.mockRejectedValueOnce(httpError(409, JSON.stringify({ code: "toolong", message: "Too long." })));
      show(section({ status: "draft", draft: draftCopy() }));
      await userEvent.click(screen.getByRole("button", { name: "Change with an instruction" }));
      await userEvent.type(within(screen.getByRole("dialog")).getByRole("textbox", { name: "What should change?" }), "Remove prices");
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Change it" }));
      await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Write it with AI" }));
      await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(2));
      expect(mocks.generate).toHaveBeenLastCalledWith({ sectionId: 5, prompt: "Remove prices", edit: true, confirm: false });
    } finally {
      mocks.sizePlan = before;
    }
  });

  it("stays open with the reason when the change can't be started", async () => {
    mocks.generate.mockRejectedValue(httpError(409));
    show(section({ status: "draft", draft: draftCopy() }));
    await userEvent.click(screen.getByRole("button", { name: "Change with an instruction" }));
    await userEvent.type(screen.getByRole("textbox", { name: "What should change?" }), "Shorter");
    await userEvent.click(screen.getByRole("button", { name: "Change it" }));
    expect(await screen.findByText("It is being written already. Wait for it to finish.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("asks before writing again when nothing has changed, and writes when confirmed", async () => {
    mocks.generate.mockRejectedValueOnce(httpError(409, JSON.stringify({ code: "unchanged", message: "Nothing has changed." })));
    show(section({ status: "draft", draft: draftCopy(), prompt: "Stress cost" }));
    await userEvent.click(screen.getByRole("button", { name: "Write again" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Nothing has changed since the last draft/)).toBeInTheDocument();
    expect(mocks.generate).toHaveBeenCalledTimes(1);
    await userEvent.click(within(dialog).getByRole("button", { name: "Write it again anyway" }));
    await waitFor(() => expect(mocks.generate).toHaveBeenLastCalledWith({ sectionId: 5, prompt: "Stress cost", edit: false, confirm: true }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("edits the draft by hand and saves it against the draft that was opened", async () => {
    show(section({ status: "draft", draft: draftCopy() }));
    await userEvent.click(screen.getByRole("button", { name: "Edit by hand" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Nothing is sent to the AI/)).toBeInTheDocument();
    await userEvent.clear(within(dialog).getByRole("textbox", { name: "Heading (optional)" }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Heading (optional)" }), "New heading");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save as the new draft" }));
    await waitFor(() => expect(mocks.edit).toHaveBeenCalledWith({ sectionId: 5, generatedAt: DRAFT_AT, block: expect.objectContaining({ type: "text", heading: "New heading" }) }));
    expect(mocks.onNotice).toHaveBeenCalledWith("Saved as the new draft.", "success");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("has nothing to edit by hand without a draft", () => {
    show(section());
    expect(screen.queryByRole("button", { name: "Edit by hand" })).not.toBeInTheDocument();
  });

  it("asks which contents to summarise when they are too long together, and shows no error", async () => {
    mocks.generate.mockRejectedValue(httpError(409, JSON.stringify({ code: "toolong", message: "Too long." })));
    show(section());
    await userEvent.click(screen.getByRole("button", { name: "Write it with AI" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("These contents are too long together")).toBeInTheDocument();
    expect(within(dialog).getByText(/Together the linked contents have 600,000 characters/)).toBeInTheDocument();
    expect(screen.queryByText("It is being written already. Wait for it to finish.")).not.toBeInTheDocument();
    expect(mocks.onNotice).not.toHaveBeenCalled();
  });

  it("shows how far the summarising is when writing is asked for meanwhile", async () => {
    mocks.generate.mockRejectedValue(httpError(409, JSON.stringify({ code: "summarizing", message: "Summarising." })));
    show(section({ summaries: [{ contentId: 12, status: "ready", sourceChars: 600000, summaryChars: 100000, partsDone: 5, partsTotal: 5 }] }));
    await userEvent.click(screen.getByRole("button", { name: "Write it with AI" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("is still an error when a 409 is about something else", async () => {
    mocks.generate.mockRejectedValue(httpError(409, JSON.stringify({ code: "other" })));
    show(section());
    await userEvent.click(screen.getByRole("button", { name: "Write it with AI" }));
    expect(await screen.findByText("It is being written already. Wait for it to finish.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("says that long contents are being summarised, and turns writing off meanwhile", () => {
    show(section({ summaries: [{ contentId: 12, status: "summarizing", sourceChars: 600000, targetChars: 100000, partsDone: 2, partsTotal: 5 }] }));
    expect(screen.getByText("Summarising long contents…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Write it with AI" })).toBeDisabled();
  });

  it("lets the admin open the contents and their summaries once there are some", async () => {
    show(section({ summaries: [{ contentId: 12, status: "ready", sourceChars: 600000, summaryChars: 100000, partsDone: 5, partsTotal: 5 }] }));
    expect(screen.getByText("Summaries of long contents: 1 ready.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "See the contents" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("has nothing about summaries when there are none", () => {
    show(section());
    expect(screen.queryByText(/Summaries of long contents/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "See the contents" })).not.toBeInTheDocument();
  });

  it("shows a time in the reader's own time, and anything that is not a time as it came", () => {
    show(section({ status: "draft", draft: draftCopy({ generatedAt: "2026-12-11 08:10:05" }) }));
    expect(screen.getByText(`on ${local("2026-12-11 08:10:05")}.`, { exact: false })).toBeInTheDocument();
    // The shape only: the day and the hour depend on the time zone the tests run in (08:10 UTC is still 10 December in Honolulu).
    expect(local("2026-12-11 08:10:05")).toMatch(/^\d{1,2} [A-Z][a-z]{2} \d{4}, \d\d:\d\d$/);
  });

  describe("a contents-only section", () => {
    const media = { kind: "link", title: "Product tour", link: "https://www.youtube.com/watch?v=abcdefghijk" };
    const mediaBlock = { type: "media", items: [media, { kind: "content", contentId: "12", title: "Webinar", link: "https://youtu.be/abcdefghijk", contentType: "youtube", contentSubtype: "", available: true }] };
    const mediaSection = (over: Record<string, unknown> = {}) => section({ format: "media", contents: [], ...over });
    const withDraft = (over: Record<string, unknown> = {}) => mediaSection({ status: "draft", draft: { blocks: [mediaBlock], sources: [], generatedBy: "ann@x.com", generatedAt: DRAFT_AT }, ...over });

    it("has no AI buttons and no sources, and says it is contents only", () => {
      show(mediaSection());
      expect(screen.getByText("Contents only (no AI)")).toBeInTheDocument();
      for (const name of [/Write it with AI/, /Write again/, /Change with an instruction/, /Edit by hand/, /Choose contents for/, /Change contents/]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
      expect(screen.queryByText(/Written from/)).not.toBeInTheDocument();
      expect(screen.queryByText("Choose contents first.")).not.toBeInTheDocument();
      expect(screen.getByText(/No contents yet\. Add the videos, documents or links this section should show/)).toBeInTheDocument();
    });

    it("saves the first contents when there is no draft yet, and says so", async () => {
      mocks.rows = [{ contentId: 7, description: "Pricing deck", contentType: "slides", contentSubtype: null }];
      show(mediaSection());
      await userEvent.click(screen.getByRole("button", { name: "Add contents" }));
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add Pricing deck" }));
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(mocks.media).toHaveBeenCalledWith({ sectionId: 5, items: [{ kind: "content", contentId: 7 }], generatedAt: null }));
      expect(mocks.onNotice).toHaveBeenCalledWith("Saved as the new draft.", "success");
    });

    it("shows the draft's contents large, and saves a change against the draft that was opened", async () => {
      mocks.rows = [{ contentId: 7, description: "Pricing deck", contentType: "slides", contentSubtype: null }];
      show(withDraft());
      expect(screen.getByText("Shows 2 contents, large, one after another.")).toBeInTheDocument();
      expect(screen.getByTitle("Product tour")).toHaveAttribute("src", "https://www.youtube.com/embed/abcdefghijk");
      expect(screen.getByTitle("Webinar")).toBeInTheDocument();
      expect(screen.getByText(`Saved by ann@x.com on ${local(DRAFT_AT)}.`, { exact: false })).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Change the contents" }));
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getAllByRole("listitem")).toHaveLength(2);
      await userEvent.click(within(dialog).getByRole("button", { name: "Remove Product tour" }));
      await userEvent.click(within(dialog).getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(mocks.media).toHaveBeenCalledWith({ sectionId: 5, items: [{ kind: "content", contentId: 12 }], generatedAt: DRAFT_AT }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("keeps the dialog open with the server's reason when the draft changed meanwhile", async () => {
      mocks.media.mockRejectedValue(httpError(409, JSON.stringify({ message: "The contents changed since you opened them. Close this and open the new ones." })));
      show(withDraft());
      await userEvent.click(screen.getByRole("button", { name: "Change the contents" }));
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save as the new draft" }));
      expect(await screen.findByText("The contents changed since you opened them. Close this and open the new ones.")).toBeInTheDocument();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("publishes and goes back like any section, and is not out of date because a Library content changed", () => {
      show(withDraft({ outOfDate: true, linksChanged: true }));
      expect(screen.getByRole("button", { name: "Publish for sellers" })).toBeEnabled();
      expect(screen.queryByText("Out of date")).toBeInTheDocument();
      expect(screen.queryByText(/A linked content has changed since this was written/)).not.toBeInTheDocument();
      expect(screen.queryByText(/The linked contents are not the ones this draft was written from/)).not.toBeInTheDocument();
    });

    it("saves against the draft that was open when the editor opened, even if the draft is replaced while it is open", async () => {
      const props = { canMoveUp: true, canMoveDown: true, onMove: mocks.onMove, onNotice: mocks.onNotice };
      const { rerender } = render(<JourneyAdminSection section={withDraft()} {...props} />);
      await userEvent.click(screen.getByRole("button", { name: "Change the contents" }));
      // another admin changes the draft while this dialog is open
      rerender(<JourneyAdminSection section={withDraft({ draft: draftCopy({ blocks: [mediaBlock], sources: [], generatedAt: "2026-12-08 10:30:00" }) })} {...props} />);
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(mocks.media).toHaveBeenCalledWith(expect.objectContaining({ generatedAt: DRAFT_AT })));
      expect(mocks.media).not.toHaveBeenCalledWith(expect.objectContaining({ generatedAt: "2026-12-08 10:30:00" }));
    });

    it("sends no time when there was no draft at the start, so a draft that appeared meanwhile is refused by the server", async () => {
      mocks.rows = [{ contentId: 7, description: "Pricing deck", contentType: "slides", contentSubtype: null }];
      const props = { canMoveUp: true, canMoveDown: true, onMove: mocks.onMove, onNotice: mocks.onNotice };
      const { rerender } = render(<JourneyAdminSection section={mediaSection()} {...props} />);
      await userEvent.click(screen.getByRole("button", { name: "Add contents" }));
      rerender(<JourneyAdminSection section={withDraft()} {...props} />);
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add Pricing deck" }));
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(mocks.media).toHaveBeenCalledWith(expect.objectContaining({ generatedAt: null })));
    });

    it("saves a hand edit against the draft that was open when the editor opened too", async () => {
      const props = { canMoveUp: true, canMoveDown: true, onMove: mocks.onMove, onNotice: mocks.onNotice };
      const { rerender } = render(<JourneyAdminSection section={section({ status: "draft", draft: draftCopy() })} {...props} />);
      await userEvent.click(screen.getByRole("button", { name: "Edit by hand" }));
      rerender(<JourneyAdminSection section={section({ status: "draft", draft: draftCopy({ generatedAt: "2026-12-08 10:30:00" }) })} {...props} />);
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save as the new draft" }));
      await waitFor(() => expect(mocks.edit).toHaveBeenCalledWith(expect.objectContaining({ generatedAt: DRAFT_AT })));
    });

    it("starts from the published contents when there is no readable draft, never from an empty list by surprise", async () => {
      show(mediaSection({ status: "published", draft: null, published: publishedCopy({ blocks: [mediaBlock], sources: [] }) }));
      expect(screen.getByText("Shows 2 contents, large, one after another.")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Change the contents" }));
      expect(within(screen.getByRole("dialog")).getAllByRole("listitem")).toHaveLength(2);
    });

    it("can undo a change of contents", () => {
      show(withDraft({ canUndo: true }));
      expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
    });

    it("has settings for its title only: no instruction, no sources, and it can't become an AI section", async () => {
      show(mediaSection());
      await userEvent.click(screen.getByRole("button", { name: /Settings of/ }));
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).queryByRole("textbox", { name: /What should the AI write/ })).not.toBeInTheDocument();
      expect(within(dialog).queryByRole("checkbox", { name: /Show the sources/ })).not.toBeInTheDocument();
      expect(within(dialog).getByRole("combobox", { name: "How should it be shown?" })).toHaveTextContent("Contents only (no AI)");
      await userEvent.click(within(dialog).getByRole("combobox", { name: "How should it be shown?" }));
      expect(screen.queryByRole("option", { name: "Written text" })).not.toBeInTheDocument();
    });

    it("keeps an AI section an AI section: its formats do not include contents only", async () => {
      show(section());
      await userEvent.click(screen.getByRole("button", { name: /Settings of/ }));
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("combobox", { name: "How should it be shown?" }));
      expect(screen.queryByRole("option", { name: "Contents only (no AI)" })).not.toBeInTheDocument();
      expect(screen.getAllByRole("option")).toHaveLength(11);
    });
  });

  it("says when the draft was written from summaries", () => {
    show(section({ status: "draft", draft: draftCopy({ sources: [{ contentId: "12", title: "Guide", truncated: false, summarized: true }] }) }));
    expect(screen.getByText(/Written from summaries of Guide: the full text was too long to be read with the other contents/)).toBeInTheDocument();
  });

  it("says why when the writing can't be started", async () => {
    mocks.generate.mockRejectedValue(httpError(429));
    show(section());
    await userEvent.click(screen.getByRole("button", { name: "Write it with AI" }));
    expect(await screen.findByText("Other sections are being written. Try again in a minute.")).toBeInTheDocument();
  });

  it("shows that it is being written, and turns every other action off meanwhile", () => {
    show(section({ generation: { status: "generating", startedAt: "2026-12-08 10:00:00" } }));
    expect(screen.getByRole("status")).toHaveTextContent(`The AI is reading the contents and writing the section (started ${local("2026-12-08 10:00:00")})`);
    expect(screen.getByRole("status")).toHaveTextContent(/You can leave this page/);
    expect(screen.getByRole("button", { name: "Writing…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Choose contents for What it is" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Settings of What it is" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete What it is" })).toBeDisabled();
  });

  it("shows why the last writing failed, and keeps the earlier draft readable", () => {
    show(section({ status: "draft", draft: draftCopy(), generation: { status: "failed", errorMessage: "The model took too long to write this section." } }));
    expect(screen.getByText(/The model took too long to write this section\. Try again with the button above\./)).toBeInTheDocument();
    expect(screen.getByText("Why it matters")).toBeInTheDocument();
  });

  it("shows which contents can't be used and why", () => {
    show(section({ generation: { status: "failed", errorMessage: "Some of the linked contents can't be used.", problems: [{ contentId: 12, title: "Guide", message: "Nothing from this content is indexed yet." }] } }));
    expect(screen.getByText("The section can't be written yet")).toBeInTheDocument();
    expect(screen.getByText(/Nothing from this content is indexed yet\./)).toBeInTheDocument();
  });

  it("goes back to the earlier draft, but only offers it when there is one", async () => {
    const { unmount } = show(section({ status: "draft", draft: draftCopy() }));
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    unmount();
    show(section({ status: "draft", draft: draftCopy(), canUndo: true }));
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(mocks.undo).toHaveBeenCalledWith({ sectionId: 5 });
    expect(mocks.onNotice).toHaveBeenCalledWith("Went back to the earlier draft.", "success");
  });

  it("says why it can't go back", async () => {
    mocks.undo.mockRejectedValue(httpError(409));
    show(section({ status: "draft", draft: draftCopy(), canUndo: true }));
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("There is no earlier draft to go back to.")).toBeInTheDocument();
  });
});

describe("the format, the instruction and the sources", () => {
  it("says how the section is shown", () => {
    show(section({ format: "cards-flip" }));
    expect(screen.getByText("Flip cards")).toBeInTheDocument();
  });

  it("shows the instruction it was written with", () => {
    show(section({ prompt: "Stress cost" }));
    expect(screen.getByText("Instruction: Stress cost")).toBeInTheDocument();
  });

  it("shows an admin the sources of a draft whatever the setting, and says when sellers won't see them", () => {
    show(section({ status: "draft", draft: draftCopy(), showSources: false }));
    expect(screen.getByRole("group", { name: "Sources" })).toBeInTheDocument();
    expect(screen.getByText(/Sellers won't see these sources/)).toBeInTheDocument();
  });

  it("shows the published copy's own setting for the sources", async () => {
    show(section({ status: "draft", draft: draftCopy(), published: publishedCopy({ showSources: false }) }));
    await userEvent.click(screen.getByRole("button", { name: "Published" }));
    expect(screen.queryByRole("group", { name: "Sources" })).not.toBeInTheDocument();
  });

  it("opens the settings with the section's own values and saves what was changed", async () => {
    show(section({ format: "table", prompt: "Compare", showSources: false }));
    await userEvent.click(screen.getByRole("button", { name: "Settings of What it is" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("textbox", { name: "Section title" })).toHaveValue("What it is");
    expect(within(dialog).getByRole("textbox", { name: /What should the AI write/ })).toHaveValue("Compare");
    expect(within(dialog).getByRole("checkbox", { name: "Show the sources under each part" })).not.toBeChecked();
    await userEvent.clear(within(dialog).getByRole("textbox", { name: "Section title" }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Section title" }), "  New title ");
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "Show the sources under each part" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith({ sectionId: 5, title: "New title", format: "table", prompt: "Compare", showSources: true }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("can't save an empty title", async () => {
    show(section());
    await userEvent.click(screen.getByRole("button", { name: "Settings of What it is" }));
    await userEvent.clear(screen.getByRole("textbox", { name: "Section title" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("stays open with the server's reason when the settings are refused", async () => {
    mocks.update.mockRejectedValue(httpError(400, '{"message":"Keep the instruction under 1000 characters."}'));
    show(section());
    await userEvent.click(screen.getByRole("button", { name: "Settings of What it is" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Keep the instruction under 1000 characters.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("publishing", () => {
  it("publishes the draft that is shown, by its own time, and says so", async () => {
    show(section({ status: "draft", draft: draftCopy() }));
    await userEvent.click(screen.getByRole("button", { name: "Publish for sellers" }));
    expect(mocks.publish).toHaveBeenCalledWith({ sectionId: 5, generatedAt: DRAFT_AT });
    await waitFor(() => expect(mocks.onNotice).toHaveBeenCalledWith("Published. Sellers can read it now.", "success"));
  });

  it("tells the admin to check the preview when the draft changed (409)", async () => {
    mocks.publish.mockRejectedValue(httpError(409));
    show(section({ status: "draft", draft: draftCopy() }));
    await userEvent.click(screen.getByRole("button", { name: "Publish for sellers" }));
    expect(await screen.findByText(/The draft changed since you opened it\. Check the preview below, then publish again\./)).toBeInTheDocument();
    expect(mocks.onNotice).not.toHaveBeenCalled();
  });

  it("says why when it can't publish for another reason", async () => {
    mocks.publish.mockRejectedValue(new Error("down"));
    show(section({ status: "draft", draft: draftCopy() }));
    await userEvent.click(screen.getByRole("button", { name: "Publish for sellers" }));
    expect(await screen.findByText("Couldn't publish it. Try again.")).toBeInTheDocument();
  });

  it("offers to publish only while the draft is the copy on screen, so the admin publishes what they are looking at", async () => {
    show(section({ status: "draft", draft: draftCopy(), published: publishedCopy() }));
    expect(screen.getByRole("button", { name: "Publish for sellers" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Published" }));
    expect(screen.queryByRole("button", { name: /Publish for sellers/ })).not.toBeInTheDocument();
    expect(screen.getByText(/A newer draft is waiting: switch to Draft to read it and publish it\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Draft" }));
    await userEvent.click(screen.getByRole("button", { name: "Publish for sellers" }));
    expect(mocks.publish).toHaveBeenCalledWith({ sectionId: 5, generatedAt: DRAFT_AT });
  });

  it("says nothing about a newer draft when the published copy is the draft, or there is no draft", () => {
    const { unmount } = show(section({ status: "published", published: publishedCopy() }));
    expect(screen.queryByText(/A newer draft is waiting/)).not.toBeInTheDocument();
    unmount();
    show(section({ status: "published", draft: draftCopy(), published: publishedCopy() }));
    expect(screen.queryByText(/A newer draft is waiting/)).not.toBeInTheDocument();
  });

  it("doesn't offer to publish when there is no draft, or the draft is what is published already", () => {
    const { unmount } = show(section());
    expect(screen.queryByRole("button", { name: /Publish for sellers/ })).not.toBeInTheDocument();
    unmount();
    show(section({ status: "published", draft: draftCopy(), published: publishedCopy() }));
    expect(screen.queryByRole("button", { name: /Publish for sellers/ })).not.toBeInTheDocument();
  });

  it("shows that it is publishing and can't be pressed again", () => {
    mocks.pending.publish = true;
    show(section({ status: "draft", draft: draftCopy() }));
    expect(screen.getByRole("button", { name: "Publishing…" })).toBeDisabled();
  });

  it("takes a published section down", async () => {
    show(section({ status: "published", published: publishedCopy() }));
    await userEvent.click(screen.getByRole("button", { name: "Take down" }));
    expect(mocks.unpublish).toHaveBeenCalledWith({ sectionId: 5 });
    await waitFor(() => expect(mocks.onNotice).toHaveBeenCalledWith("Taken down. Sellers no longer see it.", "success"));
  });

  it("says why when it can't take it down", async () => {
    mocks.unpublish.mockRejectedValue(new Error("down"));
    show(section({ status: "published", published: publishedCopy() }));
    await userEvent.click(screen.getByRole("button", { name: "Take down" }));
    expect(await screen.findByText("Couldn't take it down. Try again.")).toBeInTheDocument();
  });

  it("only offers to take down what is published", () => {
    show(section({ status: "draft", draft: draftCopy() }));
    expect(screen.queryByRole("button", { name: "Take down" })).not.toBeInTheDocument();
  });
});

describe("deleting and moving", () => {
  it("asks before deleting, then deletes and says so", async () => {
    show(section());
    await userEvent.click(screen.getByRole("button", { name: "Delete What it is" }));
    expect(screen.getByText(/“What it is” will be deleted, with what was written for it\./)).toBeInTheDocument();
    expect(mocks.remove).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(mocks.remove).toHaveBeenCalledWith({ sectionId: 5 });
    await waitFor(() => expect(mocks.onNotice).toHaveBeenCalledWith("Section deleted.", "success"));
  });

  it("stays open and says why when the delete is refused", async () => {
    mocks.remove.mockRejectedValue(new Error("down"));
    show(section());
    await userEvent.click(screen.getByRole("button", { name: "Delete What it is" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Couldn't delete it. Try again.")).toBeInTheDocument();
    expect(mocks.onNotice).not.toHaveBeenCalled();
  });

  it("asks to move up or down, and turns a direction off at the end of the stage", async () => {
    show(section(), { canMoveUp: false, canMoveDown: true });
    expect(screen.getByRole("button", { name: "Move What it is up" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Move What it is down" }));
    expect(mocks.onMove).toHaveBeenCalledWith(1);
  });
});

describe("choosing the contents", () => {
  const row = (id: number, title: string) => ({ contentId: id, description: title, contentType: "slides", contentSubtype: null, contentLink: "https://example.com" });

  it("starts from the linked contents, adds one by search result, and saves the ids in order", async () => {
    mocks.rows = [row(12, "Guide"), row(13, "Deck")];
    show(section());
    await userEvent.click(screen.getByRole("button", { name: "Choose contents for What it is" }));
    expect(screen.getByText("Chosen (1 of 12)")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Deck" }));
    expect(screen.getByText("Chosen (2 of 12)")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(mocks.setContents).toHaveBeenCalledWith({ sectionId: 5, contentIds: [12, 13] });
    await waitFor(() => expect(mocks.onNotice).toHaveBeenCalledWith("Contents saved.", "success"));
  });

  it("removes a content with its chip", async () => {
    mocks.rows = [row(12, "Guide")];
    show(section());
    await userEvent.click(screen.getByRole("button", { name: "Choose contents for What it is" }));
    const dialog = within(screen.getByRole("dialog"));
    await userEvent.click(dialog.getAllByTestId("CancelIcon")[0]);
    expect(dialog.getByText("Chosen (0 of 12)")).toBeInTheDocument();
    expect(dialog.getByText("Nothing chosen yet.")).toBeInTheDocument();
  });

  it("stops at twelve and says so", async () => {
    mocks.rows = Array.from({ length: 14 }, (_, i) => row(100 + i, `Content ${i}`));
    show(section({ contents: [] }));
    await userEvent.click(screen.getByRole("button", { name: "Choose contents for What it is" }));
    for (let i = 0; i < 12; i++) await userEvent.click(screen.getByRole("button", { name: `Content ${i}` }));
    expect(screen.getByText("Chosen (12 of 12)")).toBeInTheDocument();
    expect(screen.getByText(/the most a section can use/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Content 12" })).toHaveAttribute("aria-disabled", "true");
  });

  it("stays open with the reason when saving is refused", async () => {
    mocks.rows = [row(12, "Guide")];
    mocks.setContents.mockRejectedValue(httpError(400, JSON.stringify({ message: "A content was deleted." })));
    show(section());
    await userEvent.click(screen.getByRole("button", { name: "Choose contents for What it is" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("A content was deleted.")).toBeInTheDocument();
    expect(mocks.onNotice).not.toHaveBeenCalled();
  });
});
