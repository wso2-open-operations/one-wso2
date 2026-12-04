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

import { companyPath } from "../companies/companyFilters";
import { leadPath } from "../leads/leadFilters";
import type { RowsBlock } from "./askTypes";

export type CellType =
  | "text" | "number" | "money" | "score" | "tier" | "stage" | "url" | "tags" | "boolean" | "date" | "link" | "status";

type Item = Record<string, unknown>;

export interface Column {
  label: string;
  type: CellType;
  get: (it: Item) => unknown;
  /** The field behind the column, when there is one: lets an enriched table mark what enrichment filled. */
  key?: string;
}

export interface LinkValue {
  text: unknown;
  href?: string | null;
}

const isIsacRow = (it: Item) => typeof it.source === "string" && it.source.toLowerCase().startsWith("isac");

// Kinds whose rows are companies: their `id` is a company id, never a lead id.
const COMPANY_KINDS = new Set(["accounts", "movers"]);

/** The company's page in One. Only for ISAC rows: an Apollo row's id is Apollo's. */
export function companyUrl(it: Item, rowIsCompany = false): string | null {
  const id = it.isac_company_id ?? (isIsacRow(it) ? (rowIsCompany ? it.id : it.company_id) : undefined);
  return typeof id === "number" ? companyPath(id) : null;
}

/** The lead's page in One. A contact that was never a lead has none. */
export function leadUrl(it: Item): string | null {
  const id = it.isac_lead_id !== undefined ? it.isac_lead_id : it.source === "isac" ? it.id : undefined;
  return typeof id === "number" ? leadPath(id) : null;
}

const location = (it: Item) => [it.city, it.state, it.country].filter(Boolean).join(", ");
const fullName = (it: Item) => [it.first_name, it.last_name].filter(Boolean).join(" ") || it.name;
const signed = (n: unknown) => (typeof n === "number" && n > 0 ? `+${n}` : n);

const KIND_COLUMNS: Record<string, Column[]> = {
  accounts: [
    { label: "Company", type: "link", get: (it) => ({ text: it.name, href: companyUrl(it, true) }) },
    { label: "Intent", type: "score", get: (it) => it.intent_score },
    { label: "Stage", type: "stage", get: (it) => it.funnel_stage },
    { label: "Heat", type: "tier", get: (it) => it.heat_tier },
    { label: "Buying stage", type: "stage", get: (it) => it.buying_stage },
    { label: "Industry", type: "text", get: (it) => it.industry },
    { label: "Location", type: "text", get: location },
  ],
  people: [
    { label: "Name", type: "link", get: (it) => ({ text: fullName(it), href: leadUrl(it) }) },
    { label: "Title", type: "text", get: (it) => it.job_title || it.title },
    { label: "Seniority", type: "text", get: (it) => it.seniority },
    { label: "Company", type: "link", get: (it) => ({ text: it.company_name || it.company, href: companyUrl(it) }) },
    { label: "Source", type: "text", get: (it) => it.source },
    { label: "Location", type: "text", get: location },
  ],
  contacts: [
    { label: "Account", type: "link", get: (it) => ({ text: it.account_name, href: companyUrl(it) }) },
    { label: "Name", type: "link", get: (it) => ({ text: fullName(it), href: leadUrl(it) }) },
    { label: "Title", type: "text", get: (it) => it.job_title },
    { label: "Email", type: "text", get: (it) => it.email },
    { label: "Source", type: "text", get: (it) => it.source },
    { label: "Stage", type: "stage", get: (it) => it.lead_stage },
    { label: "Matched on", type: "text", get: (it) => it.matched_on },
  ],
  movers: [
    { label: "Company", type: "link", get: (it) => ({ text: it.name, href: companyUrl(it, true) }) },
    { label: "Change", type: "text", get: (it) => signed(it.change) },
    { label: "Intent now", type: "score", get: (it) => it.intent_now },
    { label: "Stage", type: "stage", get: (it) => it.stage_now },
    { label: "Heat", type: "tier", get: (it) => it.heat_now },
    {
      label: "Driven by",
      type: "text",
      get: (it) => {
        if (it.drivers_basis === "not_recorded") return "not recorded";
        const ds = (it.drivers as { source: string; change?: number; now?: number }[] | undefined) ?? [];
        return ds.map((d) => `${d.source} ${d.change !== undefined ? signed(d.change) : `(${d.now} now)`}`).join(", ") || "—";
      },
    },
    {
      label: "Caveat",
      type: "text",
      get: (it) => {
        const stale = (it.stale_sources_involved as string[] | undefined) ?? [];
        return stale.length ? `stale feed: ${stale.join(", ")}` : "";
      },
    },
    { label: "Location", type: "text", get: location },
  ],
};

export const KIND_LABELS: Record<string, string> = {
  enriched_people: "enriched people",
  enriched_companies: "enriched companies",
  contacts: "people",
  discovered_contacts: "new people",
  movers: "accounts that changed",
};

export function blockKind(block: RowsBlock): string {
  return block.kind || (block.tool === "search_people" ? "people" : "accounts");
}

export function kindLabel(block: RowsBlock): string {
  const kind = blockKind(block);
  return KIND_LABELS[kind] ?? kind;
}

function humanize(key: string): string {
  return key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

function guessType(key: string, values: unknown[]): CellType {
  const k = key.toLowerCase();
  if (k === "url" || k === "domain" || k.endsWith("_url")) return "url";
  if (k.includes("score")) return "score";
  if (k === "heat_tier" || k === "heat") return "tier";
  if (k.includes("stage")) return "stage";
  const sample = values.find((v) => v !== null && v !== undefined);
  if (typeof sample === "number") return "number";
  if (typeof sample === "boolean") return "boolean";
  if (Array.isArray(sample)) return "tags";
  if (typeof sample === "string" && /^\d{4}-\d{2}-\d{2}/.test(sample)) return "date";
  return "text";
}

function inferColumns(items: Item[]): Column[] {
  const keys = [...new Set(items.flatMap((it) => Object.keys(it)))];
  return keys
    .filter((k) => k !== "id" && !k.endsWith("_id") && !k.startsWith("_"))
    .filter((k) => !items.some((it) => it[k] !== null && typeof it[k] === "object" && !Array.isArray(it[k])))
    .map((k) => ({ label: humanize(k), type: guessType(k, items.map((it) => it[k])), get: (it: Item) => it[k] }));
}

/** Columns to show: the backend's hint, else the kind's defaults, else inferred from the rows. */
export function columnsFor(block: RowsBlock): Column[] {
  if (block.columns?.length) {
    return block.columns.map((c) => ({ label: c.label, type: (c.type as CellType) || "text", get: (it: Item) => it[c.key], key: c.key }));
  }
  return KIND_COLUMNS[blockKind(block)] ?? inferColumns(block.items);
}

const PROVIDER_NAMES: Record<string, string> = { apollo: "Apollo", zoominfo: "ZoomInfo" };

/** Which provider filled this cell of an enriched upload, if one did. */
export function filledBy(it: Item, key?: string): string | null {
  const filled = it._filled as Record<string, string> | undefined;
  const p = key && filled ? filled[key] : undefined;
  return p ? (PROVIDER_NAMES[p] ?? p) : null;
}

export const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });

function detailValue(key: string, v: unknown): string {
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "number") return /revenue|funding/i.test(key) ? money.format(v) : /year/i.test(key) ? String(v) : v.toLocaleString();
  if (typeof v === "object") return "—";
  return String(v);
}

/** Every field of an enriched row with a value, and who filled it. The table shows a few; this shows them all. */
export function rowDetails(it: Item): { title: string; fields: { key: string; label: string; value: string; by: string | null }[] } {
  const name = [it.first_name, it.last_name].filter(Boolean).join(" ");
  const title =
    [it.Company, it.company, it.canonical_name, name, it.email].map((v) => (typeof v === "string" ? v.trim() : "")).find(Boolean) ?? "Row details";
  const fields = Object.entries(it)
    .filter(([k, v]) => !k.startsWith("_") && v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => ({ key: k, label: humanize(k), value: detailValue(k, v), by: filledBy(it, k) }));
  return { title, fields };
}

/** Adds the ISAC page addresses to each row, for the CSV. */
export function withPageLinks(items: Item[], kind?: string): Item[] {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const rows = items.map((it) => {
    const lead = COMPANY_KINDS.has(kind ?? "") ? null : leadUrl(it);
    const company = companyUrl(it, COMPANY_KINDS.has(kind ?? ""));
    return { it, lead: lead ? `${origin}${lead}` : null, company: company ? `${origin}${company}` : null };
  });
  const anyLead = rows.some((r) => r.lead);
  const anyCompany = rows.some((r) => r.company);
  if (!anyLead && !anyCompany) return items;
  return rows.map(({ it, lead, company }) => ({
    ...it,
    ...(anyLead && { lead_url: lead ?? "" }),
    ...(anyCompany && { company_url: company ?? "" }),
  }));
}

/** CSV of the rows. A cell starting with = + - @ is prefixed with ' so a spreadsheet won't run it. */
export function toCsv(items: Item[]): string {
  if (!items.length) return "";
  const keys = [...new Set(items.flatMap((it) => Object.keys(it)))].filter((k) => !k.startsWith("_"));
  const cell = (v: unknown): string => {
    if (v === null || v === undefined) return "";
    let s = Array.isArray(v) ? v.map(String).join("; ") : typeof v === "object" ? JSON.stringify(v) : String(v);
    if (/^[=+\-@\t\r\n]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.map(cell).join(","), ...items.map((it) => keys.map((k) => cell(it[k])).join(","))].join("\n");
}
