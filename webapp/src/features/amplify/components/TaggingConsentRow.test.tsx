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
import { fireEvent, render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({
  consent: { isPending: false, isError: false, data: { allowed: false, decidedAt: null, version: 0 } } as {
    isPending: boolean;
    isError: boolean;
    data?: { allowed: boolean; decidedAt: string | null; version: number };
    refetch?: () => void;
  },
  mutate: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));
vi.mock("../api/useMentions", () => ({
  useMentionConsent: () => h.consent,
  useSetMentionConsent: () => ({ mutate: h.mutate, isPending: false }),
}));
vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showError: h.showError, showSuccess: h.showSuccess }),
}));

import { HttpError } from "@api/http";
import {
  TAGGING_EXPLANATION,
  TAGGING_LOAD_FAILED,
  TAGGING_NEEDS_LINKEDIN,
  TAGGING_VERSION_CONFLICT,
  TaggingConsentRow,
} from "./TaggingConsentRow";

describe("TaggingConsentRow", () => {
  beforeEach(() => {
    h.consent = { isPending: false, isError: false, data: { allowed: false, decidedAt: null, version: 0 } };
    h.mutate.mockReset();
  });

  it("is off by default and explains what turning it on means", () => {
    render(<TaggingConsentRow linkedInConnected />);
    const toggle = screen.getByRole("switch", { name: "Let colleagues tag me in their Amplify posts" }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    expect(screen.getByText(TAGGING_EXPLANATION)).toBeTruthy();
  });

  it("turns it on with the version it read", () => {
    render(<TaggingConsentRow linkedInConnected />);
    fireEvent.click(screen.getByRole("switch", { name: "Let colleagues tag me in their Amplify posts" }));
    expect(h.mutate).toHaveBeenCalledWith({ allowed: true, version: 0 }, expect.anything());
  });

  it("can be turned off again", () => {
    h.consent = { isPending: false, isError: false, data: { allowed: true, decidedAt: "2026-12-11T00:00:00Z", version: 3 } };
    render(<TaggingConsentRow linkedInConnected />);
    fireEvent.click(screen.getByRole("switch", { name: "Let colleagues tag me in their Amplify posts" }));
    expect(h.mutate).toHaveBeenCalledWith({ allowed: false, version: 3 }, expect.anything());
  });

  it("can't be turned on without LinkedIn, but can still be turned off", () => {
    const off = render(<TaggingConsentRow linkedInConnected={false} />);
    expect((screen.getByRole("switch") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(TAGGING_NEEDS_LINKEDIN)).toBeTruthy();
    off.unmount();
    h.consent = { isPending: false, isError: false, data: { allowed: true, decidedAt: null, version: 1 } };
    render(<TaggingConsentRow linkedInConnected={false} />);
    expect((screen.getByRole("switch") as HTMLInputElement).disabled).toBe(false);
  });

  it("says when the setting can't be read and offers a retry, instead of hiding the control", () => {
    const refetch = vi.fn();
    h.consent = { isPending: false, isError: true, refetch };
    render(<TaggingConsentRow linkedInConnected />);
    expect(screen.getByRole("alert").textContent).toBe(TAGGING_LOAD_FAILED);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("names the tagging setting when another tab changed it first", () => {
    h.showError.mockReset();
    h.mutate.mockImplementation((_body, opts: { onError: (e: unknown) => void }) =>
      opts.onError(new HttpError("/me/mention-consent", 409, JSON.stringify({ code: "VERSION_CONFLICT" }))),
    );
    render(<TaggingConsentRow linkedInConnected />);
    fireEvent.click(screen.getByRole("switch", { name: "Let colleagues tag me in their Amplify posts" }));
    expect(h.showError).toHaveBeenCalledWith(TAGGING_VERSION_CONFLICT);
  });
});
