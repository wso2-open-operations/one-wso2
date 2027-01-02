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

// The body field with the real editor, so the Insert menu, the frame and
// fromEditable run together. jsdom doesn't load a frame's srcdoc or edit text,
// so the test puts the email into the frame itself and places the caret.

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const preview = vi.hoisted(() => vi.fn());
vi.mock("../api/useOnboardingEmailTemplates", () => ({
  usePreviewOnboardingEmailTemplate: () => ({ mutateAsync: preview }),
}));

const { default: TemplateBodyField } = await import("./TemplateBodyField");

const BODY = "<p>Dear Jane,</p>";
const HINT = "Click into the email where it should go, then choose Insert.";

function setUp() {
  const onChange = vi.fn();
  render(<TemplateBodyField body={BODY} onChange={onChange} subject="Welcome" requiredDocuments={["NIC", "Police report"]} />);
  const frame = screen.getByTitle("Onboarding email") as HTMLIFrameElement;
  const doc = frame.contentDocument!;
  doc.body.innerHTML = BODY;
  fireEvent.load(frame);
  return { onChange, doc };
}

async function insert(label: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Insert into body" }));
  await user.click(await screen.findByRole("menuitem", { name: label }));
}

describe("TemplateBodyField insert", () => {
  it("saves Insert > First name as its placeholder", async () => {
    const { onChange, doc } = setUp();
    doc.getSelection()!.collapse(doc.querySelector("p")!.firstChild, 5);
    await insert("First name");
    expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining("<!-- [FIRST_NAME] -->"));
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  it("asks HR to click into the email when there is no caret, and inserts nothing", async () => {
    const { onChange, doc } = setUp();
    doc.getSelection()!.removeAllRanges();
    await insert("Year");
    expect(onChange).not.toHaveBeenCalled();
    expect(doc.querySelector("[data-placeholder]")).toBeNull();
    expect(screen.getByText(HINT)).toBeInTheDocument();
  });

  it("clears the hint after a successful insert", async () => {
    const { doc } = setUp();
    doc.getSelection()!.removeAllRanges();
    await insert("Year");
    expect(screen.getByText(HINT)).toBeInTheDocument();
    doc.getSelection()!.collapse(doc.querySelector("p")!.firstChild, 5);
    await insert("Year");
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  it("offers Required documents in the body and saves it as its placeholder", async () => {
    const { onChange, doc } = setUp();
    doc.getSelection()!.collapse(doc.querySelector("p")!.firstChild, 5);
    await insert("Required documents");
    expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining("<!-- [REQUIRED_DOCUMENTS] -->"));
  });

  it("previews with the required documents as they stand", async () => {
    setUp();
    preview.mockResolvedValue({ subject: "Welcome", body: "<ul><li>NIC</li></ul>" });
    await userEvent.setup().click(screen.getByRole("tab", { name: "Preview" }));
    expect(preview).toHaveBeenCalledWith({ subject: "Welcome", body: BODY, requiredDocuments: ["NIC", "Police report"] });
  });

  it("clears the hint when the view changes", async () => {
    const { doc } = setUp();
    doc.getSelection()!.removeAllRanges();
    await insert("Year");
    await userEvent.setup().click(screen.getByRole("tab", { name: "Edit HTML" }));
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });
});
