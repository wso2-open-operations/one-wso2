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

// Master Data → Onboarding Emails: the list of templates and the pairs new
// joiners are waiting on. Only the network is faked.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  OnboardingEmailTemplateChoices,
  OnboardingEmailTemplateListItem,
} from "../api/peopleOpsTypes";

vi.mock("@api/useUserInfo", () => ({
  useUserInfo: () => ({ data: { privileges: [987, 999] }, isPending: false, isError: false, refetch: () => {} }),
}));
vi.mock("../api/useEmployeeReport", () => ({ isPeopleBackendConfigured: () => true }));

const data = vi.hoisted(() => ({
  templates: [] as OnboardingEmailTemplateListItem[],
  choices: undefined as unknown as OnboardingEmailTemplateChoices,
  state: "ready" as "ready" | "loading" | "error",
}));
const query = <T,>(value: T) => ({ data: value, isPending: false, isSuccess: true, isError: false, refetch: vi.fn() });
const templatesQuery = () =>
  data.state === "loading"
    ? { data: undefined, isPending: true, isSuccess: false, isError: false, refetch: vi.fn() }
    : data.state === "error"
      ? { data: undefined, error: new Error("boom"), isPending: false, isSuccess: false, isError: true, refetch: vi.fn() }
      : query(data.templates);
vi.mock("../api/useOnboardingEmailTemplates", () => ({
  useOnboardingEmailTemplates: templatesQuery,
  useOnboardingEmailTemplateChoices: () => query(data.choices),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: OnboardingEmailTemplatesPage } = await import("./OnboardingEmailTemplatesPage");

const template = (over: Partial<OnboardingEmailTemplateListItem>): OnboardingEmailTemplateListItem => ({
  id: 1,
  countryCode: "LK",
  employmentType: "Permanent",
  subject: "Welcome aboard",
  cc: [],
  recruiter: "recruiter@example.com",
  fileCount: 2,
  updatedBy: "jane@example.com",
  updatedOn: "2026-12-01 05:30:00",
  ...over,
});

const choices = (over: Partial<OnboardingEmailTemplateChoices> = {}): OnboardingEmailTemplateChoices => ({
  countries: [
    { code: "BR", name: "Brazil" },
    { code: "LK", name: "Sri Lanka" },
    { code: "US", name: "US" },
  ],
  employmentTypes: ["Internship", "Permanent"],
  missing: [],
  unplaced: 0,
  ...over,
});

function Where() {
  const loc = useLocation();
  return <div data-testid="where">{loc.pathname + loc.search}</div>;
}

const show = () =>
  render(
    <NotificationsProvider>
      <MemoryRouter initialEntries={["/people-ops/master-data/onboarding-emails"]}>
        <OnboardingEmailTemplatesPage />
        <Where />
      </MemoryRouter>
    </NotificationsProvider>,
  );

beforeEach(() => {
  data.templates = [];
  data.state = "ready";
  data.choices = choices();
});

describe("OnboardingEmailTemplatesPage", () => {
  it("is titled Onboarding Emails", () => {
    show();
    expect(screen.getByRole("heading", { name: "Onboarding Emails" })).toBeTruthy();
    expect(screen.getByText("The email each new joiner gets, for each country and employment type.")).toBeTruthy();
  });

  it("says when there are no templates", () => {
    show();
    expect(screen.getByText("No onboarding email templates yet.")).toBeTruthy();
  });

  it("lists the templates, with a dash for a blank recruiter", () => {
    data.templates = [template({ id: 3 }), template({ id: 4, countryCode: "PL", recruiter: null })];
    show();
    for (const name of ["Country", "Employment type", "Subject", "Recruiter", "Files", "Updated"]) {
      expect(screen.getByRole("columnheader", { name })).toBeTruthy();
    }
    expect(screen.getByText("recruiter@example.com")).toBeTruthy();
    const rows = screen.getAllByRole("row");
    expect(within(rows[2]).getByText("—")).toBeTruthy();
    // 05:30 UTC on 1 Dec is still 30 Nov in Los Angeles, where the suite runs.
    expect(within(rows[1]).getByText(/30 Nov 2026/)).toBeTruthy();
    expect(within(rows[1]).getByText(/jane@example.com/)).toBeTruthy();
  });

  it("shows each template's country by name and code", () => {
    data.templates = [template({ id: 3 }), template({ id: 4, countryCode: "US" })];
    show();
    const rows = screen.getAllByRole("row");
    expect(within(rows[1]).getByRole("cell", { name: "Sri Lanka (LK)" })).toBeTruthy();
    expect(within(rows[2]).getByRole("cell", { name: "US" })).toBeTruthy();
  });

  it("shows neither rows nor the empty text while loading", () => {
    data.state = "loading";
    data.templates = [template({ id: 3 })];
    show();
    expect(screen.queryByText("No onboarding email templates yet.")).toBeNull();
    expect(screen.queryByText("Welcome aboard")).toBeNull();
  });

  it("shows the error, not the empty text, when the list fails", () => {
    data.state = "error";
    show();
    expect(screen.getByText(/Couldn't load the onboarding emails/)).toBeTruthy();
    expect(screen.queryByText("No onboarding email templates yet.")).toBeNull();
  });

  it("makes the subject a real link to the editor", () => {
    data.templates = [template({ id: 3 })];
    show();
    expect(screen.getByRole("link", { name: "Welcome aboard" }).getAttribute("href")).toBe(
      "/people-ops/master-data/onboarding-emails/3",
    );
  });

  it("opens a template's editor when its row is clicked", async () => {
    data.templates = [template({ id: 3 })];
    show();
    await userEvent.click(screen.getByText("Welcome aboard"));
    expect(screen.getByTestId("where").textContent).toBe("/people-ops/master-data/onboarding-emails/3");
  });

  it("names the new joiners waiting on a missing template", () => {
    data.choices = choices({
      missing: [
        { countryCode: "BR", employmentType: "Internship", waiting: 1, hasLocation: true },
        { countryCode: "LK", employmentType: "Intern", waiting: 2, hasLocation: true },
      ],
    });
    show();
    expect(screen.getByText("Brazil (BR) · Internship — 1 new joiner waiting")).toBeTruthy();
    expect(screen.getByText("Sri Lanka (LK) · Intern — 2 new joiners waiting")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Create" })[0].hasAttribute("disabled")).toBe(false);
  });

  it("disables Create for a country that isn't a hiring location yet", async () => {
    data.choices = choices({
      missing: [{ countryCode: "PL", employmentType: "Permanent", waiting: 1, hasLocation: false }],
    });
    show();
    const create = screen.getByRole("button", { name: "Create" });
    expect(create.hasAttribute("disabled")).toBe(true);
    await userEvent.hover(create.parentElement as HTMLElement);
    expect(await screen.findByText("PL isn't a hiring location in the People App yet.")).toBeTruthy();
  });

  it("counts new joiners with no country or employment type", () => {
    data.choices = choices({ unplaced: 2 });
    show();
    expect(screen.getByText("2 new joiners have no country or employment type in the ATS")).toBeTruthy();
  });

  it("says so when nothing is missing", () => {
    show();
    expect(screen.getByText("Every new joiner has an onboarding email template.")).toBeTruthy();
  });
});

describe("New template dialog", () => {
  const missingBr = () =>
    choices({ missing: [{ countryCode: "BR", employmentType: "Internship", waiting: 1, hasLocation: true }] });

  it("opens from Create with both drop-downs filled", async () => {
    data.choices = missingBr();
    show();
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("combobox", { name: "Country" }).textContent).toBe("Brazil (BR)");
    expect(within(dialog).getByRole("combobox", { name: "Employment type" }).textContent).toBe("Internship");
  });

  it("lists the hiring countries by name, in the order given", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "New template" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("combobox", { name: "Country" }));
    const options = screen.getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Brazil (BR)", "Sri Lanka (LK)", "US"]);
  });

  it("starts empty when reopened from New template", async () => {
    data.choices = missingBr();
    show();
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.click(screen.getByRole("button", { name: "New template" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("combobox", { name: "Country" }).textContent?.replace(/\u200B/g, "")).toBe("");
    expect(within(dialog).getByRole("combobox", { name: "Employment type" }).textContent?.replace(/\u200B/g, "")).toBe("");
  });

  it("refuses a pair that already has a template, and links to it", async () => {
    data.choices = missingBr();
    data.templates = [template({ id: 3 })];
    show();
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("combobox", { name: "Country" }));
    await userEvent.click(screen.getByRole("option", { name: "Sri Lanka (LK)" }));
    await userEvent.click(within(dialog).getByRole("combobox", { name: "Employment type" }));
    await userEvent.click(screen.getByRole("option", { name: "Permanent" }));
    expect(within(dialog).getByRole("button", { name: "Continue" }).hasAttribute("disabled")).toBe(true);
    expect(within(dialog).getByText(/Sri Lanka \(LK\) · Permanent already has an onboarding email\./)).toBeTruthy();
    const link = within(dialog).getByRole("link", { name: /open it/i });
    expect(link.getAttribute("href")).toBe("/people-ops/master-data/onboarding-emails/3");
  });

  it("offers Copy from only when templates exist", async () => {
    data.choices = missingBr();
    show();
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(screen.queryByRole("radio", { name: "Copy from…" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Paste HTML" })).toBeTruthy();
  });

  it("continues with a copy of an existing template", async () => {
    data.choices = missingBr();
    data.templates = [template({ id: 3 })];
    show();
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("radio", { name: "Copy from…" }));
    await userEvent.click(within(dialog).getByRole("combobox", { name: "Template to copy" }));
    await userEvent.click(screen.getByRole("option", { name: /Sri Lanka \(LK\) · Permanent/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Continue" }));
    expect(screen.getByTestId("where").textContent).toBe(
      "/people-ops/master-data/onboarding-emails/new?country=BR&type=Internship&from=3",
    );
  });

  it("continues with pasted HTML", async () => {
    data.choices = missingBr();
    data.templates = [template({ id: 3 })];
    show();
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    const dialog = screen.getByRole("dialog");
    await userEvent.click(within(dialog).getByRole("radio", { name: "Paste HTML" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Continue" }));
    expect(screen.getByTestId("where").textContent).toBe(
      "/people-ops/master-data/onboarding-emails/new?country=BR&type=Internship&from=paste",
    );
  });
});
