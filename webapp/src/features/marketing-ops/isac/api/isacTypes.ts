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

// Wire shapes of the ISAC backend endpoints the hosted screens call, field for
// field as ISAC's FastAPI routers return them (snake_case kept on purpose, so a
// shape can be checked against the router without translating names).

/** GET /users/me. ISAC registers the caller on first use. */
export interface IsacMe {
  sub: string;
  email?: string | null;
  name?: string | null;
  role: "admin" | "user";
  /** Missing from an ISAC that predates the check; treated as not allowed. */
  can_sync_salesforce?: boolean;
}

/** One row of GET /lead-enrichment/status. */
export interface IsacLeadRow {
  id: number;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  seniority: string | null;
  company_id: number | null;
  raw_company_name: string | null;
  lead_stage: string | null;
  lead_type: string | null;
  enrichment_status: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  region: string | null;
}

export interface IsacLeadPage {
  items: IsacLeadRow[];
  total: number;
}

/** One stage of GET /lead-enrichment/funnel. */
export interface IsacFunnelStage {
  stage: string;
  label: string;
  count: number;
}

export interface IsacFacetOption {
  value: string;
  count: number;
}

/** GET /lead-enrichment/facets. */
export interface IsacLeadFacets {
  regions: string[];
  sources: IsacFacetOption[];
}

/** GET /lead-enrichment/bulk/{run_id}. */
export interface IsacBulkRun {
  status: string;
  done?: number;
  total?: number;
  counts?: {
    applied?: number;
    no_data?: number;
    ineligible?: number;
    skipped_optout?: number;
    failed?: number;
  };
}

/** One proposed value in POST /lead-enrichment/preview. */
export interface IsacPreviewField {
  field: string;
  label: string;
  current_value: unknown;
  new_value: unknown;
  source: string | null;
  has_new: boolean;
  is_conflict: boolean;
  all_proposals?: { source: string; value: unknown }[];
}

export interface IsacPreview {
  fields: IsacPreviewField[];
  source_errors: { source: string; status: string }[];
}

/** POST /lead-enrichment/apply body. */
export interface IsacApplyBody {
  lead_id: number;
  selections: { field: string; value: unknown; source: string | null }[];
}

/** GET /lead-enrichment/lead/{id}. */
export interface IsacLeadDetail extends IsacLeadRow {
  department: string | null;
  phone: string | null;
  mobile_phone: string | null;
  match_confidence: number | null;
  direct_phone_do_not_call: boolean | null;
  mobile_phone_do_not_call: boolean | null;
  crm_lead_fid: string | null;
  crm_contact_fid: string | null;
  linkedin_url: string | null;
  company_name: string | null;
  lead_status: string | null;
  grade: string | null;
  campaign: string | null;
  source: string | null;
  do_not_email: boolean;
  do_not_call: boolean;
  opted_out: boolean;
  last_activity_at: string | null;
  created_date: string | null;
  is_converted: boolean | null;
  rating: string | null;
  website_consent_status: string | null;
  choreo_consent_status: string | null;
  asgardeo_consent_status: string | null;
  industry: string | null;
  employees: number | null;
  website: string | null;
  annual_revenue: number | null;
  enrichments: { source: string; status: string; fields: string[] | null; enriched_at: string | null }[];
}

export interface IsacFieldChange {
  field: string;
  label: string;
  old: unknown;
  new: unknown;
  source: string | null;
}

/** One entry of GET /lead-enrichment/lead/{id}/history. */
export interface IsacHistoryEvent {
  id: number;
  event_type: string;
  actor_type: string;
  actor_email: string | null;
  source: string | null;
  run_id: string | null;
  batch_id: string | null;
  changes: IsacFieldChange[];
  detail: Record<string, unknown>;
  created_at: string | null;
}

export interface IsacHistoryPage {
  items: IsacHistoryEvent[];
  next_before_id: number | null;
}

export type IsacHistoryKind = "all" | "enrichment" | "salesforce";

/** GET /crm-sync/leads/{id}. */
export interface IsacLeadSyncState {
  lead_id: number;
  salesforce_id: string | null;
  status: "queued" | "synced" | "failed" | null;
  queued_at: string | null;
  synced_at: string | null;
  error: string | null;
  syncable: boolean;
  needs_sync: boolean;
  pending_fields: string[];
  skip_reason?: string | null;
  writes_enabled?: boolean;
}

/** GET /crm-sync/{run_id}. */
export interface IsacSyncRun {
  status: string;
  counts?: { queued?: number; skipped?: number; failed?: number; deduplicated?: number };
}

/** GET /dashboard. */
export interface IsacDashboard {
  command_stats: {
    signals_7d: number;
    signals_7d_g2: number;
    signals_7d_linkedin: number;
  };
  top_accounts: IsacTopAccount[];
  heat_tier_counts: { hot: number; warm: number; cold: number };
  source_coverage: {
    g2_companies: number;
    linkedin_companies: number;
    pardot_companies: number;
    cert_companies: number;
  };
  signal_feed: {
    raw_company_name?: string;
    buying_stage?: string;
    last_seen?: string;
    wso2_product?: string;
  }[];
}

export interface IsacTopAccount {
  company_id: number;
  company_name: string;
  intent_score: number;
  awareness_score: number;
  heat_tier: string;
  buying_stage?: string;
  industry?: string;
  has_g2: boolean;
  has_linkedin: boolean;
  has_pardot: boolean;
  has_sf: boolean;
  has_certs: boolean;
}

/** One month of GET /trends/overview. */
export interface IsacTrendMonth {
  month: string;
  aware_companies: number;
  intent_companies: number;
  overlap_companies: number;
}

/** One entry of GET /users/me/follows. */
export interface IsacFollowedCompany {
  company_id: number;
  canonical_name: string;
  industry: string | null;
  funnel_stage: string | null;
  intent_score: number | null;
  heat_tier: string | null;
  previous_stage: string | null;
  stage_changed_on: string | null;
  followed_at: string | null;
}

/** Region → member countries, and country → states (GET /countries/*). */
export type IsacGeoMap = Record<string, string[]>;
