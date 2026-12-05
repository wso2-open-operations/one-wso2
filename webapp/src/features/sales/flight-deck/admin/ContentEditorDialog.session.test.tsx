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
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AdminContentRow } from "../api/flightDeckTypes";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => ({ makeTag: vi.fn() }));

vi.mock("../api/useFlightDeckPages", () => ({ useRoutes: () => ({ data: [], isPending: false, isError: false }), usePageSections: () => ({ data: undefined, isPending: false, isError: false }) }));
vi.mock("../api/useLibrary", () => ({ useTags: () => ({ data: [], isPending: false }), useTrackSearch: () => vi.fn() }));
vi.mock("./useAdminContent", () => ({
  useCreateContent: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateContent: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useTranscriptLink: () => ({ data: null, isPending: false, isError: false }),
  useChange: () => ({ mutateAsync: mocks.makeTag, isPending: false }),
}));

import ContentEditorDialog from "./ContentEditorDialog";

const row = (contentId: number, description: string): AdminContentRow => ({
  contentId,
  description,
  contentLink: `https://example.com/${contentId}`,
  contentType: "internal",
  contentSubtype: null,
  tags: "",
  note: null,
  thumbnail: null,
  isVisible: true,
  isReused: false,
  createdOn: "2026-11-01 10:00:00.000000",
  createdBy: null,
  lastVerifiedOn: null,
  lastVerifiedBy: null,
  stylingInfo: null,
  mustReadSince: null,
  sectionId: 9,
  sectionTitle: "Section",
  pageName: "Page",
} as AdminContentRow);

const noop = () => undefined;
const titleBox = () => screen.getByLabelText(/^Title/) as HTMLInputElement;

describe("the content editor's form", () => {
  it("shows the other content's fields, not what was typed for the first, when the row changes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ContentEditorDialog row={row(1, "First")} open onClose={noop} onDone={noop} />);
    expect(titleBox().value).toBe("First");
    await user.type(titleBox(), " edited");
    expect(titleBox().value).toBe("First edited");
    rerender(<ContentEditorDialog row={row(2, "Second")} open onClose={noop} onDone={noop} />);
    expect(titleBox().value).toBe("Second");
  });

  it("starts again from the saved fields each time it is opened", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ContentEditorDialog row={row(1, "First")} open onClose={noop} onDone={noop} />);
    await user.type(titleBox(), " edited");
    rerender(<ContentEditorDialog row={row(1, "First")} open={false} onClose={noop} onDone={noop} />);
    rerender(<ContentEditorDialog row={row(1, "First")} open onClose={noop} onDone={noop} />);
    expect(titleBox().value).toBe("First");
  });

  it("keeps what is typed while the dialog stays open", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ContentEditorDialog row={row(1, "First")} open onClose={noop} onDone={noop} />);
    await user.type(titleBox(), " edited");
    rerender(<ContentEditorDialog row={row(1, "First")} open onClose={noop} onDone={noop} />);
    expect(titleBox().value).toBe("First edited");
  });
});

describe("making a new tag while editing", () => {
  it("holds the Save button until the tag is made and in the selection", async () => {
    const user = userEvent.setup();
    let finish: () => void = () => undefined;
    mocks.makeTag.mockReset();
    mocks.makeTag.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    render(<ContentEditorDialog row={null} open onClose={noop} onDone={noop} fixedSection={{ id: -4, label: "Essentials" }} />);
    await user.type(screen.getByLabelText(/^Title/), "Pricing guide");
    await user.type(screen.getAllByLabelText(/^Link/)[0], "https://example.com/pricing");
    await user.type(screen.getByLabelText("Tags"), "Brand new{Enter}");

    const waiting = await screen.findByRole("button", { name: "Adding the tag…" });
    expect(waiting).toBeDisabled();
    finish();
    const save = await screen.findByRole("button", { name: "Add content" });
    expect(save).toBeEnabled();
    await waitFor(() => expect(screen.getByText("Brand new")).toBeInTheDocument());
  });
});

