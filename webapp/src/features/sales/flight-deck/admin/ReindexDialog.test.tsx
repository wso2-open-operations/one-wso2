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
import type { ReindexEstimate } from "./smartSearchAdmin";

vi.setConfig({ testTimeout: 20_000 });

const mocks = vi.hoisted(() => ({ estimate: {} as Record<string, unknown>, refetch: vi.fn(), start: vi.fn() }));
// Mocked: the Asgardeo package does not resolve under vitest's ESM loader.
vi.mock("../api/useSmartSearchAdmin", async (original) => ({
  ...(await original<typeof import("../api/useSmartSearchAdmin")>()),
  useReindexEstimate: () => ({ ...mocks.estimate, refetch: mocks.refetch }),
  useStartReindex: () => ({ mutateAsync: mocks.start, isPending: false }),
}));

import ReindexDialog from "./ReindexDialog";

const estimate = (over: Partial<ReindexEstimate> = {}): ReindexEstimate => ({ itemsToReindex: 1200, estimatedMinutes: 150, running: false, ...over });
const loaded = (over: Partial<ReindexEstimate> = {}) => ({ data: estimate(over), isPending: false, isError: false, error: null });
const open = () => {
  const onClose = vi.fn();
  const onStarted = vi.fn();
  render(<ReindexDialog onClose={onClose} onStarted={onStarted} />);
  return { onClose, onStarted };
};
const startButton = () => screen.getByRole("button", { name: "Index everything again" });

beforeEach(() => {
  mocks.estimate = loaded();
  mocks.refetch.mockReset();
  mocks.start.mockReset();
});

describe("what is shown before it is started", () => {
  it("says it costs money and takes time, to be done only when really needed, with how many and how long", () => {
    open();
    expect(screen.getByText(/costs money and takes time, so only do it if it is really needed/)).toBeInTheDocument();
    expect(screen.getByText(/what is indexed now, what is not indexed yet and what failed/)).toBeInTheDocument();
    expect(screen.getByText("1200 items will be indexed.")).toBeInTheDocument();
    expect(screen.getByText(/at least about 2 hours 30 minutes, and longer if Google is slow/)).toBeInTheDocument();
    expect(screen.getByText(/An item that fails is taken out of search and listed under Unindexed Content with the reason/)).toBeInTheDocument();
    expect(startButton()).toBeEnabled();
  });

  it("asks for nothing to be typed and offers no limit", () => {
    open();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
  });

  it("says 'item' for one", () => {
    mocks.estimate = loaded({ itemsToReindex: 1 });
    open();
    expect(screen.getByText("1 item will be indexed.")).toBeInTheDocument();
  });

  it("does not make up a time it could not work out", () => {
    mocks.estimate = loaded({ estimatedMinutes: null });
    open();
    expect(screen.getByText(/It can take several hours/)).toBeInTheDocument();
    expect(screen.queryByText(/at least about/)).not.toBeInTheDocument();
  });

  it("shows a wait while it works out what this involves, and cannot be started then", () => {
    mocks.estimate = { data: undefined, isPending: true, isError: false, error: null };
    open();
    expect(screen.getByLabelText("Working out what this involves")).toBeInTheDocument();
    expect(startButton()).toBeDisabled();
  });

  it("says so when it could not work that out, offers to try again, and cannot be started", async () => {
    mocks.estimate = { data: undefined, isPending: false, isError: true, error: new HttpError("u", 500, "") };
    const user = userEvent.setup();
    open();
    expect(screen.getByText(/can't be started yet/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalled();
    expect(startButton()).toBeDisabled();
  });

  it("says that Smart Search is switched off, when it answers not found", () => {
    mocks.estimate = { data: undefined, isPending: false, isError: true, error: new HttpError("u", 404, "") };
    open();
    expect(screen.getByText(/switched off/)).toBeInTheDocument();
    expect(startButton()).toBeDisabled();
  });

  it("says there is nothing to index when nothing can be indexed, and cannot be started", () => {
    mocks.estimate = loaded({ itemsToReindex: 0 });
    open();
    expect(screen.getByText(/nothing that can be indexed/)).toBeInTheDocument();
    expect(screen.queryByText(/will be indexed\./)).not.toBeInTheDocument();
    expect(startButton()).toBeDisabled();
  });

  it("says when a run is already going, and cannot be started", () => {
    mocks.estimate = loaded({ running: true });
    open();
    expect(screen.getByText(/already going/)).toBeInTheDocument();
    expect(startButton()).toBeDisabled();
  });
});

describe("starting it", () => {
  it("starts with one click, and tells the page it started", async () => {
    mocks.start.mockResolvedValue({ started: true, reason: null, items: 1200 });
    const user = userEvent.setup();
    const { onStarted } = open();
    await user.click(startButton());
    expect(mocks.start).toHaveBeenCalledTimes(1);
    expect(onStarted).toHaveBeenCalledWith({ started: true, reason: null, items: 1200 });
  });

  it("keeps the question open and says why when it was not started", async () => {
    mocks.start.mockResolvedValue({ started: false, reason: "An indexing run is already going. Wait for it to finish.", items: 0 });
    const user = userEvent.setup();
    const { onStarted } = open();
    await user.click(startButton());
    expect(await screen.findByText("An indexing run is already going. Wait for it to finish.")).toBeInTheDocument();
    expect(onStarted).not.toHaveBeenCalled();
  });

  it("shows the server's words when the request fails, and keeps the question open", async () => {
    mocks.start.mockRejectedValue(new HttpError("u", 400, "Something the server said."));
    const user = userEvent.setup();
    const { onStarted } = open();
    await user.click(startButton());
    expect(await screen.findByText("Something the server said.")).toBeInTheDocument();
    expect(onStarted).not.toHaveBeenCalled();
  });

  it("can be closed without starting anything", async () => {
    const user = userEvent.setup();
    const { onClose } = open();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(mocks.start).not.toHaveBeenCalled();
  });
});
