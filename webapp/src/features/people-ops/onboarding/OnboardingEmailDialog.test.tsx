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

// The onboarding email dialog: what the new joiner will get, exactly as the
// People App builds it, and what HR can do before it goes — change the cc, the
// subject and the email, save that as a draft, reset it to the template, and
// send it, once. The body editor has its own tests; here it is a stand-in that
// shows what the dialog gives it.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@api/http";
import type { NewJoiner, OnboardingEmail } from "../api/peopleOpsTypes";

const state = vi.hoisted(() => ({
  data: undefined as unknown,
  isPending: false,
  isError: false,
  error: null as unknown,
  refetch: vi.fn(),
  asked: [] as unknown[],
}));
// What the dialog asked the body editor to do with the email's bullets.
const bulletsAsked = vi.hoisted(() => ({ lists: [] as string[][] }));
const mutations = vi.hoisted(() => ({
  save: { mutateAsync: vi.fn(), isPending: false },
  reset: { mutateAsync: vi.fn(), isPending: false },
  send: { mutateAsync: vi.fn(), isPending: false },
}));
vi.mock("../api/useOnboardingEmail", () => ({
  useOnboardingEmail: (id: unknown) => {
    state.asked.push(id);
    return state;
  },
  useSaveOnboardingEmail: () => mutations.save,
  useResetOnboardingEmail: () => mutations.reset,
  useSendOnboardingEmail: () => mutations.send,
}));
vi.mock("./OnboardingEmailBodyEditor", async () => {
  const { useImperativeHandle, useState } = await import("react");
  return {
    default: function BodyEditorStandIn({
      html,
      editable,
      onChange,
      handle,
    }: {
      html: string;
      editable: boolean;
      onChange: (html: string) => void;
      handle?: React.Ref<unknown>;
    }) {
      // The bullets it was asked to write; a fresh editor has none.
      const [bullets, setBullets] = useState<string | null>(null);
      useImperativeHandle(handle, () => ({
        insertHtml: () => false,
        setRequiredDocuments: (names: string[]) => {
          bulletsAsked.lists.push(names);
          setBullets(names.join(", "));
          onChange(`<p>Dear Jane,</p><ul data-required-documents="">${names.map((n) => `<li>${n}</li>`).join("")}</ul>`);
          return true;
        },
      }));
      return (
        <div
          data-testid="body-editor"
          data-html={html}
          data-editable={String(editable)}
          data-bullets={bullets ?? undefined}
        >
          <button type="button" onClick={() => onChange("<p>Edited</p>")}>
            Edit the body
          </button>
        </div>
      );
    },
  };
});

const { default: OnboardingEmailDialog } = await import("./OnboardingEmailDialog");

const JOINER = {
  offerId: 7,
  candidateVacancyId: 42,
  firstName: "Jane",
  lastName: "Doe",
  personalEmail: "jane@example.com",
  position: "Software Engineer",
  offerType: "General",
  employmentType: "Permanent",
  offerCountry: "LK",
  offerLocation: "Colombo",
  startDate: "2027-01-05",
  acceptedOn: "2026-12-10",
  onboardingEmailStatus: null,
  documentsStatus: null,
} satisfies NewJoiner;

// The email as the People App builds it: its bullets marked, so the dialog can rewrite them.
const BODY = '<p>Dear Jane,</p><ul data-required-documents=""><li>NIC</li><li>Birth certificate</li></ul>';
const EMAIL: OnboardingEmail = {
  candidateVacancyId: 42,
  to: "jane@example.com",
  cc: ["offers@example.com", "hr@example.com"],
  subject: "Welcome Aboard - Jane Doe",
  body: BODY,
  attachments: [
    { name: "HR profiles template.docx", size: 979 },
    { name: "New Joinee Information.xlsx", size: 1637 },
  ],
  requiredDocuments: ["NIC", "Birth certificate"],
  status: "TEMPLATE",
  sentBy: null,
  sentOn: null,
  debugRecipients: [],
};
const DRAFT: OnboardingEmail = { ...EMAIL, subject: "Welcome, Jane", status: "DRAFT" };
const SENT: OnboardingEmail = { ...DRAFT, status: "SENT", sentBy: "hr@example.com", sentOn: "2026-12-19 21:50:34" };
const DEBUG = ["debug@example.com"];

function refused(status: number, message: string) {
  return new HttpError("https://people.test/new-joiners/42/onboarding-email", status, JSON.stringify({ message }));
}

const dialog = () => screen.getByRole("dialog", { name: /Onboarding email/ });
const asked = (title: string) => screen.getByRole("dialog", { name: title });
// A labelled field in the email's header: its <dt> names the <dd> after it.
const header = (label: string) => within(dialog()).getByText(label, { selector: "dt" }).nextElementSibling;
const subject = () => within(dialog()).getByRole("textbox", { name: "Subject" });
const ccBox = () => within(dialog()).getByRole("combobox", { name: "Cc" });
const ccField = () => ccBox().closest(".MuiAutocomplete-root") as HTMLElement;
const ccChips = () => Array.from(ccField().querySelectorAll(".MuiChip-label")).map((chip) => chip.textContent);
const button = (name: string) => within(dialog()).getByRole("button", { name });
const editor = () => within(dialog()).getByTestId("body-editor");
const documentRow = (n: number) => within(dialog()).getByRole("textbox", { name: `Required document ${n}` });
const documentNames = () =>
  within(within(dialog()).getByRole("list", { name: "Required documents" }))
    .getAllByRole("textbox")
    .map((box) => (box as HTMLInputElement).value);

function open(email: OnboardingEmail = EMAIL, onClose = vi.fn()) {
  state.data = email;
  render(<OnboardingEmailDialog joiner={JOINER} onClose={onClose} />);
  return onClose;
}

beforeEach(() => {
  Object.assign(state, { data: undefined, isPending: false, isError: false, error: null, refetch: vi.fn(), asked: [] });
  bulletsAsked.lists = [];
  for (const mutation of Object.values(mutations)) {
    mutation.mutateAsync.mockReset();
    mutation.mutateAsync.mockResolvedValue(undefined);
    mutation.isPending = false;
  }
});

describe("loading the onboarding email", () => {
  it("asks for the joiner's onboarding email and names them", () => {
    open();
    expect(state.asked).toContain(42);
    expect(within(dialog()).getByRole("heading", { name: /Onboarding email/ })).toBeInTheDocument();
    expect(within(dialog()).getByText("Jane Doe")).toBeInTheDocument();
  });

  it("explains why a joiner has no onboarding email, with nothing to retry", () => {
    state.isError = true;
    state.error = refused(404, "There's no onboarding email for BR Internship offers yet.");
    render(<OnboardingEmailDialog joiner={JOINER} onClose={vi.fn()} />);
    expect(within(dialog()).getByText("There's no onboarding email for BR Internship offers yet.")).toBeInTheDocument();
    expect(within(dialog()).queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(within(dialog()).queryByRole("button", { name: "Send" })).not.toBeInTheDocument();
  });

  it("offers a retry when loading fails for another reason", async () => {
    state.isError = true;
    state.error = refused(500, "Error reading the onboarding email's attachments");
    render(<OnboardingEmailDialog joiner={JOINER} onClose={vi.fn()} />);
    expect(within(dialog()).getByText(/Couldn't load the onboarding email\./)).toHaveTextContent(
      "Couldn't load the onboarding email. Error reading the onboarding email's attachments",
    );
    await userEvent.click(button("Retry"));
    expect(state.refetch).toHaveBeenCalled();
  });

  it("shows that it is loading", () => {
    state.isPending = true;
    render(<OnboardingEmailDialog joiner={JOINER} onClose={vi.fn()} />);
    expect(within(dialog()).getByLabelText("Loading the onboarding email")).toBeInTheDocument();
  });

  it("is closed while no joiner is picked", () => {
    render(<OnboardingEmailDialog joiner={null} onClose={vi.fn()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(state.asked.every((id) => id === null)).toBe(true);
  });
});

describe("an email not sent yet", () => {
  it("shows who it goes to, with the cc and the subject to change", () => {
    open();
    expect(header("To")).toHaveTextContent("jane@example.com");
    expect(ccChips()).toEqual(["offers@example.com", "hr@example.com"]);
    expect(subject()).toHaveValue("Welcome Aboard - Jane Doe");
  });

  it("lists each attachment with its size", () => {
    open();
    const files = within(dialog()).getByRole("list", { name: "Attachments" });
    expect(within(files).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "HR profiles template.docx979 B",
      "New Joinee Information.xlsx1.6 KB",
    ]);
  });

  it("says so when the folder has no files", () => {
    open({ ...EMAIL, attachments: [] });
    expect(within(dialog()).getByText("No files to attach.")).toBeInTheDocument();
  });

  it("lets HR change the email itself where it stands", () => {
    open();
    expect(editor()).toHaveAttribute("data-html", BODY);
    expect(editor()).toHaveAttribute("data-editable", "true");
  });

  it("says whether it is the template or a saved draft", () => {
    open();
    expect(within(dialog()).getByText("Template")).toBeInTheDocument();
  });

  it("shows a saved draft as a draft", () => {
    open(DRAFT);
    expect(within(dialog()).getByText("Draft")).toBeInTheDocument();
    expect(subject()).toHaveValue("Welcome, Jane");
  });

  it("says when there are unsaved changes", async () => {
    open();
    await userEvent.type(subject(), "!");
    expect(within(dialog()).getByText("Unsaved changes")).toBeInTheDocument();
  });

  it("names the only inbox it goes to while the People App is in debug mode", () => {
    open({ ...EMAIL, debugRecipients: DEBUG });
    expect(within(dialog()).getByText(/Debug mode is on/)).toHaveTextContent(
      "Debug mode is on: this email goes only to debug@example.com, not to the new joiner or anyone copied.",
    );
  });

  it("says nothing about debug mode while it is off", () => {
    open();
    expect(within(dialog()).queryByText(/Debug mode/)).not.toBeInTheDocument();
  });

  it("can't be sent when the ATS has no one to send it to", () => {
    open({ ...EMAIL, to: "" });
    expect(header("To")).toHaveTextContent("No personal email in the ATS");
    expect(button("Send")).toBeDisabled();
  });

  it("can't be changed or sent while a change is being made", () => {
    mutations.save.isPending = true;
    open();
    expect(subject()).toBeDisabled();
    expect(documentRow(1)).toBeDisabled();
    expect(editor()).toHaveAttribute("data-editable", "false");
    expect(button("Send")).toBeDisabled();
  });
});

describe("the joiner's required documents", () => {
  it("shows the joiner's list, to change for them here", () => {
    open();
    expect(within(dialog()).getByRole("heading", { name: "Required documents" })).toBeInTheDocument();
    expect(documentNames()).toEqual(["NIC", "Birth certificate"]);
  });

  it("rewrites the email's bullets as the list changes", async () => {
    const user = userEvent.setup();
    open();
    await user.click(within(dialog()).getByRole("button", { name: "Remove NIC" }));
    expect(bulletsAsked.lists.at(-1)).toEqual(["Birth certificate"]);
    expect(editor()).toHaveAttribute("data-bullets", "Birth certificate");
  });

  it("counts a change to the list as unsaved, and saves it with the draft", async () => {
    const user = userEvent.setup();
    open();
    await user.click(within(dialog()).getByRole("button", { name: "Remove NIC" }));
    expect(within(dialog()).getByText("Unsaved changes")).toBeInTheDocument();
    await user.click(button("Save draft"));
    expect(mutations.save.mutateAsync).toHaveBeenCalledWith({
      subject: "Welcome Aboard - Jane Doe",
      body: '<p>Dear Jane,</p><ul data-required-documents=""><li>Birth certificate</li></ul>',
      cc: ["offers@example.com", "hr@example.com"],
      requiredDocuments: ["Birth certificate"],
    });
  });

  it("can't be saved or sent while a document needs a name", async () => {
    const user = userEvent.setup();
    open();
    await user.click(within(dialog()).getByRole("button", { name: "Add document" }));
    expect(within(dialog()).getByText("A required document needs a name.")).toBeInTheDocument();
    expect(button("Save draft")).toBeDisabled();
    expect(button("Send")).toBeDisabled();
  });

  it("says when no documents are listed, and can't be sent", () => {
    open({ ...EMAIL, requiredDocuments: [] });
    expect(within(dialog()).getByText("No documents listed. Add at least one before sending.")).toBeInTheDocument();
    expect(button("Send")).toBeDisabled();
  });

  it("warns when the email doesn't mention a listed document, but still lets it be sent", () => {
    open({ ...EMAIL, body: "<p>Dear Jane,</p>" });
    expect(within(dialog()).getByText(/doesn't mention/)).toHaveTextContent(
      "The email doesn't mention NIC, Birth certificate. The joiner still sees every document when they upload in Careers.",
    );
    expect(button("Send")).toBeEnabled();
  });

  it("has no warning when the email mentions every document", () => {
    open();
    expect(within(dialog()).queryByText(/doesn't mention/)).not.toBeInTheDocument();
  });

  it("says a saved draft keeps its own list", () => {
    open(DRAFT);
    expect(
      within(dialog()).getByText("Saved with the draft. Reset to template to use the template's current list."),
    ).toBeInTheDocument();
  });

  it("says nothing about a draft's list for the template", () => {
    open();
    expect(within(dialog()).queryByText(/Saved with the draft/)).not.toBeInTheDocument();
  });

  it("puts the list and the email's bullets back when the changes are discarded", async () => {
    const user = userEvent.setup();
    open();
    await user.click(within(dialog()).getByRole("button", { name: "Remove NIC" }));
    await user.click(button("Reset to template"));
    await user.click(within(asked("Discard your changes?")).getByRole("button", { name: "Discard" }));
    expect(documentNames()).toEqual(["NIC", "Birth certificate"]);
    // The editor is loaded afresh with the email as it was, bullets and all.
    expect(editor()).not.toHaveAttribute("data-bullets");
    expect(editor()).toHaveAttribute("data-html", BODY);
  });
});

describe("saving a draft", () => {
  it("has nothing to save until something changes", () => {
    open();
    expect(button("Save draft")).toBeDisabled();
  });

  it("saves the changed subject, cc and email", async () => {
    const user = userEvent.setup();
    open();
    await user.type(subject(), "!");
    await user.type(ccBox(), "new@example.com{Enter}");
    await user.click(within(dialog()).getByRole("button", { name: "Edit the body" }));
    await user.click(button("Save draft"));
    expect(mutations.save.mutateAsync).toHaveBeenCalledWith({
      subject: "Welcome Aboard - Jane Doe!",
      body: "<p>Edited</p>",
      cc: ["offers@example.com", "hr@example.com", "new@example.com"],
      requiredDocuments: ["NIC", "Birth certificate"],
    });
  });

  it("takes several typed cc addresses at once, and drops one already there", async () => {
    const user = userEvent.setup();
    open();
    await user.type(ccBox(), "a@example.com, hr@example.com;b@example.com ");
    expect(ccChips()).toEqual(["offers@example.com", "hr@example.com", "a@example.com", "b@example.com"]);
  });

  it("keeps a cc address typed but not yet added", async () => {
    const user = userEvent.setup();
    open();
    await user.type(ccBox(), "late@example.com");
    await user.click(subject());
    expect(ccChips()).toEqual(["offers@example.com", "hr@example.com", "late@example.com"]);
  });

  it("removes a cc address", async () => {
    const user = userEvent.setup();
    open();
    await user.click(within(ccField().querySelector(".MuiChip-root") as HTMLElement).getByTestId("CancelIcon"));
    await user.click(button("Save draft"));
    expect(mutations.save.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ cc: ["hr@example.com"] }));
  });

  it("shows what the People App asks HR to fix", async () => {
    const user = userEvent.setup();
    mutations.save.mutateAsync.mockRejectedValue(refused(400, "Keep the subject on one line."));
    open();
    await user.type(subject(), "!");
    await user.click(button("Save draft"));
    expect(await within(dialog()).findByText("Keep the subject on one line.")).toBeInTheDocument();
  });
});

describe("resetting to the template", () => {
  it("has nothing to reset for the template with nothing changed", () => {
    open();
    expect(within(dialog()).queryByRole("button", { name: "Reset to template" })).not.toBeInTheDocument();
  });

  it("throws a saved draft away, after asking", async () => {
    const user = userEvent.setup();
    open(DRAFT);
    await user.click(button("Reset to template"));
    expect(within(asked("Reset to the template?")).getByText(/throws away the saved draft/)).toBeInTheDocument();
    await user.click(within(asked("Reset to the template?")).getByRole("button", { name: "Reset" }));
    expect(mutations.reset.mutateAsync).toHaveBeenCalled();
  });

  it("puts unsaved changes back to the template without asking the People App", async () => {
    const user = userEvent.setup();
    open();
    await user.type(subject(), "!");
    await user.click(button("Reset to template"));
    await user.click(within(asked("Discard your changes?")).getByRole("button", { name: "Discard" }));
    expect(subject()).toHaveValue("Welcome Aboard - Jane Doe");
    expect(mutations.reset.mutateAsync).not.toHaveBeenCalled();
  });
});

describe("sending", () => {
  it("asks first, naming who gets it and that it goes only once", async () => {
    const user = userEvent.setup();
    open();
    await user.click(button("Send"));
    const question = asked("Send the onboarding email?");
    expect(question).toHaveTextContent(
      "It goes to jane@example.com, with offers@example.com, hr@example.com copied. It can be sent only once, and can't be changed afterwards.",
    );
    await user.click(within(question).getByRole("button", { name: "Send" }));
    expect(mutations.send.mutateAsync).toHaveBeenCalled();
    expect(mutations.save.mutateAsync).not.toHaveBeenCalled();
  });

  it("names the documents the email doesn't mention", async () => {
    const user = userEvent.setup();
    open({ ...EMAIL, body: "<p>Dear Jane,</p>" });
    await user.click(button("Send"));
    expect(asked("Send the onboarding email?")).toHaveTextContent("The email doesn't mention NIC, Birth certificate.");
  });

  it("says it goes only to the debug inbox while the People App is in debug mode", async () => {
    const user = userEvent.setup();
    open({ ...EMAIL, debugRecipients: DEBUG });
    await user.click(button("Send"));
    expect(asked("Send the onboarding email?")).toHaveTextContent(
      "Debug mode is on, so it goes only to debug@example.com, not to jane@example.com or anyone copied.",
    );
  });

  it("saves unsaved changes first, then sends", async () => {
    const user = userEvent.setup();
    open();
    await user.type(subject(), "!");
    await user.click(button("Send"));
    expect(asked("Send the onboarding email?")).toHaveTextContent("Your changes are saved first.");
    await user.click(within(asked("Send the onboarding email?")).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(mutations.send.mutateAsync).toHaveBeenCalled());
    expect(mutations.save.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ subject: "Welcome Aboard - Jane Doe!" }));
    expect(mutations.save.mutateAsync.mock.invocationCallOrder[0]).toBeLessThan(mutations.send.mutateAsync.mock.invocationCallOrder[0]);
  });

  it("doesn't send when the changes can't be saved", async () => {
    const user = userEvent.setup();
    mutations.save.mutateAsync.mockRejectedValue(refused(400, "The subject can't be empty."));
    open();
    await user.clear(subject());
    await user.click(button("Send"));
    await user.click(within(asked("Send the onboarding email?")).getByRole("button", { name: "Send" }));
    expect(await within(dialog()).findByText("The subject can't be empty. The email wasn't sent.")).toBeInTheDocument();
    expect(mutations.send.mutateAsync).not.toHaveBeenCalled();
  });

  it("lets HR try again when the send fails", async () => {
    const user = userEvent.setup();
    mutations.send.mutateAsync.mockRejectedValue(refused(500, "Couldn't send the onboarding email. Try again."));
    open();
    await user.click(button("Send"));
    await user.click(within(asked("Send the onboarding email?")).getByRole("button", { name: "Send" }));
    expect(await within(dialog()).findByText("Couldn't send the onboarding email. Try again.")).toBeInTheDocument();
    expect(button("Send")).toBeEnabled();
  });

  it("won't send again when the email went out but the People App couldn't record it", async () => {
    const user = userEvent.setup();
    const message =
      "The onboarding email was sent, but the People App couldn't record it. Don't send it again; ask the People App team to record it.";
    mutations.send.mutateAsync.mockRejectedValue(refused(500, message));
    open();
    await user.click(button("Send"));
    await user.click(within(asked("Send the onboarding email?")).getByRole("button", { name: "Send" }));
    expect(await within(dialog()).findByText(message)).toBeInTheDocument();
    expect(button("Send")).toBeDisabled();
  });
});

describe("a sent email", () => {
  it("shows it as it went out, with who sent it and when", () => {
    open(SENT);
    expect(within(dialog()).getByText("Sent on 19 Dec 2026, 13:50 by hr@example.com.")).toBeInTheDocument();
    expect(header("To")).toHaveTextContent("jane@example.com");
    expect(header("Cc")).toHaveTextContent("offers@example.com, hr@example.com");
    expect(header("Subject")).toHaveTextContent("Welcome, Jane");
  });

  it("can't be changed, reset or sent again", () => {
    open(SENT);
    expect(within(dialog()).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(dialog()).queryByTestId("body-editor")).not.toBeInTheDocument();
    for (const name of ["Save draft", "Reset to template", "Send"]) {
      expect(within(dialog()).queryByRole("button", { name })).not.toBeInTheDocument();
    }
  });

  it("shows the email in a frame that can run nothing", () => {
    open(SENT);
    const frame = within(dialog()).getByTitle("Onboarding email as sent");
    expect(frame.tagName).toBe("IFRAME");
    expect(frame).toHaveAttribute("sandbox", "");
    expect(frame).toHaveAttribute("srcdoc", BODY);
  });

  it("shows the documents it asked for, with nothing to change", () => {
    open(SENT);
    const list = within(dialog()).getByRole("list", { name: "Required documents" });
    expect(within(list).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["NIC", "Birth certificate"]);
    expect(within(dialog()).queryByRole("button", { name: "Add document" })).not.toBeInTheDocument();
  });

  it("says when it asked for no documents", () => {
    // Emails sent before the documents list read as asking for none.
    open({ ...SENT, requiredDocuments: [] });
    expect(within(dialog()).getByText("No documents were asked for.")).toBeInTheDocument();
  });
});

describe("closing", () => {
  it("closes at once with nothing unsaved", async () => {
    const onClose = open();
    await userEvent.click(button("Close"));
    expect(onClose).toHaveBeenCalled();
  });

  it("asks before throwing away unsaved changes", async () => {
    const user = userEvent.setup();
    const onClose = open();
    await user.type(subject(), "!");
    await user.click(button("Close"));
    await user.click(within(asked("Discard your changes?")).getByRole("button", { name: "Keep editing" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(subject()).toHaveValue("Welcome Aboard - Jane Doe!");
    await user.click(button("Close"));
    await user.click(within(asked("Discard your changes?")).getByRole("button", { name: "Discard" }));
    expect(onClose).toHaveBeenCalled();
  });
});
