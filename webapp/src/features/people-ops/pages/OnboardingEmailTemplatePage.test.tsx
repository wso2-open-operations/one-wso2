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

// The onboarding email template editor. Only the network, the employee picker
// and the in-place body editor are faked; the placeholders and the save checks
// are the real ones.

import { useImperativeHandle } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@api/http";
import type { OnboardingEmailTemplateView } from "../api/peopleOpsTypes";

vi.mock("@api/useUserInfo", () => ({
  useUserInfo: () => ({ data: { privileges: [987, 999] }, isPending: false, isError: false, refetch: () => {} }),
}));
vi.mock("../api/useEmployeeReport", () => ({ isPeopleBackendConfigured: () => true }));

const data = vi.hoisted(() => ({
  views: {} as Record<number, unknown>,
  failure: null as unknown,
  refetch: vi.fn(),
  create: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
  preview: vi.fn(),
  insertHtml: vi.fn(),
  asked: [] as (number | null)[],
  fresh: true,
  readers: new Set<() => void>(),
  choices: undefined as unknown,
}));

vi.mock("../api/useOnboardingEmailTemplates", async () => {
  const { useEffect, useState } = await import("react");
  return {
  useOnboardingEmailTemplate: (id: number | null) => {
    const [, again] = useState(0);
    useEffect(() => {
      const read = () => again((n) => n + 1);
      data.readers.add(read);
      return () => void data.readers.delete(read);
    }, []);
    data.asked.push(id);
    const view = id === null ? undefined : data.views[id];
    return {
      data: view,
      error: data.failure,
      isFetchedAfterMount: data.fresh,
      isFetching: !data.fresh,
      isError: id !== null && data.failure !== null,
      refetch: data.refetch,
    };
  },
  useCreateOnboardingEmailTemplate: () => ({ mutateAsync: data.create }),
  useSaveOnboardingEmailTemplate: () => ({ mutateAsync: data.save }),
  useDeleteOnboardingEmailTemplate: () => ({ mutateAsync: data.remove }),
  usePreviewOnboardingEmailTemplate: () => ({ mutateAsync: data.preview }),
  useOnboardingEmailTemplateChoices: () => ({ data: data.choices }),
  };
});

vi.mock("../components/EmployeeEmailPicker", () => ({
  default: ({
    label,
    value,
    onChange,
    helperText,
  }: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    helperText?: React.ReactNode;
  }) => (
    <div>
      <label>
        {label}
        <input value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <span>{helperText}</span>
    </div>
  ),
}));

// The files section has its own tests; here it only shows what it is given.
vi.mock("../onboarding/TemplateFilesSection", () => ({
  default: ({ templateId, files }: { templateId: number; files: { name: string }[] }) => (
    <section aria-label="Files">
      Files of {templateId}: {files.map((f) => f.name).join(", ")}
    </section>
  ),
}));

// Stands in for the frame: shows what it was loaded with and lets a test "type" the whole email.
vi.mock("../onboarding/OnboardingEmailBodyEditor", () => ({
  default: function BodyEditorStandIn({
    html,
    onChange,
    handle,
  }: {
    html: string;
    onChange: (html: string) => void;
    handle?: React.Ref<{ insertHtml(html: string): void }>;
  }) {
    useImperativeHandle(handle, () => ({ insertHtml: data.insertHtml }));
    return (
      <div>
        <output data-testid="loaded">{html}</output>
        <textarea aria-label="Visual body" defaultValue="" onChange={(e) => onChange(e.target.value)} />
      </div>
    );
  },
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: OnboardingEmailTemplatePage } = await import("./OnboardingEmailTemplatePage");
const { DOCUMENTS_BUTTON_HTML, chipHtml } = await import("../onboarding/templateBody");

const LIST = "/people-ops/master-data/onboarding-emails";

const view = (over: Partial<OnboardingEmailTemplateView> = {}): OnboardingEmailTemplateView => ({
  id: 3,
  countryCode: "LK",
  employmentType: "Permanent",
  subject: "Welcome aboard",
  body: '<p>Hi <!-- [FIRST_NAME] --></p><!-- [REQUIRED_DOCUMENTS] --><a href="<!-- [DOCUMENTS_LINK] -->">Upload</a>',
  cc: ["hr@example.com"],
  recruiter: "recruiter@example.com",
  requiredDocuments: ["NIC", "Birth certificate"],
  files: [
    { name: "Policy.pdf", size: 2048, uploadedOn: "2026-12-01" },
    { name: "Guide.docx", size: 4096, uploadedOn: "2026-12-02" },
  ],
  updatedBy: "jane@example.com",
  updatedOn: "2026-12-20 09:05:00",
  version: "2026-12-20 09:05:00.123456",
  ...over,
});

function Where() {
  const loc = useLocation();
  return (
    <>
      <div data-testid="where">{loc.pathname + loc.search}</div>
      <div data-testid="how">{useNavigationType()}</div>
    </>
  );
}

const tree = (path: string) => (
    <NotificationsProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={`${LIST}/new`} element={<OnboardingEmailTemplatePage />} />
          <Route path={`${LIST}/:id`} element={<OnboardingEmailTemplatePage />} />
          <Route path={LIST} element={<div>The list</div>} />
        </Routes>
        <Where />
      </MemoryRouter>
    </NotificationsProvider>
);

const show = (path: string) => render(tree(path));

const where = () => screen.getByTestId("where").textContent;
const field = (name: string) => screen.getByRole("textbox", { name });
const button = (name: string) => screen.getByRole("button", { name });
const NEW = `${LIST}/new?country=BR&type=Internship`;

beforeEach(() => {
  data.choices = {
    countries: [
      { code: "BR", name: "Brazil" },
      { code: "LK", name: "Sri Lanka" },
    ],
    employmentTypes: ["Internship", "Permanent"],
    missing: [],
    unplaced: 0,
  };
  data.views = { 3: view() };
  data.failure = null;
  data.fresh = true;
  data.asked = [];
  data.refetch.mockReset().mockImplementation(async () => ({ data: data.views[3] }));
  data.create.mockReset().mockResolvedValue(view({ id: 9, countryCode: "BR", employmentType: "Internship", files: [] }));
  data.save.mockReset().mockImplementation(async (change) => view({ ...change, version: "2026-12-20 09:06:00.000001" }));
  data.remove.mockReset().mockResolvedValue(undefined);
  data.preview.mockReset().mockResolvedValue({ subject: "Welcome aboard, Jane", body: "<p>Hi Jane</p>" });
  data.insertHtml.mockReset();
});

describe("a new template", () => {
  it("starts from a copy of the template picked, with no recruiter and no files section", async () => {
    show(`${NEW}&from=3`);
    expect(data.asked).toContain(3);
    expect(field("Subject")).toHaveValue("Welcome aboard");
    expect(screen.getByRole("combobox", { name: "Cc" })).toBeInTheDocument();
    expect(screen.getByText("hr@example.com")).toBeInTheDocument();
    expect(field("Recruiter")).toHaveValue("");
    expect(field("Required document 1")).toHaveValue("NIC");
    expect(field("Required document 2")).toHaveValue("Birth certificate");
    expect(screen.queryByRole("region", { name: "Files" })).toBeNull();
    expect(screen.queryByText(/^Updated /)).toBeNull();
  });

  it("creates it, then opens it in place of this page in the history", async () => {
    const user = userEvent.setup();
    show(`${NEW}&from=3`);
    await user.click(button("Save"));
    await waitFor(() => expect(where()).toBe(`${LIST}/9`));
    expect(data.create).toHaveBeenCalledWith({
      countryCode: "BR",
      employmentType: "Internship",
      subject: "Welcome aboard",
      body: view().body,
      cc: ["hr@example.com"],
      recruiter: null,
      requiredDocuments: ["NIC", "Birth certificate"],
    });
    expect(screen.getByTestId("how")).toHaveTextContent("REPLACE");
  });

  it("opens on Edit HTML with an empty body when pasting", () => {
    show(`${NEW}&from=paste`);
    expect(screen.getByRole("tab", { name: "Edit HTML" })).toHaveAttribute("aria-selected", "true");
    expect(field("HTML")).toHaveValue("");
    expect(data.asked.every((id) => id === null)).toBe(true);
  });

  it.each([["?type=Internship&from=paste"], ["?country=BR&from=paste"], ["?country=BR&type=Internship"], [""]])(
    "says the link is wrong when the query is %j",
    (query) => {
      show(`${LIST}/new${query}`);
      expect(screen.getByText(/That link isn't right/)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Back to Onboarding Emails" })).toHaveAttribute("href", LIST);
    },
  );
});

describe("the title", () => {
  it("names a new template's country", () => {
    show(`${NEW}&from=paste`);
    expect(screen.getByRole("heading", { name: "Brazil (BR) · Internship" })).toBeInTheDocument();
  });

  it("spans the page's full width, like the list", () => {
    show(`${LIST}/3`);
    const page = screen.getByRole("heading", { name: "Sri Lanka (LK) · Permanent" }).closest(".MuiStack-root") as HTMLElement;
    expect(["", "none"]).toContain(getComputedStyle(page).maxWidth);
  });

  it("shows the country code until the countries load", () => {
    data.choices = undefined;
    show(`${LIST}/3`);
    expect(screen.getByRole("heading", { name: "LK · Permanent" })).toBeInTheDocument();
  });
});

describe("an existing template", () => {
  it("shows when and by whom it was last changed", () => {
    show(`${LIST}/3`);
    expect(screen.getByText("Updated 20 Dec 2026 by jane@example.com")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sri Lanka (LK) · Permanent" })).toBeInTheDocument();
    expect(field("Subject")).toHaveValue("Welcome aboard");
    expect(field("Recruiter")).toHaveValue("recruiter@example.com");
  });

  it("shows the template's files, as the latest read has them", () => {
    show(`${LIST}/3`);
    expect(screen.getByRole("region", { name: "Files" })).toHaveTextContent("Files of 3: Policy.pdf, Guide.docx");
  });

  it("saves with the version it was opened at and says so", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.type(field("Subject"), "!");
    await user.click(button("Save"));
    await waitFor(() => expect(screen.getByText("Onboarding email saved")).toBeInTheDocument());
    expect(data.save).toHaveBeenCalledWith({
      version: "2026-12-20 09:05:00.123456",
      subject: "Welcome aboard!",
      body: view().body,
      cc: ["hr@example.com"],
      recruiter: "recruiter@example.com",
      requiredDocuments: ["NIC", "Birth certificate"],
    });
  });

  it("shows its required documents in order, and saves a change to them", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    expect(field("Required document 1")).toHaveValue("NIC");
    expect(field("Required document 2")).toHaveValue("Birth certificate");
    expect(screen.getByText("New joiners upload one file for each, in this order.")).toBeInTheDocument();
    await user.click(button("Add document"));
    await user.type(field("Required document 3"), "Police report");
    await user.click(button("Save"));
    await waitFor(() => expect(data.save).toHaveBeenCalled());
    expect(data.save.mock.calls[0][0].requiredDocuments).toEqual(["NIC", "Birth certificate", "Police report"]);
  });

  it("saves again at the version the last save gave", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.click(button("Save"));
    await waitFor(() => expect(data.save).toHaveBeenCalledTimes(1));
    await user.click(button("Save"));
    await waitFor(() => expect(data.save).toHaveBeenCalledTimes(2));
    expect(data.save.mock.calls[1][0].version).toBe("2026-12-20 09:06:00.000001");
  });

  it("says the template doesn't exist, with a way back, when it's a 404", () => {
    data.failure = new HttpError("https://people.test/x", 404, JSON.stringify({ message: "Not found" }));
    show(`${LIST}/77`);
    expect(screen.getByText(/doesn't exist/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Onboarding Emails" })).toHaveAttribute("href", LIST);
  });

  it("explains that admins handle these new joiners, in the recruiter helper text, only when the recruiter is empty", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    expect(screen.queryByText(/Only admins handle these new joiners/)).toBeNull();
    await user.clear(field("Recruiter"));
    expect(
      screen.getByText("Only admins handle these new joiners while there's no recruiter."),
    ).toBeInTheDocument();
  });
});

describe("opening on fresh data", () => {
  it("waits for the read made since opening, not the cached one, and saves at its version", async () => {
    const user = userEvent.setup();
    data.fresh = false;
    data.views[3] = view({ subject: "Cached subject", version: "old" });
    show(`${LIST}/3`);
    expect(screen.queryByRole("textbox", { name: "Subject" })).toBeNull();
    data.fresh = true;
    data.views[3] = view({ subject: "Fresh subject", version: "new" });
    act(() => data.readers.forEach((read) => read()));
    expect(await screen.findByDisplayValue("Fresh subject")).toBeInTheDocument();
    await user.click(button("Save"));
    await waitFor(() => expect(data.save).toHaveBeenCalled());
    expect(data.save.mock.calls[0][0].version).toBe("new");
  });
});

describe("failed saves and deletes", () => {
  it("shows the People App's message when a save is refused, and stays", async () => {
    const user = userEvent.setup();
    data.save.mockRejectedValueOnce(
      new HttpError("https://people.test/x", 400, JSON.stringify({ message: "The subject is too long." })),
    );
    show(`${LIST}/3`);
    await user.click(button("Save"));
    expect(await screen.findByText("The subject is too long.")).toBeInTheDocument();
    expect(where()).toBe(`${LIST}/3`);
  });

  it("shows the message as it is when creating a duplicate pair, not the stale one", async () => {
    const user = userEvent.setup();
    data.create.mockRejectedValueOnce(
      new HttpError("https://people.test/x", 409, JSON.stringify({ message: "BR · Internship already has one." })),
    );
    show(`${NEW}&from=3`);
    await user.click(button("Save"));
    expect(await screen.findByText("BR · Internship already has one.")).toBeInTheDocument();
    expect(screen.queryByText(/Someone else changed/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Reload" })).toBeNull();
    expect(where()).toContain("/new");
  });

  it("says it changed when a delete is refused as stale, and stays", async () => {
    const user = userEvent.setup();
    data.remove.mockRejectedValueOnce(new HttpError("https://people.test/x", 409, ""));
    show(`${LIST}/3`);
    await user.click(button("Delete"));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(
      await screen.findByText("Someone else changed this template. Reload to see their version."),
    ).toBeInTheDocument();
    expect(where()).toBe(`${LIST}/3`);
  });

  it("goes straight back after a save: the saved form isn't an unsaved change", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.type(field("Subject"), "!");
    await user.click(button("Save"));
    await waitFor(() => expect(screen.getByText("Onboarding email saved")).toBeInTheDocument());
    await user.click(button("Cancel"));
    expect(screen.queryByText("Discard your changes?")).toBeNull();
    expect(where()).toBe(LIST);
  });
});

describe("save checks", () => {
  it("asks once, listing what's left out, when the body has neither the Documents button nor the list, and saves on Save anyway", async () => {
    const user = userEvent.setup();
    data.views[3] = view({ body: "<p>Hi <!-- [FIRST_NAME] --></p>" });
    show(`${LIST}/3`);
    await user.click(button("Save"));
    const dialog = screen.getByRole("dialog", { name: "Save anyway?" });
    expect(dialog).toHaveTextContent("This email has no Documents button, so new joiners won't get a link to upload their documents.");
    expect(dialog).toHaveTextContent(
      "The email doesn't show the required documents. Insert the Required documents chip so candidates see the list.",
    );
    expect(data.save).not.toHaveBeenCalled();
    await user.click(button("Save anyway"));
    await waitFor(() => expect(data.save).toHaveBeenCalledTimes(1));
  });

  it("warns that an email with no required documents listed can't be sent", async () => {
    const user = userEvent.setup();
    data.views[3] = view({ requiredDocuments: [] });
    show(`${LIST}/3`);
    await user.click(button("Save"));
    const dialog = screen.getByRole("dialog", { name: "Save anyway?" });
    expect(dialog).toHaveTextContent("No required documents are listed, so this email can't be sent until you add some.");
    expect(dialog).not.toHaveTextContent("no Documents button");
  });

  it("disables Save while a required document's name has a problem", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.clear(field("Required document 2"));
    await user.type(field("Required document 2"), "nic");
    expect(screen.getByText('"nic" is listed twice.')).toBeInTheDocument();
    expect(button("Save")).toBeDisabled();
  });

  it("refuses a placeholder the People App can't fill in", async () => {
    const user = userEvent.setup();
    data.views[3] = view({ body: "<p><!-- [MANAGER] --></p>" });
    show(`${LIST}/3`);
    await user.click(button("Save"));
    expect(screen.getByText("The email has [MANAGER], which the People App can't fill in.")).toBeInTheDocument();
    expect(data.save).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Save anyway?" })).toBeNull();
  });

  it("disables Save for a cc that isn't an email address", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.type(screen.getByRole("combobox", { name: "Cc" }), "jane,");
    expect(screen.getByText(`"jane" isn't an email address.`)).toBeInTheDocument();
    expect(button("Save")).toBeDisabled();
  });

  it("drops a cc already there in another case", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.type(screen.getByRole("combobox", { name: "Cc" }), "HR@Example.com,");
    await user.click(button("Save"));
    await waitFor(() => expect(data.save).toHaveBeenCalled());
    expect(data.save.mock.calls[0][0].cc).toEqual(["hr@example.com"]);
  });
});

describe("when someone else changed it", () => {
  it("says so, and Reload reads it again and resets the form", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    data.save.mockRejectedValueOnce(new HttpError("https://people.test/x", 409, JSON.stringify({ message: "stale" })));
    await user.type(field("Subject"), " edited");
    await user.click(button("Save"));
    expect(
      await screen.findByText("Someone else changed this template. Reload to see their version."),
    ).toBeInTheDocument();
    data.views[3] = view({ subject: "Their subject", version: "2026-12-20 10:00:00.000000" });
    await user.click(button("Reload"));
    await waitFor(() => expect(field("Subject")).toHaveValue("Their subject"));
    expect(data.refetch).toHaveBeenCalled();
    expect(screen.queryByText(/Someone else changed/)).toBeNull();
    await user.click(button("Save"));
    await waitFor(() => expect(data.save).toHaveBeenCalledTimes(2));
    expect(data.save.mock.calls[1][0].version).toBe("2026-12-20 10:00:00.000000");
  });
});

describe("inserting placeholders", () => {
  it("offers the subject First name, Last name and Year, and puts one at the cursor", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.click(button("Insert into subject"));
    const items = screen.getAllByRole("menuitem").map((i) => i.textContent);
    expect(items).toEqual(["First name", "Last name", "Year"]);
    await user.click(screen.getByRole("menuitem", { name: "First name" }));
    expect(field("Subject")).toHaveValue("Welcome aboard<!-- [FIRST_NAME] -->");
  });

  it("offers the Visual body all five, a chip for a name and the button for the Documents button", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.click(button("Insert into body"));
    expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual([
      "First name",
      "Last name",
      "Year",
      "Documents button",
      "Required documents",
    ]);
    await user.click(screen.getByRole("menuitem", { name: "Year" }));
    expect(data.insertHtml).toHaveBeenLastCalledWith(chipHtml("YEAR"));
    await user.click(button("Insert into body"));
    await user.click(screen.getByRole("menuitem", { name: "Documents button" }));
    expect(data.insertHtml).toHaveBeenLastCalledWith(DOCUMENTS_BUTTON_HTML);
  });
});

describe("the body's views", () => {
  it("opens Visual on the template with its placeholders as chips", () => {
    show(`${LIST}/3`);
    expect(screen.getByTestId("loaded").textContent).toContain('data-placeholder="FIRST_NAME"');
    expect(screen.getByTestId("loaded").textContent).not.toContain("<!-- [FIRST_NAME] -->");
  });

  it("doesn't reload the frame as the body is typed in, but does on coming back from Edit HTML", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    const before = screen.getByTestId("loaded").textContent;
    await user.type(screen.getByLabelText("Visual body"), "x");
    expect(screen.getByTestId("loaded").textContent).toBe(before);
    await user.click(screen.getByRole("tab", { name: "Edit HTML" }));
    expect(field("HTML")).toHaveValue("x");
    await user.clear(field("HTML"));
    await user.type(field("HTML"), "<p>Typed</p>");
    await user.click(screen.getByRole("tab", { name: "Visual" }));
    expect(screen.getByTestId("loaded").textContent).toContain("<p>Typed</p>");
  });

  it("turns the chips back into placeholders in what it saves", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    fireEvent.change(screen.getByLabelText("Visual body"), {
      target: {
        value: `<p>Hi ${chipHtml("FIRST_NAME")} <a href="&lt;!-- [DOCUMENTS_LINK] --&gt;">Go</a></p>${chipHtml("REQUIRED_DOCUMENTS")}`,
      },
    });
    await user.click(button("Save"));
    await waitFor(() => expect(data.save).toHaveBeenCalled());
    expect(data.save.mock.calls[0][0].body).toBe(
      '<p>Hi <!-- [FIRST_NAME] --> <a href="<!-- [DOCUMENTS_LINK] -->">Go</a></p><!-- [REQUIRED_DOCUMENTS] -->',
    );
  });

  it("previews the template as the People App fills it in", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(await screen.findByText("Welcome aboard, Jane")).toBeInTheDocument();
    expect(data.preview).toHaveBeenCalledWith({
      subject: "Welcome aboard",
      body: view().body,
      requiredDocuments: ["NIC", "Birth certificate"],
    });
    expect(screen.getByTitle("Preview of the onboarding email")).toHaveAttribute("sandbox", "");
  });

  it("shows the People App's message when the preview is refused", async () => {
    const user = userEvent.setup();
    data.preview.mockRejectedValueOnce(
      new HttpError("https://people.test/x", 400, JSON.stringify({ message: "The email has [MANAGER]." })),
    );
    show(`${LIST}/3`);
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(await screen.findByText("The email has [MANAGER].")).toBeInTheDocument();
  });
});

describe("deleting", () => {
  it("asks with the files listed, deletes at the version opened, and goes back to the list", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.click(button("Delete"));
    const asked = screen.getByRole("dialog");
    expect(
      within(asked).getByText(
        /Delete the Sri Lanka \(LK\) · Permanent onboarding email and its 2 files\? New joiners without an email sent yet will show no onboarding email until a new one is created\./,
      ),
    ).toBeInTheDocument();
    expect(within(asked).getByText(/Policy\.pdf, Guide\.docx/)).toBeInTheDocument();
    await user.click(within(asked).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(where()).toBe(LIST));
    expect(data.remove).toHaveBeenCalledWith({ id: 3, version: "2026-12-20 09:05:00.123456" });
    expect(screen.getByText("Onboarding email deleted")).toBeInTheDocument();
  });

  it("is not offered before the template exists", () => {
    show(`${NEW}&from=paste`);
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  });
});

describe("cancelling", () => {
  it("goes straight back to the list when nothing changed", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.click(button("Cancel"));
    expect(where()).toBe(LIST);
  });

  it("asks first when there are unsaved changes", async () => {
    const user = userEvent.setup();
    show(`${LIST}/3`);
    await user.type(field("Subject"), "!");
    await user.click(button("Cancel"));
    expect(screen.getByText("Discard your changes?")).toBeInTheDocument();
    expect(where()).toBe(`${LIST}/3`);
    await user.click(button("Discard"));
    expect(where()).toBe(LIST);
  });
});
