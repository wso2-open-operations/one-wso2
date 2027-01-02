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

// The required documents list on the template page. Dragging can't run in the
// test browser (no layout), so a drop is made by calling the drag library's
// handler, as the flight deck's reorder tests do.

import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const drag = vi.hoisted(() => ({
  end: null as null | ((event: { active: { id: number }; over: { id: number } | null }) => void),
}));
vi.mock("@dnd-kit/core", async (original) => ({
  ...(await original<typeof import("@dnd-kit/core")>()),
  DndContext: ({ children, onDragEnd }: { children: React.ReactNode; onDragEnd: typeof drag.end }) => {
    drag.end = onDragEnd;
    return <>{children}</>;
  },
}));
vi.mock("@dnd-kit/sortable", async (original) => ({
  ...(await original<typeof import("@dnd-kit/sortable")>()),
  SortableContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: () => undefined,
    transform: null,
    transition: undefined,
    isDragging: false,
  }),
}));

const { default: RequiredDocumentsField } = await import("./RequiredDocumentsField");

// The field as the page holds it: the list in state, every change reported.
function Harness({ initial, onChange }: { initial: string[]; onChange: (next: string[]) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <RequiredDocumentsField
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

const setUp = (initial: string[]) => {
  const onChange = vi.fn();
  render(<Harness initial={initial} onChange={onChange} />);
  return { onChange, user: userEvent.setup() };
};

const rows = () => screen.queryAllByRole("textbox").map((box) => (box as HTMLInputElement).value);

describe("RequiredDocumentsField", () => {
  it("shows the list in order under its heading", () => {
    setUp(["NIC", "Birth certificate"]);
    expect(screen.getByText("Required documents")).toBeInTheDocument();
    expect(screen.getByText("New joiners upload one file for each, in this order.")).toBeInTheDocument();
    expect(rows()).toEqual(["NIC", "Birth certificate"]);
    expect(screen.getByRole("button", { name: "Move NIC" })).toBeInTheDocument();
  });

  it("adds an empty row at the end and puts the cursor in it", async () => {
    const { onChange, user } = setUp(["NIC"]);
    await user.click(screen.getByRole("button", { name: "Add document" }));
    expect(onChange).toHaveBeenLastCalledWith(["NIC", ""]);
    expect(screen.getByRole("textbox", { name: "Required document 2" })).toHaveFocus();
  });

  it("renames a document as it is typed", async () => {
    const { onChange, user } = setUp(["NIC"]);
    await user.type(screen.getByRole("textbox", { name: "Required document 1" }), " or passport");
    expect(onChange).toHaveBeenLastCalledWith(["NIC or passport"]);
  });

  it("removes a document", async () => {
    const { onChange, user } = setUp(["NIC", "Birth certificate", "Police report"]);
    await user.click(screen.getByRole("button", { name: "Remove Birth certificate" }));
    expect(onChange).toHaveBeenLastCalledWith(["NIC", "Police report"]);
    expect(rows()).toEqual(["NIC", "Police report"]);
  });

  it("stops adding at 20 documents, and says why", () => {
    setUp(Array.from({ length: 20 }, (_, i) => `Document ${i + 1}`));
    expect(screen.getByRole("button", { name: "Add document" })).toBeDisabled();
    expect(screen.getByText("List up to 20 required documents.")).toBeInTheDocument();
  });

  it("shows a name's problem under its row", () => {
    setUp(["NIC", "nic", "a/b"]);
    expect(screen.getByText('"nic" is listed twice.')).toBeInTheDocument();
    expect(screen.getByText('"a/b" can\'t be a document name. Leave out slashes and control characters.')).toBeInTheDocument();
  });

  it("moves a document to where it is dropped", async () => {
    const { onChange } = setUp(["NIC", "Birth certificate", "Police report"]);
    await act(async () => drag.end?.({ active: { id: 0 }, over: { id: 2 } }));
    expect(onChange).toHaveBeenLastCalledWith(["Birth certificate", "Police report", "NIC"]);
    expect(rows()).toEqual(["Birth certificate", "Police report", "NIC"]);
  });

  it("keeps each row's text with it when a row above is removed", async () => {
    const { user } = setUp(["NIC", "Birth certificate"]);
    await user.click(screen.getByRole("button", { name: "Remove NIC" }));
    await user.type(screen.getByRole("textbox", { name: "Required document 1" }), "!");
    expect(rows()).toEqual(["Birth certificate!"]);
  });
});
