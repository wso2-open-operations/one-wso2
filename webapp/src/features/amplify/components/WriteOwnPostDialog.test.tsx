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
import { fireEvent, render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import type { OwnPostRules } from "../api/amplifyTypes";

const h = vi.hoisted(() => ({ rules: undefined as OwnPostRules | undefined, isPending: false }));
const mutate = vi.fn();
vi.mock("../api/useWriteOwnPost", () => ({ useWriteOwnPost: () => ({ mutate, isPending: h.isPending }) }));
// The tag editor's suggestions: Jane, with no debounce (the editor and the debounce have their own tests).
vi.mock("@hooks/useDebouncedValue", () => ({ useDebouncedValue: <T,>(v: T) => v }));
vi.mock("../api/useMentions", () => ({
  useMentionSuggestions: (q: string | null) => ({
    data: q ? [{ ref: "person:e9", kind: "PERSON", displayName: "Jane Perera", team: "Platform" }] : undefined,
    isFetching: false,
    isError: false,
  }),
}));
vi.mock("../api/useAmplifyData", () => ({
  usePointValues: () => ({ data: undefined }),
  useMyOwnPosts: () => ({ data: h.rules ? { items: [], rules: h.rules } : undefined }),
  useAmplifyMe: () => ({ data: { employee: { employeeId: "e1", email: "Ana@example.com", displayName: "Ana Perera" } } }),
}));
vi.mock("../api/useAmplifyPeople", () => ({ useAmplifyPeople: () => new Map() }));

import WriteOwnPostDialog, { HASHTAG_HINT, POSTS_AS_YOU_NOTE } from "./WriteOwnPostDialog";

const render = (ui: ReactElement) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

const RULES: OwnPostRules = { weeklyLimit: 3, usedThisWeek: 1, minLength: 20, maxLength: 3000, requiredText: "#ChoreoLabs" };
const GOOD = "We shipped the new low-code designer #ChoreoLabs";

const box = () => screen.getByLabelText(/Your post/) as HTMLTextAreaElement;
const postButton = () => screen.getByRole("button", { name: /^(Post|Posting…)$/ }) as HTMLButtonElement;
const photoInput = () => screen.getByTestId("own-post-photo-input") as HTMLInputElement;
const pick = (...files: File[]) => fireEvent.change(photoInput(), { target: { files } });
const png = (bytes = 1000, name = "team.png") => new File([new Uint8Array(bytes)], name, { type: "image/png" });
const addButton = () => screen.getByRole("button", { name: /^Add a photo/ }) as HTMLButtonElement;
const sentRequestId = (call: number) => (mutate.mock.calls[call][0] as { requestId: string }).requestId;

describe("WriteOwnPostDialog", () => {
  beforeEach(() => {
    h.rules = RULES;
    h.isPending = false;
    mutate.mockReset();
  });

  it("says which photos to remove when the rules arrive with a lower limit, and keeps Remove working", () => {
    h.rules = undefined;
    const { rerender } = render(<WriteOwnPostDialog open onClose={() => {}} />);
    fireEvent.change(box(), { target: { value: GOOD } });
    pick(png(1000, "a.png"), png(1000, "b.png"), png(1000, "c.png"));
    h.rules = { ...RULES, maxPhotos: 1 };
    rerender(
      <MemoryRouter>
        <WriteOwnPostDialog open onClose={() => {}} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("alert").textContent).toBe("You can add up to 1 photo. Remove 2 photos to post.");
    expect(postButton().disabled).toBe(true);
    const removes = screen.getAllByRole("button", { name: /^Remove / }) as HTMLButtonElement[];
    expect(removes.every((b) => !b.disabled)).toBe(true);
    fireEvent.click(removes[0]);
    fireEvent.click(screen.getAllByRole("button", { name: /^Remove / })[0]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(postButton().disabled).toBe(false);
  });

  it("hides Add a photo when photos are off, and asks to remove photos already added", () => {
    h.rules = undefined;
    const { rerender } = render(<WriteOwnPostDialog open onClose={() => {}} />);
    fireEvent.change(box(), { target: { value: GOOD } });
    pick(png());
    h.rules = { ...RULES, maxPhotos: 0 };
    rerender(
      <MemoryRouter>
        <WriteOwnPostDialog open onClose={() => {}} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("button", { name: /^Add a photo/ })).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe("Photos are off right now. Remove the photos to post.");
    expect(postButton().disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^Remove / }));
    expect(postButton().disabled).toBe(false);
  });

  it("sends amplify-api's photo limits with the post, so a refused upload can name them", () => {
    h.rules = { ...RULES, photoTypes: ["image/jpeg", "image/png"], photoMaxBytes: 8 * 1024 * 1024 };
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    fireEvent.change(box(), { target: { value: GOOD } });
    pick(png());
    fireEvent.click(postButton());
    expect((mutate.mock.calls[0][0] as { photoRules: unknown }).photoRules).toEqual({
      types: ["image/jpeg", "image/png"],
      maxBytes: 8 * 1024 * 1024,
    });
  });

  it("looks like LinkedIn's composer: who posts, the box, the rules as chips and the points", () => {
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    expect(screen.getByText("Write a post")).toBeTruthy();
    expect(screen.getByText("Ana Perera")).toBeTruthy();
    expect(screen.getByText(/Post to LinkedIn/).textContent).toContain("Anyone");
    expect(box().getAttribute("placeholder")).toBe("What do you want to talk about?");
    expect(screen.getByText(HASHTAG_HINT)).toBeTruthy();
    const chips = screen.getByRole("list", { name: "Post rules" }).textContent;
    expect(chips).toContain("At least 20 characters");
    expect(chips).toContain("Include #ChoreoLabs");
    expect(chips).toContain("2 of 3 posts left this week");
    const note = screen.getByText(new RegExp(POSTS_AS_YOU_NOTE));
    expect(note.textContent).toContain("+10");
    expect(screen.getByRole("link", { name: "My points & Coins" }).getAttribute("href")).toBe("/amplify/my-points");
  });

  it("attaches a photo with alt text, previews it, and sends it with the post", () => {
    const onClose = vi.fn();
    mutate.mockImplementation((_body, opts) => opts.onSuccess());
    render(<WriteOwnPostDialog open onClose={onClose} />);
    const file = png();
    pick(file);
    expect(screen.getByRole("button", { name: "Remove photo" })).toBeTruthy();
    expect(addButton().textContent).toBe("Add a photo (1/5)");
    expect(addButton().disabled).toBe(false);
    fireEvent.change(screen.getByLabelText("Add alt text"), { target: { value: "  The team on stage " } });
    fireEvent.change(box(), { target: { value: GOOD } });
    fireEvent.click(postButton());
    expect(mutate.mock.calls[0][0]).toEqual({
      text: GOOD,
      requestId: expect.any(String),
      photos: [{ file, altText: "The team on stage" }],
      photoRules: { types: ["image/jpeg", "image/png"], maxBytes: 5 * 1024 * 1024 },
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("refuses a photo that isn't a JPEG or PNG, or is larger than 5 MB", () => {
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    pick(new File(["gif"], "a.gif", { type: "image/gif" }));
    expect(screen.getByRole("alert").textContent).toBe("Choose a JPEG or PNG photo.");
    expect(screen.queryByRole("button", { name: "Remove photo" })).toBeNull();
    pick(png(5 * 1024 * 1024 + 1));
    expect(screen.getByRole("alert").textContent).toBe("That photo is larger than 5 MB.");
    pick(png());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("adds photos in order up to own_post.max_photos, each with its own alt text, and says when there's no room", () => {
    h.rules = { ...RULES, maxPhotos: 2 };
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    const [a, b, c] = [png(10, "a.png"), png(10, "b.png"), png(10, "c.png")];
    pick(a, b, c);
    expect(screen.getByRole("button", { name: "Remove photo 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove photo 2" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove photo 3" })).toBeNull();
    expect(screen.getByRole("alert").textContent).toBe("You can add up to 2 photos to a post.");
    expect(addButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Alt text 2"), { target: { value: "Second" } });
    fireEvent.change(box(), { target: { value: GOOD } });
    fireEvent.click(postButton());
    expect(mutate.mock.calls[0][0]).toEqual({
      text: GOOD,
      requestId: expect.any(String),
      photos: [{ file: a }, { file: b, altText: "Second" }],
      photoRules: { types: ["image/jpeg", "image/png"], maxBytes: 5 * 1024 * 1024 },
    });
  });

  it("removing one photo keeps the others and makes room again", () => {
    h.rules = { ...RULES, maxPhotos: 2 };
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    pick(png(10, "a.png"), png(10, "b.png"));
    fireEvent.click(screen.getByRole("button", { name: "Remove photo 1" }));
    expect(screen.getByRole("button", { name: "Remove photo" })).toBeTruthy();
    expect(addButton().disabled).toBe(false);
  });

  it("offers no Add a photo when the PO team turns photos off", () => {
    h.rules = { ...RULES, maxPhotos: 0 };
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    expect(screen.queryByRole("button", { name: /^Add a photo/ })).toBeNull();
  });

  it("shows what you can post, from the backend's own numbers", () => {
    h.rules = { ...RULES, maxPhotos: 4 };
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    expect(screen.queryByRole("list", { name: "Supported" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "What you can post" }));
    const yes = screen.getByRole("list", { name: "Supported" }).textContent;
    expect(yes).toContain("Up to 4 photos (JPEG or PNG, up to 5 MB each), with alt text");
    expect(yes).toContain("#hashtags");
    expect(yes).toContain("Every post includes #ChoreoLabs");
    const no = screen.getByRole("list", { name: "Not supported yet" }).textContent;
    expect(no).toContain("Video, documents and polls");
    expect(no).toContain("@-mentions");
  });

  it("removes the photo, and then posts the text alone", () => {
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    pick(png());
    fireEvent.click(screen.getByRole("button", { name: "Remove photo" }));
    expect(screen.queryByLabelText("Add alt text")).toBeNull();
    fireEvent.change(box(), { target: { value: GOOD } });
    fireEvent.click(postButton());
    expect(mutate.mock.calls[0][0]).toEqual({ text: GOOD, requestId: expect.any(String) });
  });

  it("counts the characters as the API does: code points of the trimmed text", () => {
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    fireEvent.change(box(), { target: { value: "  Hi 🎉🎉  " } });
    expect(screen.getByLabelText("5 of 3000 characters").textContent).toBe("5 / 3000");
  });

  it("keeps Post off until the text meets the rules, and says why once the box is left", () => {
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    expect(postButton().disabled).toBe(true);
    fireEvent.change(box(), { target: { value: "A long enough post, but no tag" } });
    expect(postButton().disabled).toBe(true);
    fireEvent.blur(box());
    expect(screen.getByText("Include #ChoreoLabs in your post.")).toBeTruthy();
    fireEvent.change(box(), { target: { value: GOOD } });
    expect(postButton().disabled).toBe(false);
  });

  it("keeps Post off when this week's posts are used", () => {
    h.rules = { ...RULES, usedThisWeek: 3 };
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    fireEvent.change(box(), { target: { value: GOOD } });
    expect(postButton().disabled).toBe(true);
  });

  it("needs only some text while the rules load", () => {
    h.rules = undefined;
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    fireEvent.change(box(), { target: { value: "Hi" } });
    expect(postButton().disabled).toBe(false);
  });

  it("sends the trimmed text with the draft's request id, and closes once it's queued", () => {
    const onClose = vi.fn();
    mutate.mockImplementation((_body, opts) => opts.onSuccess());
    render(<WriteOwnPostDialog open onClose={onClose} />);
    fireEvent.change(box(), { target: { value: `  ${GOOD}  ` } });
    fireEvent.click(postButton());
    expect(mutate.mock.calls[0][0]).toEqual({ text: GOOD, requestId: expect.any(String) });
    expect(onClose).toHaveBeenCalled();
  });

  it("keeps the request id across retries of one draft, and starts a new one after a post goes out", () => {
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    fireEvent.change(box(), { target: { value: GOOD } });
    fireEvent.click(postButton()); // the answer is lost: the hook shows the error, the dialog stays open
    fireEvent.click(postButton());
    expect(sentRequestId(1)).toBe(sentRequestId(0));

    mutate.mockImplementationOnce((_body, opts) => opts.onSuccess());
    fireEvent.click(postButton());
    expect(sentRequestId(2)).toBe(sentRequestId(0));
    fireEvent.change(box(), { target: { value: GOOD } });
    fireEvent.click(postButton());
    expect(sentRequestId(3)).not.toBe(sentRequestId(0));
  });

  it("opens again with an empty draft", () => {
    const { rerender } = render(<WriteOwnPostDialog open onClose={() => {}} />);
    fireEvent.change(box(), { target: { value: "A draft #ChoreoLabs" } });
    fireEvent.blur(box());
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    rerender(
      <MemoryRouter>
        <WriteOwnPostDialog open onClose={() => {}} />
      </MemoryRouter>,
    );
    expect(box().value).toBe("");
    expect(screen.queryByText(/Write at least/)).toBeNull();
  });

  it("locks the draft while it's posting: no editing, no closing, no link away", () => {
    h.isPending = true;
    const onClose = vi.fn();
    render(<WriteOwnPostDialog open onClose={onClose} />);
    expect(postButton().textContent).toBe("Posting…");
    expect(postButton().disabled).toBe(true);
    expect(box().disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Close" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    const backdrop = document.querySelector(".MuiBackdrop-root");
    if (backdrop) fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: "My points & Coins" })).toBeNull();
    expect(screen.getByText(new RegExp(POSTS_AS_YOU_NOTE)).textContent).toContain("My points & Coins");
  });

  it("counts and checks the post as readers see it: a tag counts as the name, not the stored token", () => {
    const shown = "Great launch #ChoreoLabs thanks Jane Perera";
    h.rules = { ...RULES, maxLength: shown.length };
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    fireEvent.change(box(), { target: { value: "Great launch #ChoreoLabs thanks @ja" } });
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(box().value).toBe(`${shown} `);
    expect(screen.getByLabelText(`${shown.length} of ${shown.length} characters`)).toBeTruthy();
    expect(postButton().disabled).toBe(false);
    fireEvent.click(postButton());
    const sent = (mutate.mock.calls[0][0] as { text: string }).text;
    expect(sent).toContain("@[Jane Perera](amplify:person:e9)");
    expect(sent.length).toBeGreaterThan(shown.length);
  });

  it("marks the post box as required", () => {
    render(<WriteOwnPostDialog open onClose={() => {}} />);
    expect(box().getAttribute("aria-required")).toBe("true");
  });
});
