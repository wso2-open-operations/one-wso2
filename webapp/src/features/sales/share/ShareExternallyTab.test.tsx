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

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ShareExternallyTab from "./ShareExternallyTab";
import type { CallShares, ShareLink } from "./shareTypes";

// Invented inputs for these tests only.
const LINK: ShareLink = {
  id: 5,
  url: "https://share.example.com/s/abc123",
  recordingIds: [11],
  includeTranscript: true,
  includeSmartNotes: false,
  expiresAt: "2099-12-09T18:29:59Z",
  createdBy: "am@example.com",
  createdAt: "2026-11-25T10:00:00Z",
};
const TWO_PARTS: CallShares = {
  recordings: [
    { id: 11, startTime: "2026-11-24T10:00:00Z", endTime: "2026-11-24T10:20:00Z", state: "ATTACHED" },
    { id: 12, startTime: "2026-11-24T10:30:00Z", endTime: "2026-11-24T11:00:00Z", state: "ATTACHED" },
  ],
  hasTranscript: true,
  hasSmartNotes: false,
  links: [],
};

const create = vi.fn();
const turnOff = vi.fn();
const showSuccess = vi.fn();
const showError = vi.fn();
vi.mock("./useShares", () => ({
  useCreateShare: () => ({ mutateAsync: create, isPending: false }),
  useTurnOffShare: () => ({ mutateAsync: turnOff, isPending: false, variables: undefined }),
}));
vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showSuccess, showError }),
}));

const writeText = vi.fn(async () => {});
beforeEach(() => {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  create.mockResolvedValue({ ...LINK, id: 6, url: "https://share.example.com/s/new" });
  turnOff.mockResolvedValue(undefined);
});
afterEach(() => vi.clearAllMocks());

describe("ShareExternallyTab", () => {
  it("makes a link for the parts and items chosen, and copies it", async () => {
    render(<ShareExternallyTab meetingId={7} shares={TWO_PARTS} />);

    const smartNotes = screen.getByRole("checkbox", { name: "Smart notes" });
    expect(smartNotes).toBeDisabled();
    // Off until chosen: once shared, the transcript is readable by anyone with the link.
    const transcript = screen.getByRole("checkbox", { name: "Transcript" });
    expect(transcript).not.toBeChecked();
    expect(screen.queryByText(/Anyone with the link can read these/)).not.toBeInTheDocument();
    fireEvent.click(transcript);
    expect(screen.getByText(/Anyone with the link can read these/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: /Part 2/ }));
    fireEvent.click(screen.getByRole("button", { name: "Create link" }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    const body = create.mock.calls[0][0];
    expect(body.recordingIds).toEqual([11]);
    expect(body.includeTranscript).toBe(true);
    expect(body.includeSmartNotes).toBe(false);
    expect(body.expiresInHours).toBe(24);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://share.example.com/s/new"));
    expect(await screen.findByText(/Link created and copied/)).toBeInTheDocument();
  });

  it("offers 24, 36 and 48 hours only, and sends the one picked", async () => {
    render(<ShareExternallyTab meetingId={7} shares={TWO_PARTS} />);
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Link lasts" }));
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["24 hours", "36 hours", "48 hours"]);
    fireEvent.click(screen.getByRole("option", { name: "48 hours" }));
    fireEvent.click(screen.getByRole("button", { name: "Create link" }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0].expiresInHours).toBe(48);
    expect(create.mock.calls[0][0].includeTranscript).toBe(false);
    expect(create.mock.calls[0][0].includeSmartNotes).toBe(false);
  });

  it("says the link was not copied when the browser refuses", async () => {
    writeText.mockRejectedValueOnce(new Error("not allowed"));
    render(<ShareExternallyTab meetingId={7} shares={TWO_PARTS} />);
    fireEvent.click(screen.getByRole("button", { name: "Create link" }));
    expect(await screen.findByText(/Link created. Copy it below/)).toBeInTheDocument();
    expect(screen.queryByText(/Link created and copied/)).not.toBeInTheDocument();
    expect(screen.getByText("https://share.example.com/s/new")).toBeInTheDocument();
    expect(showError).toHaveBeenCalledWith("The link could not be copied. Select it and copy it instead.");
  });

  it("shows why a link could not be made", async () => {
    create.mockRejectedValueOnce(new Error("Sharing is not set up"));
    render(<ShareExternallyTab meetingId={7} shares={TWO_PARTS} />);
    fireEvent.click(screen.getByRole("button", { name: "Create link" }));
    await waitFor(() => expect(showError).toHaveBeenCalledTimes(1));
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByText(/Link created/)).not.toBeInTheDocument();
  });

  it("explains a call with no recording to share", () => {
    render(<ShareExternallyTab meetingId={7} shares={{ ...TWO_PARTS, recordings: [] }} />);
    expect(screen.getByText("This call has no recording to share yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create link" })).toBeDisabled();
  });

  it("leaves out links that have expired", () => {
    const expired = { ...LINK, id: 9, url: "https://share.example.com/s/old", expiresAt: "2020-01-01T00:00:00Z" };
    render(<ShareExternallyTab meetingId={7} shares={{ ...TWO_PARTS, links: [expired, LINK] }} />);
    expect(screen.queryByText(expired.url)).not.toBeInTheDocument();
    expect(screen.getByText(LINK.url)).toBeInTheDocument();
  });

  it("says when the links could not be refreshed, and keeps showing them", () => {
    render(<ShareExternallyTab meetingId={7} shares={{ ...TWO_PARTS, links: [LINK] }} refreshError={new Error("x")} />);
    expect(screen.getByText(/The links could not be refreshed/)).toBeInTheDocument();
    expect(screen.getByText(LINK.url)).toBeInTheDocument();
  });

  it("sends no parts when every part is chosen, meaning the whole recording", async () => {
    render(<ShareExternallyTab meetingId={7} shares={TWO_PARTS} />);
    fireEvent.click(screen.getByRole("button", { name: "Create link" }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0].recordingIds).toEqual([]);
  });

  it("will not make a link with no part chosen", () => {
    render(<ShareExternallyTab meetingId={7} shares={TWO_PARTS} />);
    fireEvent.click(screen.getByRole("checkbox", { name: /Part 1/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Part 2/ }));
    expect(screen.getByText("Pick at least one part.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create link" })).toBeDisabled();
  });

  it("offers no part choice for a call recorded in one go", () => {
    render(<ShareExternallyTab meetingId={7} shares={{ ...TWO_PARTS, recordings: [TWO_PARTS.recordings[0]] }} />);
    expect(screen.queryByRole("checkbox", { name: /Part/ })).not.toBeInTheDocument();
  });

  it("lists the links, and turns one off only after a second click", async () => {
    render(<ShareExternallyTab meetingId={7} shares={{ ...TWO_PARTS, links: [LINK] }} />);
    const row = screen.getByText(LINK.url).closest("div.MuiPaper-root") as HTMLElement;
    expect(within(row).getByText("Part 1")).toBeInTheDocument();
    expect(within(row).getByText("Transcript")).toBeInTheDocument();
    expect(within(row).queryByText("Smart notes")).not.toBeInTheDocument();
    expect(within(row).getByText(/made by am@example.com/)).toBeInTheDocument();

    fireEvent.click(within(row).getByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(LINK.url));

    fireEvent.click(within(row).getByRole("button", { name: "Turn off" }));
    expect(turnOff).not.toHaveBeenCalled();
    fireEvent.click(within(row).getByRole("button", { name: "Turn off now" }));
    await waitFor(() => expect(turnOff).toHaveBeenCalledWith(5));
    expect(showSuccess).toHaveBeenCalledWith(
      "Link turned off. Nobody can open it now; anyone already watching loses access within 15 minutes.",
    );
  });

  it("keeps a link's buttons when turning it off fails", async () => {
    turnOff.mockRejectedValueOnce(new Error("Request failed"));
    render(<ShareExternallyTab meetingId={7} shares={{ ...TWO_PARTS, links: [LINK] }} />);
    const row = screen.getByText(LINK.url).closest("div.MuiPaper-root") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Turn off" }));
    fireEvent.click(within(row).getByRole("button", { name: "Turn off now" }));
    await waitFor(() => expect(showError).toHaveBeenCalledTimes(1));
    expect(showSuccess).not.toHaveBeenCalled();
    expect(within(row).getByRole("button", { name: "Turn off now" })).toBeEnabled();
  });

  it("says when there are no links yet", () => {
    render(<ShareExternallyTab meetingId={7} shares={TWO_PARTS} />);
    expect(screen.getByText("No links yet.")).toBeInTheDocument();
  });
});
