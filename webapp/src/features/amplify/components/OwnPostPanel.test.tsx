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

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({
  values: undefined as Record<string, number> | undefined,
  rules: undefined as { weeklyLimit: number; usedThisWeek: number } | undefined,
}));
vi.mock("../api/useAmplifyData", () => ({
  usePointValues: () => ({ data: h.values }),
  useAmplifyMe: () => ({ data: { employee: { email: "jane@example.com", displayName: "Jane Perera" } } }),
  useMyOwnPosts: () => ({ data: h.rules ? { items: [], rules: h.rules } : undefined }),
}));
vi.mock("../api/useAmplifyPeople", () => ({ useAmplifyPeople: () => new Map() }));
vi.mock("./WriteOwnPostDialog", () => ({
  default: ({ open }: { open: boolean }) => (open ? <div>write dialog</div> : null),
}));

import { act } from "@testing-library/react";
import OwnPostPanel, { draftPrompt } from "./OwnPostPanel";
import { OWN_POST_DRAFT_PHOTOS_KEY, writeOwnPostDraft } from "../util/ownPostDraft";

describe("OwnPostPanel", () => {
  it("prompts for an own post and opens the dialog", () => {
    h.rules = undefined;
    render(<OwnPostPanel />);
    expect(screen.getByRole("heading", { name: "Write your own post about Choreo Labs" })).toBeTruthy();
    expect(screen.queryByText("write dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Write a post" }));
    expect(screen.getByText("write dialog")).toBeTruthy();
  });

  it("states the points at the default rule while the values load, earned once the post is on LinkedIn", () => {
    h.values = undefined;
    render(<OwnPostPanel />);
    expect(screen.getByRole("region", { name: "Your own post" }).textContent).toContain(
      "Amplify posts it on your LinkedIn, and it earns +10 once it's posted.",
    );
  });

  it("states the points in force", () => {
    h.values = { OWN_POST: 12, OWN_POST_AMPLIFIED: 30 };
    render(<OwnPostPanel />);
    expect(screen.getByRole("region", { name: "Your own post" }).textContent).toContain("earns +12 once it's posted");
  });

  it("lists no posts; those show on My points & Coins", () => {
    render(<OwnPostPanel />);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("opens the dialog from Photos and Tag colleagues too, and shows the caller's initials", () => {
    h.rules = undefined;
    render(<OwnPostPanel />);
    expect(screen.getByText("JP")).toBeTruthy();
    expect(screen.getByText("What do you want to talk about?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tag colleagues" }));
    expect(screen.getByText("write dialog")).toBeTruthy();
  });

  it("shows the points as a chip and the posts left this week", () => {
    h.values = undefined;
    h.rules = { weeklyLimit: 3, usedThisWeek: 1 };
    render(<OwnPostPanel />);
    expect(screen.getByText("+10 points")).toBeTruthy();
    expect(screen.getByText("2 of 3 posts left this week")).toBeTruthy();
  });

  it("says when this week's posts are used up and doesn't open the dialog", () => {
    h.rules = { weeklyLimit: 3, usedThisWeek: 3 };
    render(<OwnPostPanel />);
    const prompt = screen.getByRole("button", { name: "Write a post" }) as HTMLButtonElement;
    expect(prompt.disabled).toBe(true);
    expect(screen.getByText(/used this week's posts/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Photos" }));
    expect(screen.queryByText("write dialog")).toBeNull();
  });

  it("marks a kept draft in the prompt, with its first words, and opens it", () => {
    window.sessionStorage.clear();
    h.rules = undefined;
    writeOwnPostDraft("Took some time this week to explore API management\nmore text");
    render(<OwnPostPanel />);
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.getByText("Took some time this week to explore API management")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continue your draft" }));
    expect(screen.getByText("write dialog")).toBeTruthy();
    act(() => writeOwnPostDraft(""));
    expect(screen.queryByText("Draft")).toBeNull();
    expect(screen.getByText("What do you want to talk about?")).toBeTruthy();
  });

  it("says how many photos a draft has, also when it has no text", () => {
    expect(draftPrompt({ text: "Hello", photos: 2 })).toBe("Hello · 2 photos");
    expect(draftPrompt({ text: "", photos: 1 })).toBe("Your draft: 1 photo");
    window.sessionStorage.clear();
    window.sessionStorage.setItem(OWN_POST_DRAFT_PHOTOS_KEY, JSON.stringify([{ key: "a", name: "a.png", type: "image/png", alt: "" }]));
    render(<OwnPostPanel />);
    expect(screen.getByText("Your draft: 1 photo")).toBeTruthy();
    window.sessionStorage.clear();
  });
});
