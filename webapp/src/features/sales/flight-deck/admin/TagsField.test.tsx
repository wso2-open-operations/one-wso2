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

import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpError } from "@api/http";

vi.setConfig({ testTimeout: 20_000 });

// Mocked: the Asgardeo package does not resolve under vitest's ESM loader.
const mocks = vi.hoisted(() => ({ create: vi.fn(), remove: vi.fn(), changed: vi.fn(), pending: vi.fn() }));
vi.mock("./useStructureAdmin", () => ({
  useCreateTag: () => ({ mutateAsync: mocks.create, isPending: false }),
  useDeleteTag: () => ({ mutateAsync: mocks.remove, isPending: false }),
}));

import TagsField from "./TagsField";

const EXISTING = ["APIM", "Banking", "Case Studies"];

function Harness({ start = [] as string[] }: { start?: string[] }) {
  const [tags, setTags] = useState(start);
  return <TagsField value={tags} existing={EXISTING} onChange={(next) => { mocks.changed(next); setTags(next); }} onPending={mocks.pending} />;
}
const field = () => screen.getByRole("combobox", { name: "Tags" });
const chosenNames = () => Array.from(document.querySelectorAll(".MuiChip-label")).map((c) => c.textContent);

beforeEach(() => {
  [mocks.create, mocks.remove, mocks.changed, mocks.pending].forEach((m) => m.mockReset());
  mocks.create.mockResolvedValue(undefined);
  mocks.remove.mockResolvedValue(undefined);
});

describe("tags the content already has", () => {
  it("keeps one the tag list no longer holds when another tag is added, and does not make it again", async () => {
    const user = userEvent.setup();
    render(<Harness start={["Retired tag"]} />);
    await user.click(field());
    await user.click(await screen.findByRole("option", { name: "Banking" }));
    expect(chosenNames()).toEqual(["Retired tag", "Banking"]);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe("a new tag that takes a moment to make", () => {
  it("joins what was chosen meanwhile, and doesn't undo it", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => undefined;
    mocks.create.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    render(<Harness />);
    await user.type(field(), "Webinars{Enter}");
    expect(mocks.create).toHaveBeenCalledWith({ tagName: "Webinars" });
    // Before it is made, Banking is chosen.
    await user.click(field());
    await user.click(await screen.findByRole("option", { name: "Banking" }));
    expect(chosenNames()).toEqual(["Banking"]);
    finish();
    await waitFor(() => expect(chosenNames()).toEqual(["Banking", "Webinars"]));
  });

  it("says it is still busy until the last of two overlapping new tags is made", async () => {
    const user = userEvent.setup();
    const finish: (() => void)[] = [];
    mocks.create.mockImplementation(() => new Promise<void>((resolve) => { finish.push(resolve); }));
    render(<Harness />);
    await user.type(field(), "Webinars{Enter}");
    await user.type(field(), "Events{Enter}");
    expect(mocks.create).toHaveBeenCalledTimes(2);
    expect(mocks.pending.mock.calls.map((c) => c[0])).toEqual([true, true]);
    finish[0]();
    await waitFor(() => expect(chosenNames()).toContain("Webinars"));
    expect(mocks.pending).not.toHaveBeenCalledWith(false);
    finish[1]();
    await waitFor(() => expect(mocks.pending).toHaveBeenLastCalledWith(false));
    expect(mocks.pending.mock.calls.filter((c) => c[0] === false)).toHaveLength(1);
    expect(chosenNames()).toEqual(expect.arrayContaining(["Webinars", "Events"]));
  });

  it("joins what is left when a tag is taken away meanwhile", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => undefined;
    mocks.create.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    render(<Harness start={["APIM"]} />);
    await user.type(field(), "Webinars{Enter}");
    await user.click(within(document.querySelector(".MuiChip-root") as HTMLElement).getByTestId("CancelIcon"));
    expect(chosenNames()).toEqual([]);
    finish();
    await waitFor(() => expect(chosenNames()).toEqual(["Webinars"]));
  });
});

describe("choosing tags", () => {
  it("lists the tags, and chooses one", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(field());
    expect(within(await screen.findByRole("listbox")).getAllByRole("option").map((o) => o.textContent)).toEqual(["APIM", "Banking", "Case Studies"]);
    await user.click(screen.getByRole("option", { name: "Banking" }));
    expect(chosenNames()).toEqual(["Banking"]);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("narrows the list as the admin types, and doesn't offer a tag already chosen", async () => {
    const user = userEvent.setup();
    render(<Harness start={["APIM"]} />);
    await user.type(field(), "an");
    expect(within(await screen.findByRole("listbox")).getAllByRole("option").map((o) => o.textContent)).toEqual(["Banking", "Add \"an\""]);
  });
});

describe("adding a tag", () => {
  it("offers to add what was typed, makes it at once, and puts it on the content", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(field(), "Open Banking");
    await user.click(await screen.findByRole("option", { name: 'Add "Open Banking"' }));
    expect(mocks.create).toHaveBeenCalledWith({ tagName: "Open Banking" });
    await screen.findByText("Open Banking");
    expect(chosenNames()).toEqual(["Open Banking"]);
  });

  it("makes a tag from what was typed and entered, too", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(field(), "Webinars{Enter}");
    expect(mocks.create).toHaveBeenCalledWith({ tagName: "Webinars" });
    await screen.findByText("Webinars");
  });

  it("uses the tag that exists when it is typed in other letters, and makes nothing", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(field(), "apim{Enter}");
    expect(mocks.create).not.toHaveBeenCalled();
    expect(chosenNames()).toEqual(["APIM"]);
  });

  it("doesn't offer to add a tag that exists", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(field(), "banking");
    expect(within(await screen.findByRole("listbox")).queryByRole("option", { name: /^Add/ })).not.toBeInTheDocument();
  });

  it("refuses a name with a comma or a slash, saying why, and makes nothing", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(field(), "a,b{Enter}");
    expect(await screen.findByText(/can't have a comma, slash/)).toBeInTheDocument();
    expect(mocks.create).not.toHaveBeenCalled();
    expect(chosenNames()).toEqual([]);
  });

  it("shows the backend's reason when it can't be made, and doesn't put it on the content", async () => {
    const user = userEvent.setup();
    mocks.create.mockRejectedValueOnce(new HttpError("u", 403, JSON.stringify({ message: "Not allowed" })));
    render(<Harness />);
    await user.type(field(), "Webinars{Enter}");
    expect(await screen.findByText("Not allowed")).toBeInTheDocument();
    expect(chosenNames()).toEqual([]);
  });

  it("keeps the tags already chosen when a new one fails", async () => {
    const user = userEvent.setup();
    mocks.create.mockRejectedValueOnce(new Error("nope"));
    render(<Harness start={["APIM"]} />);
    await user.type(field(), "Webinars{Enter}");
    expect(await screen.findByText("Couldn't add the tag “Webinars”. Try again.")).toBeInTheDocument();
    expect(chosenNames()).toEqual(["APIM"]);
  });
});

describe("deleting a tag", () => {
  const openDelete = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
    await user.click(field());
    await user.click(await screen.findByRole("button", { name: `Delete the tag ${name}` }));
  };

  it("asks first, saying who it affects and what stays", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openDelete(user, "Banking");
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/for everyone\. Contents that already have it keep it\./)).toBeInTheDocument();
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(chosenNames()).toEqual([]);
  });

  it("deletes it once confirmed, and leaves the content's own tags alone", async () => {
    const user = userEvent.setup();
    render(<Harness start={["Banking", "APIM"]} />);
    await user.click(field());
    // A tag already chosen isn't in the list, so this deletes one that is not on the content.
    await user.click(await screen.findByRole("button", { name: "Delete the tag Case Studies" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(mocks.remove).toHaveBeenCalledWith({ tagName: "Case Studies" });
    expect(chosenNames()).toEqual(["Banking", "APIM"]);
  });

  it("backs out", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await openDelete(user, "Banking");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(mocks.remove).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the dialog and says why when it can't be deleted", async () => {
    const user = userEvent.setup();
    mocks.remove.mockRejectedValueOnce(new HttpError("u", 403, JSON.stringify({ message: "Not allowed" })));
    render(<Harness />);
    await openDelete(user, "Banking");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await within(screen.getByRole("dialog")).findByText("Not allowed")).toBeInTheDocument();
  });
});
