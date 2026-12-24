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
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { HttpError } from "@api/http";
import type { SmartSearchResponse } from "@features/sales/smartSearch/api/smartSearchTypes";
import type { CallTrackers, TrackerMention } from "../types";

const search: { data: SmartSearchResponse | undefined; isLoading: boolean; error: unknown } = {
  data: undefined,
  isLoading: false,
  error: null,
};
const asked: string[] = [];
// Whether Smart Search is connected, as the deployment's config says.
const backend = { connected: true };
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isSmartSearchBackendConfigured: () => backend.connected,
}));
// Per keyword answers, for a test that wants the searches to differ; a keyword not listed gets `search`.
const searchBy = new Map<string, { data?: SmartSearchResponse; isLoading?: boolean; error?: unknown }>();
vi.mock("@features/sales/smartSearch/api/useSmartSearch", () => ({
  useSmartSearchSourcesFor: (keywords: string[]) => {
    asked.push(...keywords);
    // Fresh objects each call, as a query hook returns them when its data changes.
    return keywords.map((k) => ({ ...search, ...searchBy.get(k) }));
  },
}));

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
  scope: "SHARED" as "PRIVATE" | "SHARED",
  mine: false,
  canEdit: false,
  scanPending: false,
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

// Kong, a competitor, and Pricing, a topic.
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

const kongContent = (): SmartSearchResponse["contents"] => [
  { contentId: 5, description: "Kong battlecard", createdOn: "2026-12-01 00:00:00.000000", contentType: "document", contentSubtype: "Battlecard" },
];
const kongSource = (over: Partial<SmartSearchResponse["sources"][number]>): SmartSearchResponse["sources"][number] => ({
  content: "",
  title: "Kong vs Choreo",
  page: 1,
  similarityScore: 0.9,
  documentId: "5",
  unitLabel: "Slide",
  fileExtension: "pptx",
  source: "drive",
  driveLink: "https://docs.google.com/document/d/5/edit",
  nativeLink: "",
  ...over,
});
const driveResult: SmartSearchResponse = { answer: null, sources: [kongSource({})], contents: kongContent() };
const slidesResult: SmartSearchResponse = {
  answer: null,
  sources: [kongSource({ driveLink: "https://docs.google.com/presentation/d/fake-deck-id/edit", page: 2 })],
  contents: kongContent(),
};
const docsResult: SmartSearchResponse = {
  answer: null,
  sources: [
    kongSource({ driveLink: "https://docs.google.com/document/d/fake-doc-id/edit", unitLabel: "Page", fileExtension: "docx" }),
  ],
  contents: kongContent(),
};

const renderTab = (props: Partial<Parameters<typeof CallTrackersTab>[0]> = {}, entry = "/sales/meetings/7") => {
  const onSeek = vi.fn<(m: TrackerMention) => void>();
  render(
    <MemoryRouter initialEntries={[entry]}>
      <CallTrackersTab data={kong} isLoading={false} error={null} onSeek={onSeek} {...props} />
    </MemoryRouter>,
  );
  return { onSeek };
};

beforeEach(() => {
  search.data = undefined;
  search.isLoading = false;
  search.error = null;
  backend.connected = true;
  asked.length = 0;
  searchBy.clear();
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
    expect(within(section).getByRole("link", { name: /All Kong calls in Trackers/ })).toHaveAttribute(
      "href",
      "/sales/trackers?tracker=1",
    );
  });

  it("marks a private tracker with a chip that says only the user sees it", async () => {
    const data: CallTrackers = {
      ...kong,
      trackers: [{ ...kong.trackers[0], tracker: { ...kong.trackers[0].tracker, scope: "PRIVATE", mine: true } }],
    };
    renderTab({ data });
    const section = screen.getByRole("region", { name: "Kong tracker" });
    const chip = within(section).getByLabelText(/Private tracker/);
    expect(chip).toHaveTextContent("Private");
    await userEvent.hover(chip);
    expect(await screen.findByText("Only you can see this tracker")).toBeInTheDocument();
  });

  it("shows a Checking past calls chip only on a tracker that is still being checked", () => {
    renderTab();
    expect(screen.queryByText("Checking past calls")).not.toBeInTheDocument();
    cleanup();
    const data: CallTrackers = {
      ...kong,
      trackers: [{ ...kong.trackers[0], tracker: { ...kong.trackers[0].tracker, scanPending: true } }],
    };
    renderTab({ data });
    const section = screen.getByRole("region", { name: "Kong tracker" });
    expect(within(section).getByText("Checking past calls")).toBeInTheDocument();
  });

  it("promises no time for a new call's mentions", () => {
    renderTab({ data: { meetingId: 7, trackers: [] } });
    expect(screen.getByText(/soon after its transcript is stored/)).toBeInTheDocument();
    expect(screen.queryByText(/minutes/)).not.toBeInTheDocument();
  });

  it("shows no private chip on a shared tracker", () => {
    renderTab();
    const section = screen.getByRole("region", { name: "Kong tracker" });
    expect(within(section).queryByText("Private")).not.toBeInTheDocument();
  });

  it("counts the trackers, mentions and what the customer said", () => {
    renderTab();
    expect(screen.getByText((_, el) => el?.tagName === "P" && el.textContent === "1 tracker · 3 mentions · 2 by the prospect")).toBeInTheDocument();
  });

  it("groups the trackers by type and shows the one picked", async () => {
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

  it("falls back to the first tracker when the picked one drops out of a refresh", async () => {
    const onSeek = vi.fn<(m: TrackerMention) => void>();
    const ui = (data: CallTrackers) => (
      <MemoryRouter>
        <CallTrackersTab data={data} isLoading={false} error={null} onSeek={onSeek} />
      </MemoryRouter>
    );
    const { rerender } = render(ui(both));
    await userEvent.click(screen.getByRole("button", { name: "Pricing tracker, 1 mention" }));
    expect(screen.getByRole("region", { name: "Pricing tracker" })).toBeInTheDocument();
    expect(asked.at(-1)).toBe("pricing");

    // A finished scan can remove the tracker that was picked: Kong, the one left, is shown.
    rerender(ui({ ...kong, trackers: [...kong.trackers] }));
    expect(screen.getByRole("region", { name: "Kong tracker" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Pricing tracker" })).not.toBeInTheDocument();
    expect(asked.slice(-2)).toEqual(["Kong", "Kong Gateway"]);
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

  it("drops the keyword filter when a refresh no longer lists the picked keyword", async () => {
    const onSeek = vi.fn<(m: TrackerMention) => void>();
    const ui = (data: CallTrackers) => (
      <MemoryRouter>
        <CallTrackersTab data={data} isLoading={false} error={null} onSeek={onSeek} />
      </MemoryRouter>
    );
    const { rerender } = render(ui(kong));
    await userEvent.click(screen.getByRole("button", { name: "Kong Gateway · 1" }));
    expect(screen.queryByText(/looking at/)).not.toBeInTheDocument();

    const entry = kong.trackers[0];
    rerender(
      ui({
        ...kong,
        trackers: [
          {
            ...entry,
            count: 2,
            keywords: [{ keyword: "Kong", count: 2 }],
            mentions: entry.mentions.slice(0, 2),
          },
        ],
      }),
    );
    expect(screen.getByText(/looking at/)).toBeInTheDocument();
    expect(screen.getByText(/again, yes/)).toBeInTheDocument();
  });

  it("narrows to who said it", async () => {
    renderTab();
    await userEvent.click(screen.getByRole("button", { name: "Choreo Labs 1" }));
    expect(screen.getByText(/again, yes/)).toBeInTheDocument();
    expect(screen.queryByText(/looking at/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Everyone 3" }));
    expect(screen.getByText(/looking at/)).toBeInTheDocument();
  });

  it("says so when nothing came up", () => {
    renderTab({ data: { meetingId: 7, trackers: [] } });
    expect(screen.getByText(/None of the tracked keywords came up/)).toBeInTheDocument();
  });

  it("shows a skeleton while loading, and neither the empty message nor a tracker", () => {
    renderTab({ data: undefined, isLoading: true });
    expect(document.querySelectorAll(".MuiSkeleton-root")).toHaveLength(3);
    expect(screen.queryByText(/None of the tracked keywords came up/)).not.toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("offers a retry when it failed", async () => {
    const onRetry = vi.fn();
    renderTab({ data: undefined, error: new Error("boom"), onRetry });
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it("lists the materials found for the tracker's keywords, to preview or open", () => {
    search.data = driveResult;
    renderTab();
    expect(asked).toContain("Kong");
    expect(screen.getByText("Kong battlecard")).toBeInTheDocument();
    expect(screen.getByText("Battlecard")).toBeInTheDocument();
    expect(screen.getByText(/1 resource$/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Kong battlecard in/ })).toHaveAttribute("href", "https://docs.google.com/document/d/5/edit");
    expect(screen.getByRole("button", { name: "Preview Kong battlecard" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "“Kong”" })).toHaveAttribute("href", expect.stringContaining("Kong"));
    expect(screen.getByRole("link", { name: "“Kong Gateway”" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Copy/ })).not.toBeInTheDocument();
  });

  it("previews a Google Slides item in a dialog titled by the item, framing the embed address", async () => {
    search.data = slidesResult;
    renderTab();
    await userEvent.click(screen.getByRole("button", { name: "Preview Kong battlecard" }));
    const dialog = await screen.findByRole("dialog", { name: /Kong battlecard/ });
    const frame = within(dialog).getByTitle("Preview of Kong battlecard");
    expect(frame.tagName).toBe("IFRAME");
    expect(frame).toHaveAttribute("src", "https://docs.google.com/presentation/d/fake-deck-id/embed?slide=2");
  });

  it("previews a Google Docs item by framing its preview address", async () => {
    search.data = docsResult;
    renderTab();
    await userEvent.click(screen.getByRole("button", { name: "Preview Kong battlecard" }));
    const frame = within(await screen.findByRole("dialog")).getByTitle("Preview of Kong battlecard");
    expect(frame).toHaveAttribute("src", "https://docs.google.com/document/d/fake-doc-id/preview");
  });

  it("shows the note and the Open link, with no frame, for an item that cannot be framed", async () => {
    // A Drive file opens in a new tab but is not one of the document types that can be framed.
    search.data = {
      ...driveResult,
      sources: [kongSource({ driveLink: "https://drive.google.com/file/d/5/view" })],
    };
    renderTab();
    await userEvent.click(screen.getByRole("button", { name: "Preview Kong battlecard" }));
    const dialog = await screen.findByRole("dialog", { name: /Kong battlecard/ });
    expect(dialog.querySelector("iframe")).toBeNull();
    expect(within(dialog).getByText(/new tab/i)).toBeInTheDocument();
  });

  it("closes the preview with the close button, and leaves the tab as it was", async () => {
    search.data = slidesResult;
    const { onSeek } = renderTab();
    await userEvent.click(screen.getByRole("button", { name: "Preview Kong battlecard" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Close preview" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onSeek).not.toHaveBeenCalled();
    expect(screen.getByRole("region", { name: "Kong tracker" })).toBeInTheDocument();
  });

  it("reports an open once each time a preview is opened", async () => {
    search.data = slidesResult;
    renderTab();
    await userEvent.click(screen.getByRole("button", { name: "Preview Kong battlecard" }));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledWith(1);
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Close preview" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(opened).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Preview Kong battlecard" }));
    expect(opened).toHaveBeenCalledTimes(2);
  });

  it("reports an open of a Flight Deck item, once per click", async () => {
    search.data = {
      answer: null,
      sources: [
        { content: "", title: "Kong vs Choreo", page: 1, similarityScore: 0.9, documentId: "5", unitLabel: "Slide", fileExtension: "pptx", source: "drive", driveLink: "https://docs.google.com/document/d/5/edit", nativeLink: "" },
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

  it("reports an open of a Flight Deck item by a middle-click, and not by another button", () => {
    search.data = {
      answer: null,
      sources: [
        { content: "", title: "Kong vs Choreo", page: 1, similarityScore: 0.9, documentId: "5", unitLabel: "Slide", fileExtension: "pptx", source: "drive", driveLink: "https://docs.google.com/document/d/5/edit", nativeLink: "" },
      ],
      contents: [{ contentId: 5, description: "Kong battlecard", createdOn: "2026-12-01 00:00:00.000000", contentType: "document", contentSubtype: "Battlecard" }],
    };
    renderTab();
    const link = screen.getByRole("link", { name: /Open Kong battlecard in/ });
    fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
    expect(opened).not.toHaveBeenCalled();
    fireEvent(link, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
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

  it("keeps results with no document id apart, and replaces them when the results change", () => {
    const noId = (title: string, link: string) => kongSource({ documentId: "", title, driveLink: link });
    search.data = {
      answer: null,
      sources: [noId("Alpha", "https://docs.google.com/document/d/a"), noId("Beta", "https://docs.google.com/document/d/b")],
      contents: [],
    };
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    // A new call object each time, as a refetch gives one, so the tab re-renders with the new results.
    const ui = () => (
      <MemoryRouter>
        <CallTrackersTab
          data={{ ...kong, trackers: kong.trackers.map((t) => ({ ...t })) }}
          isLoading={false}
          error={null}
          onSeek={vi.fn()}
        />
      </MemoryRouter>
    );
    const { rerender } = render(ui());
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();

    search.data = {
      answer: null,
      sources: [noId("Gamma", "https://docs.google.com/document/d/c"), noId("Beta", "https://docs.google.com/document/d/b")],
      contents: [],
    };
    rerender(ui());
    expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
    expect(screen.getByText("Gamma")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();
    const keyWarnings = errors.mock.calls.filter((c) => String(c[0]).includes("same key"));
    errors.mockRestore();
    expect(keyWarnings).toHaveLength(0);
  });

  it("says when a keyword has no materials", () => {
    search.data = { answer: null, sources: [], contents: [] };
    renderTab();
    expect(screen.getByText(/Nothing found for “Kong”, “Kong Gateway” in/)).toBeInTheDocument();
  });

  it("names the config key, and not 'nothing found', when Smart Search is not connected", () => {
    backend.connected = false;
    renderTab();
    expect(screen.getByText("ONE_WSO2_SMART_SEARCH_BACKEND_URL")).toBeInTheDocument();
    expect(screen.queryByText(/Nothing found for/)).not.toBeInTheDocument();
  });

  it("says when the search is not available", () => {
    search.error = new Error("down");
    renderTab();
    expect(screen.getByText(/search is not available right now/)).toBeInTheDocument();
  });

  describe("who said it", () => {
    const withUnknown = (): CallTrackers => ({
      ...kong,
      trackers: [
        {
          ...kong.trackers[0],
          count: 4,
          keywords: [
            { keyword: "Kong", count: 3 },
            { keyword: "Kong Gateway", count: 1 },
          ],
          mentions: [
            ...kong.trackers[0].mentions,
            {
              transcriptName: "t",
              line: 12,
              speaker: "Sam",
              authorRole: "UNKNOWN",
              text: "Kong came up.",
              offsetSeconds: 900,
              keywords: ["Kong"],
            },
          ],
        },
      ],
    });

    it("offers Unknown only when the call has an unknown speaker's mention", () => {
      renderTab();
      expect(screen.queryByRole("button", { name: /^Unknown/ })).not.toBeInTheDocument();
    });

    it("counts each side so Everyone is their sum, and Unknown narrows to the unknown mentions", async () => {
      renderTab({ data: withUnknown() });
      expect(screen.getByRole("button", { name: "Everyone 4" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Prospect 2" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Choreo Labs 1" })).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Unknown 1" }));
      expect(screen.getByText(/came up/)).toBeInTheDocument();
      expect(screen.queryByText(/looking at/)).not.toBeInTheDocument();
    });

    it("counts follow the keyword filter", async () => {
      renderTab({ data: withUnknown() });
      await userEvent.click(screen.getByRole("button", { name: "Kong Gateway · 1" }));
      expect(screen.getByRole("button", { name: "Everyone 1" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Unknown 0" })).toBeInTheDocument();
    });

    it("goes back to everyone when a refresh leaves no unknown mention", async () => {
      const data = withUnknown();
      const ui = (d: CallTrackers) => (
        <MemoryRouter>
          <CallTrackersTab data={d} isLoading={false} error={null} onSeek={vi.fn()} />
        </MemoryRouter>
      );
      const { rerender } = render(ui(data));
      await userEvent.click(screen.getByRole("button", { name: "Unknown 1" }));
      rerender(ui({ ...kong, trackers: kong.trackers.map((t) => ({ ...t })) }));
      expect(screen.queryByRole("button", { name: /^Unknown/ })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Everyone 3" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByText(/looking at/)).toBeInTheDocument();
      // Unknown mentions coming back must not bring the Unknown filter back with them.
      rerender(ui({ ...data, trackers: data.trackers.map((t) => ({ ...t })) }));
      expect(screen.getByRole("button", { name: "Everyone 4" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Unknown 1" })).toHaveAttribute("aria-pressed", "false");
      expect(screen.getByText(/looking at/)).toBeInTheDocument();
    });
  });

  describe("From Flight Deck with several keywords", () => {
    const doc = (id: string, title: string): SmartSearchResponse => ({
      answer: null,
      sources: [
        kongSource({ documentId: id, title, fileExtension: "reference", driveLink: `https://vendor.example/page/${id}` }),
      ],
      contents: [],
    });

    it("searches every keyword and merges the rows, naming the keywords", () => {
      searchBy.set("Kong", { data: doc("1", "Kong deck") });
      searchBy.set("Kong Gateway", { data: doc("2", "Gateway guide") });
      renderTab();
      expect(asked).toEqual(["Kong", "Kong Gateway"]);
      expect(screen.getByText("Kong deck")).toBeInTheDocument();
      expect(screen.getByText("Gateway guide")).toBeInTheDocument();
      expect(screen.getByText(/Matched to/).textContent).toContain("Kong, Kong Gateway");
    });

    it("searches no more than four keywords", () => {
      const names = ["a", "b", "c", "d", "e"];
      const data: CallTrackers = {
        meetingId: 7,
        trackers: [{ ...kong.trackers[0], keywords: names.map((keyword) => ({ keyword, count: 1 })) }],
      };
      renderTab({ data });
      expect(asked).toEqual(["a", "b", "c", "d"]);
    });

    it("searches the tracker's name when it lists no keyword", () => {
      renderTab({ data: { meetingId: 7, trackers: [{ ...kong.trackers[0], keywords: [] }] } });
      expect(asked).toEqual(["Kong"]);
    });

    it("shows the rows found while another keyword is still loading, and the skeleton when there are none", () => {
      searchBy.set("Kong", { data: doc("1", "Kong deck") });
      searchBy.set("Kong Gateway", { isLoading: true });
      renderTab();
      expect(screen.getByText("Kong deck")).toBeInTheDocument();
      cleanup();
      searchBy.set("Kong", { isLoading: true });
      renderTab();
      expect(screen.queryByText("Kong deck")).not.toBeInTheDocument();
      expect(screen.queryByText(/Nothing found/)).not.toBeInTheDocument();
      // The skeleton rows stand in for the materials: the aside has three and no result row.
      const aside = screen.getByRole("complementary");
      expect(aside.querySelectorAll(".MuiSkeleton-root")).toHaveLength(3);
    });

    it("names a keyword that could not be searched instead of saying nothing was found for it", () => {
      searchBy.set("Kong", { data: { answer: null, sources: [], contents: [] } });
      searchBy.set("Kong Gateway", { error: new Error("down") });
      renderTab();
      const text = screen.getByText(/Nothing found for/).textContent ?? "";
      expect(text).toContain("Nothing found for “Kong” in");
      expect(text).not.toContain("Nothing found for “Kong”, “Kong Gateway”");
      expect(text).toContain("Couldn't search “Kong Gateway”.");
    });

    it("keeps the rows and notes the keyword that could not be searched", () => {
      searchBy.set("Kong", { data: doc("1", "Kong deck") });
      searchBy.set("Kong Gateway", { error: new Error("down") });
      renderTab();
      expect(screen.getByText("Kong deck")).toBeInTheDocument();
      expect(screen.getByText(/Couldn't search “Kong Gateway”/)).toBeInTheDocument();
    });

    it("keeps cached rows when every search errored", () => {
      searchBy.set("Kong", { data: doc("1", "Kong deck"), error: new Error("refetch failed") });
      searchBy.set("Kong Gateway", { error: new Error("down") });
      renderTab();
      expect(screen.getByText("Kong deck")).toBeInTheDocument();
      expect(screen.queryByText(/not available right now/)).not.toBeInTheDocument();
    });

    it("keeps a keyword's rows when a refetch failed, and does not list it as not searched", () => {
      searchBy.set("Kong", { data: doc("1", "Kong deck"), error: new Error("refetch failed") });
      searchBy.set("Kong Gateway", { data: doc("2", "Gateway guide") });
      renderTab();
      expect(screen.getByText("Kong deck")).toBeInTheDocument();
      expect(screen.getByText("Gateway guide")).toBeInTheDocument();
      expect(screen.queryByText(/Couldn't search/)).not.toBeInTheDocument();
    });

    it("says nothing was found, not that search is unavailable, when the only answer is cached and empty", () => {
      searchBy.set("Kong", { data: { answer: null, sources: [], contents: [] }, error: new Error("refetch failed") });
      searchBy.set("Kong Gateway", { error: new Error("down") });
      renderTab();
      expect(screen.queryByText(/not available right now/)).not.toBeInTheDocument();
      const text = screen.getByText(/Nothing found for/).textContent ?? "";
      expect(text).toContain("Nothing found for “Kong” in");
      expect(text).toContain("Couldn't search “Kong Gateway”.");
    });

    it("shows none of a keyword's cached rows once Flight Deck refused it, and names it as not searched", () => {
      searchBy.set("Kong", { data: doc("1", "Kong deck"), error: new HttpError("https://x.example/s", 403, "") });
      searchBy.set("Kong Gateway", { data: doc("2", "Gateway guide") });
      renderTab();
      expect(screen.queryByText("Kong deck")).not.toBeInTheDocument();
      expect(screen.getByText("Gateway guide")).toBeInTheDocument();
      expect(screen.getByText(/Couldn't search “Kong”/)).toBeInTheDocument();
    });

    it("keeps a keyword's cached rows after a server error", () => {
      searchBy.set("Kong", { data: doc("1", "Kong deck"), error: new HttpError("https://x.example/s", 503, "") });
      renderTab();
      expect(screen.getByText("Kong deck")).toBeInTheDocument();
      expect(screen.queryByText(/Couldn't search/)).not.toBeInTheDocument();
    });

    it("uses one search for keywords that differ only in case or spacing, keeping the first spelling", () => {
      const data: CallTrackers = {
        meetingId: 7,
        trackers: [
          {
            ...kong.trackers[0],
            keywords: ["API Manager", "api manager ", "Gateway"].map((keyword) => ({ keyword, count: 1 })),
          },
        ],
      };
      renderTab({ data });
      expect(asked).toEqual(["API Manager", "Gateway"]);
    });

    it("reports a failure only when every search failed", () => {
      searchBy.set("Kong", { error: new Error("down") });
      searchBy.set("Kong Gateway", { data: doc("2", "Gateway guide") });
      renderTab();
      expect(screen.getByText("Gateway guide")).toBeInTheDocument();
      expect(screen.queryByText(/not available right now/)).not.toBeInTheDocument();
      cleanup();
      searchBy.set("Kong Gateway", { error: new Error("down") });
      renderTab();
      expect(screen.getByText(/not available right now/)).toBeInTheDocument();
    });
  });

  describe("the tracker a link names (?tracker=)", () => {
    it("opens on the named tracker", () => {
      renderTab({ data: both }, "/sales/meetings/7?tab=trackers&tracker=2");
      expect(screen.getByRole("region", { name: "Pricing tracker" })).toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Kong tracker" })).not.toBeInTheDocument();
    });

    it.each([["99"], ["abc"], [""]])("opens on the first tracker when the address names %j", (id) => {
      renderTab({ data: both }, `/sales/meetings/7?tab=trackers&tracker=${id}`);
      expect(screen.getByRole("region", { name: "Kong tracker" })).toBeInTheDocument();
    });

    it("says so, and which tracker is shown, when the call does not list the named one", () => {
      renderTab({ data: both }, "/sales/meetings/7?tab=trackers&tracker=99");
      expect(screen.getByRole("region", { name: "Kong tracker" })).toBeInTheDocument();
      expect(screen.getByText(/no mentions in this call, or it is not available to you\. Showing Kong instead/)).toBeInTheDocument();
    });

    it.each([["2"], ["abc"], [""]])("shows no notice when the address names %j", (id) => {
      renderTab({ data: both }, `/sales/meetings/7?tab=trackers&tracker=${id}`);
      expect(screen.queryByText(/not available to you/)).not.toBeInTheDocument();
    });

    it("shows no notice when no tracker is named", () => {
      renderTab({ data: both });
      expect(screen.queryByText(/not available to you/)).not.toBeInTheDocument();
    });

    it("opens on the first tracker when none is named", () => {
      renderTab({ data: both });
      expect(screen.getByRole("region", { name: "Kong tracker" })).toBeInTheDocument();
    });
  });
});
