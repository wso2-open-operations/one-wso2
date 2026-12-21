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

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { HttpError } from "@api/http";
import type { IsacCompanyEngagement, IsacCompanyProfile } from "./companyTypes";
import IsacCompanyDetailPage, { type CompanyTab } from "./CompanyDetailPage";

const m = vi.hoisted(() => ({
  profile: {} as Record<string, unknown>,
  follow: {} as Record<string, unknown>,
  setFollow: { mutate: vi.fn(), isPending: false, isError: false, error: null as unknown },
  engagement: {} as Record<string, unknown>,
  engagementArgs: [] as [number, string, string][],
  reo: {} as Record<string, unknown>,
  contacts: {} as Record<string, unknown>,
  lookup: {} as Record<string, unknown>,
  apply: {} as Record<string, unknown>,
  exclusion: {} as Record<string, unknown>,
  sync: {} as Record<string, unknown>,
  estimate: {} as Record<string, unknown>,
  reveal: {} as Record<string, unknown>,
  promote: {} as Record<string, unknown>,
  syncRun: {} as Record<string, unknown>,
  canSync: true as boolean | undefined,
}));
const mutation = () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, error: null, data: undefined as unknown });
vi.mock("./useCompanyActions", () => ({
  useIsacCompanyReo: () => m.reo,
  useIsacCompanyContacts: () => m.contacts,
  useLookUpCompanyEnrichment: () => m.lookup,
  useApplyCompanyEnrichment: () => m.apply,
  useSetAdExclusion: () => m.exclusion,
  useSyncCompanyToSalesforce: () => m.sync,
  useRevealEstimate: () => m.estimate,
  useRevealContacts: () => m.reveal,
  usePromoteReoLead: () => m.promote,
}));
vi.mock("../api/useIsac", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/useIsac")>()),
  useIsacSyncRun: (runId: string | null) => (runId ? m.syncRun : { data: undefined, isError: false }),
  useIsacCanSyncSalesforce: () => m.canSync,
}));
vi.mock("../components/IsacShell", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("../leads/LeadHistory", () => ({
  RecordHistory: ({ entity, id }: { entity: string; id: number }) => <div>{`${entity} history ${id}`}</div>,
}));
vi.mock("./useCompanies", () => ({
  useIsacCompanyProfile: () => m.profile,
  useIsacCompanyFollow: () => m.follow,
  useSetIsacCompanyFollow: () => m.setFollow,
  useIsacCompanyEnrichment: () => ({ data: { enrichments: [{ id: 1, source: "apollo", status: "success", provided_fields: ["industry"], confidence: "high", enriched_at: "2026-11-02" }], fields_filled: 8, fields_total: 12 } }),
  useIsacCompanyLeads: () => ({ data: { items: [{ id: 31, first_name: "Ann", last_name: "Lee", email: "a@x", lead_stage: "mql" }], total: 1 } }),
  useIsacCompanyEngagement: (id: number, from: string, to: string) => {
    m.engagementArgs.push([id, from, to]);
    return m.engagement;
  },
}));

const counts = { sf_accounts: 1, certifications: 0, pardot_leads: 2, pardot_snapshots: 0, linkedin: 0, g2_visits: 0, g2_intent: 1, contacts: 0 };
const PROFILE: IsacCompanyProfile = {
  id: 7,
  canonical_name: "Acme",
  domain: "acme.com",
  industry: "Software",
  funnel_stage: "pursue",
  intent_score: 55,
  awareness_score: 40,
  employees: 1200,
  source_mappings: [{ id: 1, source_system: "g2", source_company_name: "Acme Inc" }],
  source_counts: counts,
  section_limit: 2,
  sf_accounts: [{ id: 1, sf_account_id: "001A", account_life_cycle: "Customer" }],
  certifications: [],
  pardot_leads: [{ id: 1, email: "x@acme.com" }, { id: 2, email: "y@acme.com" }],
  pardot_snapshots: [],
  linkedin_stats: [],
  g2_visits: [],
  g2_intent: [{ id: 1, last_seen: "2026-11-20", buying_stage: "decision", total_pageviews: 9 }],
};
const ENGAGEMENT: IsacCompanyEngagement = {
  company_id: 7,
  g2: { total_pageviews: 0, buying_stage: null, activity_level: null, last_seen: null, products: [], signals: [], top_pages: [], intent_topics: [] },
  linkedin: {
    total_impressions: 500,
    total_clicks: 12,
    ctr: 2.4,
    campaigns: [
      { campaign_name: "Spring push", impressions: 400, clicks: 10, ctr: 2.5, spent: 90, first_date: null, last_date: null, ad_format: "SPONSORED_UPDATE", objective_type: null, status: "ACTIVE", campaign_url: "javascript:alert(1)", ads: [{ name: "Hero video", status: "ACTIVE", impressions: 300, clicks: 8, ctr: 2.7, spent: 60, ad_url: "https://www.linkedin.com/feed/update/1" }] },
      { campaign_name: "Retarget", impressions: 100, clicks: 2, ctr: 2, spent: 30, first_date: null, last_date: null, ad_format: null, objective_type: null, status: null, campaign_url: null, ads: [] },
    ],
  },
};

const open = (path: string, tab: CompanyTab = "overview") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/marketing-ops/isac/companies/:companyId" element={<IsacCompanyDetailPage tab="overview" />} />
        <Route path={`/marketing-ops/isac/companies/:companyId/${tab}`} element={<IsacCompanyDetailPage tab={tab} />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  m.canSync = true;
  m.profile = { data: PROFILE, isPending: false, isError: false, isFetching: false };
  m.follow = { data: { company_id: 7, following: false, follower_count: 3 }, isError: false };
  m.setFollow = { mutate: vi.fn(), isPending: false, isError: false, error: null };
  m.engagement = { data: ENGAGEMENT, isPending: false, isError: false, isPlaceholderData: false };
  m.engagementArgs = [];
  m.reo = { data: { company_id: 7, accounts: [], leads: [] }, isSuccess: true, isError: false };
  m.contacts = { data: CONTACTS, isPending: false, isError: false };
  m.syncRun = { data: { status: "done", counts: { queued: 1 } }, isError: false, isFetching: false, refetch: vi.fn() };
  for (const k of ["lookup", "apply", "exclusion", "sync", "estimate", "reveal", "promote"] as const) m[k] = mutation();
});

const CONTACTS = {
  has_domain: true,
  cooldown: { cached: true, days_ago: 3, days_remaining: 27 },
  discovery: { total_available: 40, provider_totals: { apollo: 40 } },
  credits: { zoominfo_remaining: 120, as_of: null },
  total: 2,
  contacts: [
    { id: 11, first_name: "Kim", last_name: "Park", job_title: "CTO", source: "apollo", email: null, phone: null, mobile_phone: null, linkedin_url: null, has_email: true, has_direct_phone: false, has_mobile_phone: true, match_confidence: 91, direct_phone_do_not_call: null, mobile_phone_do_not_call: true },
    { id: 12, first_name: "Lee", last_name: "Ray", job_title: "VP", source: "zoominfo", email: "lee@acme.com", phone: null, mobile_phone: null, linkedin_url: null, has_email: true, has_direct_phone: false, has_mobile_phone: false, match_confidence: 70, direct_phone_do_not_call: null, mobile_phone_do_not_call: null },
  ],
};

describe("company page", () => {
  it("shows the company, its links out and the way back to the list", () => {
    open("/marketing-ops/isac/companies/7?back=stage%3Dpursue");
    expect(screen.getByRole("heading", { name: "Acme" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Companies" })).toHaveAttribute("href", "/marketing-ops/isac/companies?stage=pursue");
    expect(screen.getByRole("link", { name: "acme.com" })).toHaveAttribute("href", "https://acme.com");
    expect(screen.queryByRole("link", { name: "Open in ISAC" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open in Salesforce" })).toHaveAttribute("href", expect.stringContaining("001A"));
    expect(screen.getByRole("tab", { name: "Source data (4)" })).toHaveAttribute("href", "/marketing-ops/isac/companies/7/sources?back=stage%3Dpursue");
    expect(screen.getByRole("tab", { name: "Contacts (2)" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Developer intent/ })).not.toBeInTheDocument();
    expect(screen.getAllByText("Software")).toHaveLength(2);
  });

  it("summarises the company, with who filled each field and its leads' journey", () => {
    open("/marketing-ops/isac/companies/7");
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getByText("1,200", { selector: "h6" })).toBeInTheDocument();
    expect(screen.getAllByText("Apollo").length).toBeGreaterThan(0);
    expect(screen.getByText("8 of 12 fields filled")).toBeInTheDocument();
    expect(screen.getByText("g2: Acme Inc")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ann Lee" })).toHaveAttribute("href", "/marketing-ops/isac/leads/31");
  });

  it("follows the company", async () => {
    open("/marketing-ops/isac/companies/7");
    await userEvent.click(screen.getByRole("button", { name: "Follow · 3" }));
    expect(m.setFollow.mutate).toHaveBeenCalledWith(true);
  });

  it("says a missing company doesn't exist, without asking ISAC for a bad id", () => {
    m.profile = { data: undefined, isPending: false, isError: true, error: new HttpError("/companies/9/profile", 404, "") };
    open("/marketing-ops/isac/companies/9");
    expect(screen.getByText("This company doesn't exist in ISAC.")).toBeInTheDocument();

    m.profile = { data: undefined, isPending: true, isError: false };
    open("/marketing-ops/isac/companies/abc");
    expect(screen.getAllByText("This company doesn't exist in ISAC.")).toHaveLength(2);
  });

  it("notes when ISAC capped a source's rows", () => {
    open("/marketing-ops/isac/companies/7/sources", "sources");
    const leads = screen.getByRole("table", { name: "Pardot leads" });
    expect(within(leads).getByText("y@acme.com")).toBeInTheDocument();
    expect(screen.queryByText(/Showing the newest/)).not.toBeInTheDocument();
  });

  it("lists LinkedIn campaigns, opens one that matches an ad, and links only https", async () => {
    open("/marketing-ops/isac/companies/7/engagement", "engagement");
    expect(screen.getByText("Sponsored Update")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Spring push" })).not.toBeInTheDocument();
    expect(screen.queryByText("Hero video")).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Filter campaigns or ads"), "hero");
    expect(screen.getByText("Hero video")).toBeInTheDocument();
    expect(screen.queryByText("Retarget")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View ad on LinkedIn" })).toHaveAttribute("href", "https://www.linkedin.com/feed/update/1");
  });

  it("never sends a reversed LinkedIn period", async () => {
    open("/marketing-ops/isac/companies/7/engagement", "engagement");
    await userEvent.type(screen.getByLabelText("To"), "2026-11-10");
    await userEvent.type(screen.getByLabelText("From"), "2026-11-20");
    expect(screen.getAllByText(/From must be on or before To/).length).toBeGreaterThan(0);
    expect(m.engagementArgs.some(([, from]) => from === "2026-11-20")).toBe(false);
  });

  it("shows the company's history", () => {
    open("/marketing-ops/isac/companies/7/history", "history");
    expect(screen.getByText("company history 7")).toBeInTheDocument();
  });

  it("enriches the company: looks it up, then applies only the ticked fields", async () => {
    m.lookup = {
      ...mutation(),
      mutate: vi.fn(),
      data: {
        discovery: "saved",
        savedContacts: 3,
        preview: {
          source_errors: [],
          fields: [
            { field: "industry", label: "Industry", current_value: "Software", new_value: "SaaS", new_display: "SaaS", source: "apollo", confidence: "high", has_current: true, has_new: true, is_conflict: true, is_new_only: false, all_proposals: [{ source: "apollo", value: "SaaS" }] },
            { field: "founded_year", label: "Founded", current_value: null, new_value: 1999, new_display: 1999, source: "ai", confidence: "medium", has_current: false, has_new: true, is_conflict: false, is_new_only: true, all_proposals: [{ source: "ai", value: 1999 }] },
          ],
        },
      },
    };
    (m.lookup.mutate as ReturnType<typeof vi.fn>).mockImplementation((_v, opts) => opts?.onSuccess?.(m.lookup.data));
    open("/marketing-ops/isac/companies/7");
    await userEvent.click(screen.getByRole("button", { name: "Enrich company" }));
    expect(m.lookup.mutate).toHaveBeenCalledWith({ hasDomain: true }, expect.anything());
    expect(screen.getByText("Found and saved 3 contacts. Reveal them on the Contacts tab.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Apply 1 field" }));
    expect(m.apply.mutate).toHaveBeenCalledWith([{ field: "founded_year", value: 1999, source: "ai" }], expect.anything());
  });

  it("excludes the company from ads", async () => {
    open("/marketing-ops/isac/companies/7");
    await userEvent.click(screen.getByRole("button", { name: "Exclude from ads" }));
    expect(m.exclusion.mutate).toHaveBeenCalledWith(true);
  });

  it("syncs an enriched company to Salesforce only after a confirmation", async () => {
    (m.sync.mutate as ReturnType<typeof vi.fn>).mockImplementation((_v, opts) => opts?.onSuccess?.("run-1"));
    m.profile = { data: { ...PROFILE, enrichment_status: "enriched" }, isPending: false, isError: false, isFetching: false };
    open("/marketing-ops/isac/companies/7");
    await userEvent.click(screen.getByRole("button", { name: "Sync to Salesforce" }));
    expect(m.sync.mutate).not.toHaveBeenCalled();
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sync to Salesforce" }));
    expect(m.sync.mutate).toHaveBeenCalled();
    expect(screen.getByText("Queued to Salesforce: 1 record.")).toBeInTheDocument();
  });

  it("keeps Sync to Salesforce disabled, without the denial, until access is known", async () => {
    m.canSync = undefined;
    m.profile = { data: { ...PROFILE, enrichment_status: "enriched" }, isPending: false, isError: false, isFetching: false };
    open("/marketing-ops/isac/companies/7");
    const button = screen.getByRole("button", { name: "Sync to Salesforce" });
    expect(button).toBeDisabled();
    await userEvent.hover(button.parentElement!);
    expect(screen.queryByText(/limited to the marketing team/)).not.toBeInTheDocument();
  });

  it("keeps Sync to Salesforce disabled for someone outside the marketing team", () => {
    m.canSync = false;
    m.profile = { data: { ...PROFILE, enrichment_status: "enriched" }, isPending: false, isError: false, isFetching: false };
    open("/marketing-ops/isac/companies/7");
    expect(screen.getByRole("button", { name: "Sync to Salesforce" })).toBeDisabled();
  });

  it("reveals only the contacts the estimate marks ready, for the credits it shows", async () => {
    const estimate = {
      items: [{ contact_id: 11, name: "Kim Park", provider: "apollo", credits: 2, status: "ready", expect: { email: true, direct_phone: false, mobile_phone: true }, do_not_call: true }],
      total_credits: 2,
      by_provider: { apollo: 2 },
      max_per_run: 10,
      credits: { zoominfo_remaining: 120, as_of: null },
      warnings: [],
    };
    m.estimate = { ...mutation(), data: estimate, mutate: vi.fn((_ids, opts) => opts?.onSuccess?.(estimate)) };
    open("/marketing-ops/isac/companies/7/contacts", "contacts");
    expect(screen.getByText("Discovered 3 days ago")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Select Kim Park" })).toBeEnabled();
    expect(screen.queryByRole("checkbox", { name: "Select Lee Ray" })).not.toBeInTheDocument();
    expect(screen.getByText("lee@acme.com")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("checkbox", { name: "Select Kim Park" }));
    await userEvent.click(screen.getByRole("button", { name: "Reveal selected (1)" }));
    expect(m.estimate.mutate).toHaveBeenCalledWith([11], expect.anything());
    expect(m.reveal.mutate).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Reveal 1 contact (2 credits)" }));
    expect(m.reveal.mutate).toHaveBeenCalledWith([11]);
  });

  it("shows Reo.dev intent when there is some, and promotes a developer", async () => {
    m.reo = {
      data: {
        company_id: 7,
        accounts: [{ id: 1, reo_account_id: "r1", raw_company_name: "Acme", account_domain: "acme.com", active_developers_count: 4, developer_activity: "High", customer_fit: "Good", reo_score: 80, segment_name: "APIs", developer_funnel: "Building", preferred_technology: "WSO2 APIM, Kafka", reo_account_link: "https://reo.dev/a/1" }],
        leads: [{ id: 5, first_name: "Dev", last_name: "One", email: "d@acme.com", job_title: "Engineer", linkedin_url: null, github_url: "javascript:alert(1)", activity_score: "9", reo_score: 64, reo_developer_link: null, status: "new", promoted_lead_id: null }],
      },
      isSuccess: true,
      isError: false,
    };
    open("/marketing-ops/isac/companies/7/reo", "reo");
    expect(screen.getByRole("tab", { name: "Developer intent (1)" })).toBeInTheDocument();
    expect(screen.getByText("Funnel: Building")).toBeInTheDocument();
    expect(screen.getByText("64").closest(".MuiChip-root")).toHaveAccessibleDescription("Reo score");
    expect(screen.queryByRole("link", { name: "GitHub" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Promote to lead" }));
    expect(m.promote.mutate).toHaveBeenCalledWith(5, expect.anything());
  });

  it("sends a Reo link for a company without Reo data to Overview", () => {
    open("/marketing-ops/isac/companies/7/reo", "reo");
    expect(screen.getByText("High")).toBeInTheDocument();
  });

  it("treats an id too big to be a number as missing, not loading", () => {
    m.profile = { data: undefined, isPending: true, isError: false };
    open(`/marketing-ops/isac/companies/${"9".repeat(400)}`);
    expect(screen.getByText("This company doesn't exist in ISAC.")).toBeInTheDocument();
  });

  it("counts snapshots in the source total, and notes a capped section without section_limit", () => {
    m.profile = {
      data: { ...PROFILE, section_limit: undefined, source_counts: { ...PROFILE.source_counts, pardot_leads: 5, pardot_snapshots: 1 }, pardot_snapshots: [{ id: 9, snapshot_date: "2026-11-01" }] },
      isPending: false,
      isError: false,
      isFetching: false,
    };
    open("/marketing-ops/isac/companies/7/sources", "sources");
    expect(screen.getByRole("tab", { name: "Source data (8)" })).toBeInTheDocument();
    expect(screen.getByText("Showing the newest 2 of 5.")).toBeInTheDocument();
  });

  it("keeps a sync unresolved, and the button locked, when a poll fails", async () => {
    (m.sync.mutate as ReturnType<typeof vi.fn>).mockImplementation((_v, opts) => opts?.onSuccess?.("run-1"));
    const refetch = vi.fn();
    m.syncRun = { data: { status: "running" }, isError: true, isFetching: false, error: new HttpError("/crm-sync/run-1", 503, ""), refetch };
    m.profile = { data: { ...PROFILE, enrichment_status: "enriched" }, isPending: false, isError: false, isFetching: false };
    open("/marketing-ops/isac/companies/7");
    await userEvent.click(screen.getByRole("button", { name: "Sync to Salesforce" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sync to Salesforce" }));
    expect(screen.queryByText(/Queued to Salesforce/)).not.toBeInTheDocument();
    expect(screen.getByText(/its progress couldn't be read/)).toBeInTheDocument();
    // Waits for the confirmation to finish closing.
    expect(await screen.findByRole("button", { name: "Syncing…" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("keeps the last valid LinkedIn period while the range is reversed", async () => {
    open("/marketing-ops/isac/companies/7/engagement", "engagement");
    await userEvent.type(screen.getByLabelText("From"), "2026-01-01");
    await userEvent.type(screen.getByLabelText("To"), "2026-01-31");
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-02-15" } });
    expect(screen.getAllByText(/From must be on or before To/).length).toBeGreaterThan(0);
    expect(m.engagementArgs[m.engagementArgs.length - 1]).toEqual([7, "2026-01-01", "2026-01-31"]);
  });

  it("doesn't claim a failed reveal changed nothing", async () => {
    const estimate = {
      items: [{ contact_id: 11, name: "Kim Park", provider: "apollo", credits: 2, status: "ready", expect: { email: true, direct_phone: false, mobile_phone: false }, do_not_call: false }],
      total_credits: 2,
      by_provider: { apollo: 2 },
      max_per_run: 10,
      credits: { zoominfo_remaining: null, as_of: null },
      warnings: [],
    };
    m.estimate = { ...mutation(), data: estimate, mutate: vi.fn((_ids, opts) => opts?.onSuccess?.(estimate)) };
    m.reveal = { ...mutation(), isError: true, error: new HttpError("/reveal/bulk", 504, "") };
    open("/marketing-ops/isac/companies/7/contacts", "contacts");
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Kim Park" }));
    await userEvent.click(screen.getByRole("button", { name: "Reveal selected (1)" }));
    expect(screen.getByText(/Couldn't confirm the reveal result. Check the refreshed contacts before retrying./)).toBeInTheDocument();
    expect(screen.queryByText(/no contacts were updated/)).not.toBeInTheDocument();
  });
});
