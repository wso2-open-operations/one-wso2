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


// The dialog that goes through states not on their country's list, one at a time.

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StateDialog from "./StateDialog";
import type { PendingState } from "../rules/model";

const INDIA: PendingState = {
  key: "state|tn|country is India",
  value: "TN",
  country: "India",
  suggestion: "Tamil Nadu",
  options: ["Kerala", "Tamil Nadu"],
  rows: 3,
};
const US: PendingState = {
  key: "state|tn|country is United States",
  value: "TN",
  country: "United States",
  options: ["Tennessee", "Texas"],
  rows: 1,
};

function renderDialog(pending: PendingState[]) {
  const props = { open: true, pending, onAnswer: vi.fn(), onClose: vi.fn() };
  render(<StateDialog {...props} />);
  return props;
}

describe("StateDialog", () => {
  it("shows the state, its country and the suggestion, and takes it in one click", async () => {
    const user = userEvent.setup();
    const props = renderDialog([INDIA, US]);
    expect(screen.getByText(/India · 3 rows/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Use Tamil Nadu" }));
    expect(props.onAnswer).toHaveBeenCalledWith(INDIA.key, "Tamil Nadu");
  });

  it("picks another of the country's states from the list, with nothing to type", async () => {
    const user = userEvent.setup();
    const props = renderDialog([INDIA]);
    await user.click(screen.getByRole("button", { name: "Pick another" }));
    expect((screen.getByRole("button", { name: "Pick a state" }) as HTMLButtonElement).disabled).toBe(true);
    // The list opens with the box focused.
    await user.click(await screen.findByRole("option", { name: "Kerala" }));
    await user.click(screen.getByRole("button", { name: "Use Kerala" }));
    expect(props.onAnswer).toHaveBeenCalledWith(INDIA.key, "Kerala");
  });

  it("goes straight to the list when there is no suggestion", async () => {
    renderDialog([US]);
    expect(screen.queryByRole("button", { name: "Pick another" })).toBeNull();
    expect(screen.getByRole("combobox", { name: "Pick a state" })).toBeTruthy();
    const options = await screen.findAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["Tennessee", "Texas"]);
  });

  it("skips to the next and comes back to the skipped one at the end", async () => {
    const user = userEvent.setup();
    renderDialog([INDIA, US]);
    await user.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(screen.getByText(/United States · 1 row/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(screen.getByText(/India · 3 rows/)).toBeTruthy();
  });

  it("moves to the next state as each is answered, and counts them at the end", async () => {
    const user = userEvent.setup();
    const { onClose } = (() => {
      // The parent's live list: an answered state drops out.
      let pending = [INDIA, US];
      const props = {
        open: true,
        onClose: vi.fn(),
        onAnswer: vi.fn((key: string) => {
          pending = pending.filter((p) => p.key !== key);
          rerender(<StateDialog {...props} pending={pending} />);
        }),
      };
      const { rerender } = render(<StateDialog {...props} pending={pending} />);
      return props;
    })();
    expect(screen.getByRole("button", { name: "Skip for now" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Use Tamil Nadu" }));

    // One left: nothing to skip to.
    expect(screen.getByText(/United States · 1 row/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Skip for now" })).toBeNull();
    await user.click(await screen.findByRole("option", { name: "Texas" }));
    await user.click(screen.getByRole("button", { name: "Use Texas" }));

    expect(screen.getByText("Done — 2 states answered. Every state is on the list.")).toBeTruthy();
    // The footer's Close, not the corner's.
    const closes = screen.getAllByRole("button", { name: "Close" });
    await user.click(closes[closes.length - 1]);
    expect(onClose).toHaveBeenCalled();
  });

  it("keeps a state already picked when a suggestion arrives", async () => {
    const user = userEvent.setup();
    const props = { open: true, pending: [US], onAnswer: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<StateDialog {...props} />);
    await user.click(await screen.findByRole("option", { name: "Texas" }));
    rerender(<StateDialog {...props} pending={[{ ...US, suggestion: "Tennessee" }]} />);
    await user.click(screen.getByRole("button", { name: "Use Texas" }));
    expect(props.onAnswer).toHaveBeenCalledWith(US.key, "Texas");
  });

  it("doesn't count an answer that was undone", async () => {
    const user = userEvent.setup();
    const props = { open: true, pending: [INDIA, US], onAnswer: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<StateDialog {...props} />);
    await user.click(screen.getByRole("button", { name: "Use Tamil Nadu" }));
    rerender(<StateDialog {...props} pending={[US]} />);
    // Undone in the workspace: India is back.
    rerender(<StateDialog {...props} pending={[INDIA, US]} />);
    await user.click(screen.getByRole("button", { name: "Use Tamil Nadu" }));
    rerender(<StateDialog {...props} pending={[US]} />);
    await user.click(await screen.findByRole("option", { name: "Texas" }));
    await user.click(screen.getByRole("button", { name: "Use Texas" }));
    rerender(<StateDialog {...props} pending={[]} />);
    expect(screen.getByText("Done — 2 states answered. Every state is on the list.")).toBeTruthy();
  });

  it("goes back from the list to the suggestion", async () => {
    const user = userEvent.setup();
    renderDialog([INDIA]);
    await user.click(screen.getByRole("button", { name: "Pick another" }));
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByRole("button", { name: "Use Tamil Nadu" })).toBeTruthy();
  });

  it("starts afresh after closing: the skip order and the count reset", async () => {
    const user = userEvent.setup();
    const props = { open: true, pending: [INDIA, US], onAnswer: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<StateDialog {...props} />);
    await user.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(screen.getByText(/United States · 1 row/)).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "Close" })[0]);
    rerender(<StateDialog {...props} open={false} />);
    rerender(<StateDialog {...props} />);
    expect(screen.getByText(/India · 3 rows/)).toBeTruthy();
  });

  it("says when every state is settled", () => {
    renderDialog([]);
    expect(screen.getByText("Every state is on the list.")).toBeTruthy();
  });
});
