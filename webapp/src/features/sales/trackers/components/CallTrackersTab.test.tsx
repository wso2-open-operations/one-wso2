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
import { MemoryRouter } from "react-router";
import type { SmartSearchResponse } from "../../smartSearch/api/smartSearchTypes";
import type { CallTrackers, TrackerMention } from "../types";

const search: { data: SmartSearchResponse | undefined; isLoading: boolean; error: unknown } = {
  data: undefined,
  isLoading: false,
  error: null,
};
const asked: string[] = [];
vi.mock("../../smartSearch/api/useSmartSearch", () => ({
  useSmartSearchSources: (keyword: string) => {
    asked.push(keyword);
    return search;
  },
}));
const writeToClipboard = vi.fn<(text: string) => Promise<void>>(async () => undefined);
vi.mock("../../smartSearch/util/libraryCopyText", () => ({ writeToClipboard: (text: string) => writeToClipboard(text) }));

const opened = vi.fn<(trackerId: number) => void>();
vi.mock("../api/useTrackers", () => ({ useTrackerOpened: () => opened }));

import CallTrackersTab from "./CallTrackersTab";

const tracker = (id: number, name: string, keywords: string[]) => ({
  id,
  name,
  type: "COMPETITOR" as const,
  active: true,
  keywords,
  exclusions: [] as string[],
  canEdit: false,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
});

const kong: CallTrackers = {
  meetingId: 7,
  trackers: [
    {
      tracker: tracker(1, "Kong", ["Kong", "Kong Gateway"]),
      count: 3,
      keywords: [
        { keyword: "Kong", count: 2 },
        { keyword: "Kong Gateway", count: 1 },
      ],
      mentions: [
        { transcriptName: "t", line: 1, speaker: "Jane Doe", authorRole: "CUSTOMER", text: "We are looking at Kong too.", offsetSeconds: 75, keywords: ["Kong"] },
        { transcriptName: "t", line: 4, speaker: "Priya", authorRole: "WSO2", text: "Kong again, yes.", offsetSeconds: 200, keywords: ["Kong"] },
        { transcriptName: "t", line: 9, speaker: "Jane Doe", authorRole: "CUSTOMER", text: "What does Kong Gateway cost?", offsetSeconds: 3700, keywords: ["Kong Gateway"] },
      ],
    },
  ],
};

const renderTab = (props: Partial<Parameters<typeof CallTrackersTab>[0]> = {}) => {
  const onSeek = vi.fn<(m: TrackerMention) => void>();
  render(
    <MemoryRouter>
      <CallTrackersTab data={kong} isLoading={false} error={null} onSeek={onSeek} {...props} />
    </MemoryRouter>,
  );
  return { onSeek };
};

beforeEach(() => {
  search.data = undefined;
  search.isLoading = false;
  search.error = null;
  asked.length = 0;
  writeToClipboard.mockClear();
  opened.mockClear();
});

describe("CallTrackersTab", () => {
  it("shows the tracker with its keyword chips and every mention, the keyword marked", () => {
    renderTab();
    const section = screen.getByRole("region", { name: "Kong tracker" });
    expect(within(section).getByText(/3 mentions in this call/)).toBeInTheDocument();
    expect(within(section).getByRole("button", { name: "Kong · 2" })).toBeInTheDocument();
    expect(within(section).getByRole("button", { name: "Kong Gateway · 1" })).toBeInTheDocument();
    expect(within(section).getByText("1:15", { exact: false })).toBeInTheDocument();
    expect(within(section).getByText("1:01:40", { exact: false })).toBeInTheDocument();
    const marked = Array.from(section.querySelectorAll("mark")).map((m) => m.textContent);
    expect(marked).toEqual(["Kong", "Kong", "Kong Gateway"]);
    expect(within(section).getAllByText(/^Prospect · Jane Doe$/, { selector: ".MuiChip-label" })).toHaveLength(2);
    expect(within(section).getAllByText(/^Choreo Labs · Priya$/, { selector: ".MuiChip-label" })).toHaveLength(1);
    // The Trackers page is not part of this tab: no link to it.
    expect(within(section).queryByRole("link", { name: /Trackers/ })).not.toBeInTheDocument();
  });

  it("counts the trackers, mentions and what the customer said", () => {
    renderTab();
    expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent === "1 tracker · 3 mentions · 2 by the prospect")).toBeInTheDocument();
  });

  it("groups the trackers by type and shows the one picked", async () => {
    const both: CallTrackers = {
      meetingId: 7,
      trackers: [
        ...kong.trackers,
        {
          tracker: { ...tracker(2, "Pricing", ["pricing"]), type: "TOPIC" },
          count: 1,
          keywords: [{ keyword: "pricing", count: 1 }],
          mentions: [
            { transcriptName: "t", line: 7, speaker: "Jane Doe", authorRole: "CUSTOMER", text: "Send the pricing.", offsetSeconds: 500, keywords: ["pricing"] },
          ],
        },
      ],
    };
    renderTab({ data: both });
    expect(screen.getByText("Competitors")).toBeInTheDocument();
    expect(screen.getByText("Topics")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Kong tracker" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Pricing tracker" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Pricing tracker, 1 mention" }));
    expect(screen.getByRole("region", { name: "Pricing tracker" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Kong tracker" })).not.toBeInTheDocument();
    expect(asked.at(-1)).toBe("pricing");
  });

  it("plays the recording from the mention's moment", async () => {
    const { onSeek } = renderTab();
    await userEvent.click(screen.getByRole("button", { name: "Play from 3:20, Priya" }));
    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek.mock.calls[0][0]).toMatchObject({ line: 4, offsetSeconds: 200 });
  });

  it("narrows to one keyword, and back", async () => {
    renderTab();
    await userEvent.click(screen.getByRole("button", { name: "Kong Gateway · 1" }));
    expect(screen.queryByText(/looking at/)).not.toBeInTheDocument();
    expect(screen.getByText(/What does/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Kong Gateway · 1" }));
    expect(screen.getByText(/looking at/)).toBeInTheDocument();
  });

  it("narrows to who said it", async () => {
    renderTab();
    await userEvent.click(screen.getByRole("button", { name: "Choreo Labs" }));
    expect(screen.getByText(/again, yes/)).toBeInTheDocument();
    expect(screen.queryByText(/looking at/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Everyone" }));
    expect(screen.getByText(/looking at/)).toBeInTheDocument();
  });

  it("says so when nothing came up, and when loading or failed", () => {
    renderTab({ data: { meetingId: 7, trackers: [] } });
    expect(screen.getByText(/None of the tracked keywords came up/)).toBeInTheDocument();
  });

  it("offers a retry when it failed", async () => {
    const onRetry = vi.fn();
    renderTab({ data: undefined, error: new Error("boom"), onRetry });
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("lists the materials found for the tracker's first keyword, to open or copy", async () => {
    search.data = {
      answer: null,
      sources: [
        { content: "", title: "Kong vs Choreo", page: 1, similarityScore: 0.9, documentId: "5", unitLabel: "Slide", fileExtension: "pptx", source: "drive", driveLink: "https://drive.example/5", nativeLink: "" },
      ],
      contents: [
        { contentId: 5, description: "Kong battlecard", createdOn: "2026-12-01 00:00:00.000000", contentType: "document", contentSubtype: "Battlecard" },
      ],
    };
    renderTab();
    expect(asked.at(-1)).toBe("Kong");
    expect(screen.getByText("Kong battlecard")).toBeInTheDocument();
    expect(screen.getByText("Battlecard")).toBeInTheDocument();
    expect(screen.getByText(/1 resource$/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Kong battlecard in/ })).toHaveAttribute("href", "https://drive.example/5");
    expect(screen.getByRole("link", { name: /Search .* for “Kong”/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Copy link to Kong battlecard" }));
    expect(writeToClipboard).toHaveBeenCalledWith("https://drive.example/5");
    expect(opened).toHaveBeenCalledWith(1);
  });

  it("reports the copy only once the link is on the clipboard, and says when it could not be copied", async () => {
    search.data = {
      answer: null,
      sources: [
        { content: "", title: "Kong vs Choreo", page: 1, similarityScore: 0.9, documentId: "5", unitLabel: "Slide", fileExtension: "pptx", source: "drive", driveLink: "https://drive.example/5", nativeLink: "" },
      ],
      contents: [{ contentId: 5, description: "Kong battlecard", createdOn: "2026-12-01 00:00:00.000000", contentType: "document", contentSubtype: "Battlecard" }],
    };
    opened.mockClear();
    writeToClipboard.mockRejectedValueOnce(new Error("Clipboard is blocked"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderTab();
    await userEvent.click(screen.getByRole("button", { name: "Copy link to Kong battlecard" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be copied/);
    expect(opened).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith("Trackers tab: copying a Flight Deck link failed", expect.objectContaining({ documentId: "5" }));
    expect(JSON.stringify(warn.mock.calls)).not.toContain("drive.example");
    warn.mockRestore();

    await userEvent.click(screen.getByRole("button", { name: "Copy link to Kong battlecard" }));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("reports an open of a Flight Deck item, once per click", async () => {
    search.data = {
      answer: null,
      sources: [
        { content: "", title: "Kong vs Choreo", page: 1, similarityScore: 0.9, documentId: "5", unitLabel: "Slide", fileExtension: "pptx", source: "drive", driveLink: "https://drive.example/5", nativeLink: "" },
      ],
      contents: [{ contentId: 5, description: "Kong battlecard", createdOn: "2026-12-01 00:00:00.000000", contentType: "document", contentSubtype: "Battlecard" }],
    };
    renderTab();
    const link = screen.getByRole("link", { name: /Open Kong battlecard in/ });
    link.addEventListener("click", (e) => e.preventDefault());
    await userEvent.click(link);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledWith(1);
  });

  it("does not mark Kong inside an exclusion phrase", () => {
    const data: CallTrackers = {
      meetingId: 7,
      trackers: [
        {
          tracker: { ...tracker(1, "Kong", ["Kong"]), exclusions: ["Hong Kong"] },
          count: 1,
          keywords: [{ keyword: "Kong", count: 1 }],
          mentions: [
            { transcriptName: "t", line: 1, speaker: "Jane Doe", authorRole: "CUSTOMER", text: "Our Hong Kong team uses Kong.", offsetSeconds: 5, keywords: ["Kong"] },
          ],
        },
      ],
    };
    renderTab({ data });
    const marked = Array.from(document.querySelectorAll("mark")).map((m) => m.textContent);
    expect(marked).toEqual(["Kong"]);
  });

  it("says when a keyword has no materials", () => {
    search.data = { answer: null, sources: [], contents: [] };
    renderTab();
    expect(screen.getByText(/Nothing found for “Kong”/)).toBeInTheDocument();
  });

  it("says when the search is not available", () => {
    search.error = new Error("down");
    renderTab();
    expect(screen.getByText(/search is not available right now/)).toBeInTheDocument();
  });
});
