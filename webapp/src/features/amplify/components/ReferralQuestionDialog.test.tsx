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
import { act, fireEvent, render, screen } from "@testing-library/react";

const mutate = vi.hoisted(() => vi.fn());
const search = vi.hoisted(() => ({ isError: false, asked: [] as string[] }));
// No debounce in these tests (the hook has its own); the search is recorded so a test can see what was asked.
vi.mock("@hooks/useDebouncedValue", () => ({ useDebouncedValue: <T,>(v: T) => v }));
const showError = vi.hoisted(() => vi.fn());
vi.mock("../api/useReferral", () => ({
  useSaveReferral: () => ({ mutate, isPending: false }),
  useReferralColleagues: (q: string) => {
    if (q) search.asked.push(q);
    return {
      data: search.isError || q.trim().length < 2 ? undefined : [{ employeeId: "e-jordan", displayName: "Jordan Lee", team: "Marketing" }],
      isFetching: false,
      isError: search.isError,
    };
  },
}));
vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showError, showSuccess: vi.fn() }),
}));

import ReferralQuestionDialog from "./ReferralQuestionDialog";
import { referralBody } from "../util/referral";

const jordan = { employeeId: "e-jordan", displayName: "Jordan Lee" };

describe("referralBody", () => {
  it("needs an answer, and a colleague for A colleague", () => {
    expect(referralBody(null, null, "")).toBeNull();
    expect(referralBody("COLLEAGUE", null, "")).toBeNull();
    expect(referralBody("COLLEAGUE", jordan, "")).toEqual({ channel: "COLLEAGUE", referrerId: "e-jordan" });
    expect(referralBody("NOVERA", jordan, "x")).toEqual({ channel: "NOVERA" });
  });

  it("sends Other's text trimmed, and nothing when it is blank", () => {
    expect(referralBody("OTHER", null, "  town hall ")).toEqual({ channel: "OTHER", otherText: "town hall" });
    expect(referralBody("OTHER", null, "   ")).toEqual({ channel: "OTHER" });
  });
});

describe("ReferralQuestionDialog", () => {
  beforeEach(() => {
    mutate.mockReset();
    showError.mockReset();
    search.isError = false;
    search.asked = [];
  });
  const succeed = () => mutate.mockImplementation((_b, opts: { onSuccess: () => void }) => opts.onSuccess());
  const open = (onClose = vi.fn()) =>
    render(<ReferralQuestionDialog open onClose={onClose} queuedMessage="Queued for LinkedIn." />);

  it("says the repost was queued, then asks the question with every answer", () => {
    open();
    expect(screen.getByText("Queued for LinkedIn.")).toBeTruthy();
    for (const label of ["A colleague", "Novera notification", "My manager or team lead", "Other"])
      expect(screen.getByRole("radio", { name: label })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: /Google Chat/ })).toBeNull();
    expect(screen.getByText(/Only people with access to Amplify dashboards see who you named/)).toBeTruthy();
  });

  it("keeps Submit off until there is an answer", () => {
    open();
    const submit = screen.getByRole("button", { name: "Submit" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Novera notification" }));
    expect(submit.disabled).toBe(false);
    fireEvent.click(submit);
    expect(mutate.mock.calls[0][0]).toEqual({ channel: "NOVERA" });
  });

  it("asks who it was for A colleague, and Submit waits for a pick", () => {
    open();
    fireEvent.click(screen.getByRole("radio", { name: "A colleague" }));
    expect(screen.getByLabelText("Who was it?")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Submit" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("records a skip, and closes even when the skip couldn't be saved", () => {
    const onClose = vi.fn();
    mutate.mockImplementation((_b, opts: { onError: (e: Error) => void }) => opts.onError(new Error("down")));
    open(onClose);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(mutate.mock.calls[0][0]).toEqual({ channel: "SKIPPED" });
    expect(onClose).toHaveBeenCalled();
    expect(showError).not.toHaveBeenCalled();
  });

  it("stays open and says why when an answer couldn't be saved", () => {
    const onClose = vi.fn();
    mutate.mockImplementation((_b, opts: { onError: (e: Error) => void }) => opts.onError(new Error("down")));
    open(onClose);
    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(showError).toHaveBeenCalled();
  });

  it("sends the colleague picked in Who was it?, then closes", async () => {
    succeed();
    const onClose = vi.fn();
    open(onClose);
    fireEvent.click(screen.getByRole("radio", { name: "A colleague" }));
    const input = screen.getByLabelText("Who was it?");
    fireEvent.change(input, { target: { value: "Jor" } });
    await act(async () => {});
    fireEvent.click(await screen.findByRole("option", { name: /Jordan Lee/ }));
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(mutate.mock.calls[0][0]).toEqual({ channel: "COLLEAGUE", referrerId: "e-jordan" });
    expect(onClose).toHaveBeenCalled();
  });

  it("says the search failed, not that nobody was found", async () => {
    search.isError = true;
    open();
    fireEvent.click(screen.getByRole("radio", { name: "A colleague" }));
    fireEvent.change(screen.getByLabelText("Who was it?"), { target: { value: "Jor" } });
    expect(await screen.findByText("Couldn't search. Try again.")).toBeTruthy();
  });

  it("keeps the search to 50 characters", () => {
    open();
    fireEvent.click(screen.getByRole("radio", { name: "A colleague" }));
    const input = screen.getByRole("combobox", { name: "Who was it?" }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "x".repeat(60) } });
    expect(input.value).toHaveLength(50);
    expect(search.asked.every((q) => q.length <= 50)).toBe(true);
  });

  it("sends Other's text", () => {
    succeed();
    open();
    fireEvent.click(screen.getByRole("radio", { name: "Other" }));
    fireEvent.change(screen.getByLabelText(/Tell us more/), { target: { value: " town hall " } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(mutate.mock.calls[0][0]).toEqual({ channel: "OTHER", otherText: "town hall" });
  });

  it("records a skip and closes, from Skip, the close button and Escape", () => {
    succeed();
    const onClose = vi.fn();
    open(onClose);
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(mutate.mock.calls.map((c) => c[0])).toEqual([{ channel: "SKIPPED" }, { channel: "SKIPPED" }, { channel: "SKIPPED" }]);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
