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

import type { PreviewFeature } from "./previewFeatures";

/** Every feature a deployment may open to the Sales preview group alone with `"preview"`. */
const SALES_PREVIEW_FEATURE_NAMES = [
  "quickquote",
  "flightDeck",
  "salesDashboard",
  "salesJourney",
  "aiSalesJourney",
  "echoNextSteps",
  "smartTrackers",
] as const satisfies readonly PreviewFeature[];

/** The preview features a deployment may open to the Sales preview group alone with `"preview"`. */
export type SalesPreviewFeature = (typeof SALES_PREVIEW_FEATURE_NAMES)[number];

/** Every {@link SalesPreviewFeature}, for checking a feature name at run time. */
export const SALES_PREVIEW_FEATURES: ReadonlySet<SalesPreviewFeature> = new Set(SALES_PREVIEW_FEATURE_NAMES);

/**
 * Whether a preview feature is one the Sales preview group may be shown ahead of everyone.
 *
 * @param feature - The preview feature to check.
 * @returns True for a {@link SalesPreviewFeature}.
 */
export function isSalesPreviewFeature(feature: PreviewFeature): feature is SalesPreviewFeature {
  return SALES_PREVIEW_FEATURES.has(feature as SalesPreviewFeature);
}

/**
 * Whether the deployment opens any Sales feature to the preview group alone. Only then does
 * sign-in wait for the membership answer.
 */
export function usesSalesPreview(): boolean {
  const flags = window.config?.ONE_WSO2_PREVIEW_FEATURES ?? {};
  return [...SALES_PREVIEW_FEATURES].some((feature) => flags[feature] === "preview");
}

/** Whether the signed-in person, named by their `sub`, is in the Sales preview group. */
export interface SalesPreviewMembership {
  sub: string;
  member: boolean;
}

let membership: SalesPreviewMembership | null = null;
const listeners = new Set<() => void>();

/** The signed-in person's Sales preview membership, or null until it is known. */
export function getSalesPreviewMembership(): SalesPreviewMembership | null {
  return membership;
}

/**
 * Records the signed-in person's Sales preview membership, or forgets it with null.
 *
 * @param next - The membership, or null when nobody is signed in or the person changed.
 */
export function setSalesPreviewMembership(next: SalesPreviewMembership | null): void {
  if (next?.sub === membership?.sub && next?.member === membership?.member) return;
  membership = next;
  for (const listener of listeners) listener();
}

/**
 * Calls `listener` whenever the membership changes.
 *
 * @param listener - Called with no arguments after each change.
 * @returns A function that stops the calls.
 */
export function subscribeSalesPreviewMembership(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
