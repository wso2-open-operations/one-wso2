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

/** A lead backfill run. ISAC spreads the result into the status, so counts sit beside it. */
export interface LeadBackfillRun {
  status: string;
  error?: string | null;
  sf_leads?: number;
  contacts?: number;
  skipped_no_email?: number;
  attach_linked?: Record<string, number>;
}

export type EnrichEntity = "leads" | "accounts";

export interface EnrichBackfillRun {
  status: string;
  error?: string | null;
  done?: number;
  total?: number;
  ok?: number;
  failed?: number;
  ineligible?: number;
  entity?: string;
}

export interface EnrichBackfillStart {
  status: string;
  run_id?: string;
  selected: number;
  message?: string;
}

export interface LeadSyncCounts {
  scanned?: number;
  queued?: number;
  skipped?: number;
  failed?: number;
  would_send?: number;
}

export interface LeadSyncRun {
  run_id: string;
  status: string;
  dry_run?: boolean;
  cursor?: number;
  counts?: LeadSyncCounts;
  skipped_reasons?: Record<string, number>;
  error?: string | null;
}

export interface LeadSyncRunRow {
  run_id: string;
  status: string;
  started_by: string | null;
  started_at: string | null;
  dry_run: boolean | null;
  limit: number | null;
  cursor: number | null;
  counts: LeadSyncCounts;
}

export interface LeadSyncReport {
  run: {
    run_id: string;
    status: string;
    started_at: string | null;
    cursor: number | null;
    dry_run: boolean | null;
    counts: LeadSyncCounts;
    skipped_reasons: Record<string, number>;
  };
  sent: number;
  submit_failed: number;
  salesforce: { synced: number; failed: number; pending: number };
  top_errors: { error: string; count: number }[];
  failed_total: number;
}

export interface StageAlertsStatus {
  enabled: boolean;
  dry_run: boolean;
  email_configured: boolean;
  sender: string | null;
  allowlist: string[];
  counts: Record<string, number>;
}

export interface StageAlertsRun {
  pairs: number;
  sent: number;
  failed: number;
  skipped: number;
  dry_run: number;
  dry_run_mode: boolean;
}

export interface ActivityUser {
  user_sub: string;
  user_email: string | null;
  user_name: string | null;
  request_count: number;
  last_active: string | null;
  active_seconds: number;
  top_feature: string | null;
  first_seen: string | null;
}

export interface ActivitySummary {
  period_days: number;
  total_requests: number;
  unique_users: number;
  registered_users: number;
  total_active_seconds: number;
  previous: { total_requests: number; unique_users: number; total_active_seconds: number };
  retention: { new: number; returning: number; churned: number };
  weekly: { week_start: string; requests: number; active_users: number; new_users: number }[];
  daily_usage: { date: string; count: number; users: number }[];
  use_cases: { key: string; label: string; requests: number; users: number; share: number }[];
  users: ActivityUser[];
}

export interface ActivityLogPage {
  items: {
    id: number;
    route_tag: string | null;
    action: string | null;
    created_at: string | null;
  }[];
  total: number;
  page: number;
  pages: number;
}

export interface IndustryPrefix {
  prefix: string;
  title: string | null;
  industry: string;
  updated_by: string | null;
  updated_at: string | null;
}

/** `active` is null when Salesforce's values couldn't be read. */
export interface IndustryRow {
  name: string;
  active: boolean | null;
  prefixes: IndustryPrefix[];
}

export interface IndustryMapping {
  picklist_available: boolean;
  restricted: boolean | null;
  industries: IndustryRow[];
}

export interface NaicsCode {
  code: string;
  title: string;
  mapped_industry: string | null;
  effective_industry: string | null;
  via_prefix: string | null;
}
