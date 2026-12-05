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

import type { FlightDeckCustomButton } from "../api/flightDeckTypes";
import { BUTTON_ICON_NAMES } from "../util/buttonActions";

export const ICON_LABELS: Record<string, string> = { none: "None", link: "Link", record: "Record", document: "Document", presentation: "Presentation", brochure: "Brochure", article: "Article" };
export const ICON_CHOICES: readonly string[] = BUTTON_ICON_NAMES;
export const ACTION_CHOICES: readonly { value: string; label: string }[] = [
  { value: "link", label: "Open link" },
  { value: "download", label: "Download file" },
];

/** The same rule the backend applies to a button's address (it also takes ftp and smtp; the screens only open web ones). */
export const BUTTON_LINK = /^(https?|ftp|smtp):\/\/(?:www\.)?[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?::\d{1,5})?(?:[/?#]\S*)?$/;

export const BUTTON_LABEL_MAX = 255;
export const BUTTON_LINK_MAX = 255;

/** One button as it is being edited. `id` is null for one that isn't saved yet; `key` tells the rows apart. */
export interface ButtonDraft {
  key: string;
  id: number | null;
  label: string;
  icon: string;
  action: string;
  actionValue: string;
  isVisible: boolean;
}

export const blankDraft = (key: string): ButtonDraft => ({ key, id: null, label: "", icon: "none", action: "link", actionValue: "", isVisible: true });

export const draftFromButton = (b: FlightDeckCustomButton): ButtonDraft => ({ key: `b${b.id}`, id: b.id, label: b.label ?? "", icon: b.icon && BUTTON_ICON_NAMES.includes(b.icon as (typeof BUTTON_ICON_NAMES)[number]) ? b.icon : "none", action: b.action === "download" ? "download" : "link", actionValue: b.actionValue ?? "", isVisible: b.isVisible });

export type ButtonErrors = Record<string, Partial<Record<"label" | "actionValue", string>>>;

/** An address nobody changed is left alone, so an older button can still be saved with something else changed. */
export function validateButtons(drafts: readonly ButtonDraft[], saved: readonly FlightDeckCustomButton[]): ButtonErrors {
  const errors: ButtonErrors = {};
  for (const d of drafts) {
    const e: Partial<Record<"label" | "actionValue", string>> = {};
    const label = d.label.trim();
    const link = d.actionValue.trim();
    if (label === "" && d.icon === "none") e.label = "Give it words or choose an icon.";
    else if (label.length > BUTTON_LABEL_MAX) e.label = `Keep the words under ${BUTTON_LABEL_MAX} characters.`;
    const before = d.id === null ? undefined : saved.find((s) => s.id === d.id)?.actionValue?.trim();
    if (link === "") e.actionValue = "Add the address.";
    else if (link.length > BUTTON_LINK_MAX) e.actionValue = `Keep the address under ${BUTTON_LINK_MAX} characters.`;
    else if (link !== before && !BUTTON_LINK.test(link)) e.actionValue = "Enter a full web address, for example https://example.com";
    if (Object.keys(e).length > 0) errors[d.key] = e;
  }
  return errors;
}

export interface ButtonChanges {
  remove: number[];
  create: Record<string, unknown>[];
  update: { id: number; payload: Record<string, unknown> }[];
}

export function planButtonChanges(saved: readonly FlightDeckCustomButton[], drafts: readonly ButtonDraft[], contentId: number): ButtonChanges {
  const keptIds = new Set(drafts.filter((d) => d.id !== null).map((d) => d.id as number));
  const remove = saved.filter((s) => !keptIds.has(s.id)).map((s) => s.id);
  const create: Record<string, unknown>[] = [];
  const update: { id: number; payload: Record<string, unknown> }[] = [];
  drafts.forEach((d, order) => {
    const label = d.label.trim();
    const actionValue = d.actionValue.trim();
    if (d.id === null) {
      create.push({ contentId: String(contentId), label, description: "", icon: d.icon, color: "orange", action: d.action, actionValue, isVisible: d.isVisible, order });
      return;
    }
    const was = saved.find((s) => s.id === d.id);
    if (!was) return;
    const payload: Record<string, unknown> = {};
    if (label !== (was.label ?? "").trim()) payload.label = label;
    if (d.icon !== (was.icon ?? "none")) payload.icon = d.icon;
    if (d.action !== was.action) payload.action = d.action;
    if (actionValue !== (was.actionValue ?? "").trim()) payload.actionValue = actionValue;
    if (d.isVisible !== was.isVisible) payload.isVisible = d.isVisible;
    if (order !== was.order) payload.order = order;
    if (Object.keys(payload).length > 0) update.push({ id: d.id, payload });
  });
  return { remove, create, update };
}

export const hasChanges = (c: ButtonChanges): boolean => c.remove.length + c.create.length + c.update.length > 0;
