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

const mocks = vi.hoisted(() => ({ stop: vi.fn() }));
// Mocked: the Asgardeo package does not resolve under vitest's ESM loader.
vi.mock("../api/useSmartSearchAdmin", async (original) => ({
  ...(await original<typeof import("../api/useSmartSearchAdmin")>()),
  useStopReindex: () => ({ mutateAsync: mocks.stop, isPending: false }),
}));

import ReindexProgressAlert from "./ReindexProgressAlert";

beforeEach(() => {
  mocks.stop.mockReset();
});

describe("how far indexing everything again has got", () => {
  it("says how many are done, and shows the bar", () => {
    render(<ReindexProgressAlert progress={{ total: 40, done: 10, failed: 0, stopping: false }} />);
    expect(screen.getByText("Indexing everything again: 10 of 40 done.")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Indexing everything again" })).toHaveAttribute("aria-valuenow", "25");
    expect(screen.getByText(/Search keeps working meanwhile/)).toBeInTheDocument();
  });

  it("counts what could not be finished as gone through, and says so", () => {
    render(<ReindexProgressAlert progress={{ total: 40, done: 10, failed: 2, stopping: false }} />);
    expect(screen.getByText("Indexing everything again: 12 of 40 done, 2 could not be finished.")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "30");
  });

  it("asks it to stop, once, and keeps saying so until the list says it, telling the page to read it again", async () => {
    mocks.stop.mockResolvedValue(true);
    const onStopAsked = vi.fn();
    const user = userEvent.setup();
    render(<ReindexProgressAlert progress={{ total: 40, done: 10, failed: 0, stopping: false }} onStopAsked={onStopAsked} />);
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(mocks.stop).toHaveBeenCalledTimes(1);
    expect(onStopAsked).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Stopping…" })).toBeDisabled();
    expect(screen.getByText(/what is already being indexed will finish first/)).toBeInTheDocument();
  });

  it("says so when there was no run left to stop, and lets the page read the list again", async () => {
    mocks.stop.mockResolvedValue(false);
    const onStopAsked = vi.fn();
    const user = userEvent.setup();
    render(<ReindexProgressAlert progress={{ total: 40, done: 10, failed: 0, stopping: false }} onStopAsked={onStopAsked} />);
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(await screen.findByText("No run is going any more.")).toBeInTheDocument();
    expect(onStopAsked).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Stop" })).toBeEnabled();
  });

  it("says it is stopping, and cannot be asked again", () => {
    render(<ReindexProgressAlert progress={{ total: 40, done: 10, failed: 0, stopping: true }} />);
    expect(screen.getByText(/what is already being indexed will finish first/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stopping…" })).toBeDisabled();
  });

  it("shows the server's words when stopping fails", async () => {
    mocks.stop.mockRejectedValue(new HttpError("u", 403, "Not allowed."));
    const user = userEvent.setup();
    render(<ReindexProgressAlert progress={{ total: 40, done: 10, failed: 0, stopping: false }} />);
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(await screen.findByText("Not allowed.")).toBeInTheDocument();
  });

  it("does not divide by nothing", () => {
    render(<ReindexProgressAlert progress={{ total: 0, done: 0, failed: 0, stopping: false }} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
  });
});
