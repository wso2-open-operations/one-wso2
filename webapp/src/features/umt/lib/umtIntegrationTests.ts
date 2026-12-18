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
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.

import { UMT_PRODUCT_TYPE } from "../api/umtTypes";
import type { UmtUpdateProduct } from "../api/umtUpdates";

// The products in the order the Integration Tests step lists them: the
// Compatible Initial product first, then the others in the order given.
export function umtCompatibleInitialFirst<T extends { type?: string | null }>(products: T[]): T[] {
  const isCompatibleInitial = (product: T) => product.type === UMT_PRODUCT_TYPE.compatibleInitial;
  return [...products.filter(isCompatibleInitial), ...products.filter((product) => !isCompatibleInitial(product))];
}

// The Compatible Initial product is the update's major product.
export function umtIsMajorProduct(product: { type?: string | null }): boolean {
  return product.type === UMT_PRODUCT_TYPE.compatibleInitial;
}

const PRODUCT_TYPE_LABELS = new Map<string, string>([
  ["CompatibleInitial", "Major product"],
  ["Compatible", "Compatible"],
  ["CompatibleUserAdded", "User Added"],
  ["Applicable", "Applicable"],
]);

// The type label a product card shows; null for a missing or unknown type.
export function umtProductTypeLabel(type: string | null | undefined): string | null {
  return PRODUCT_TYPE_LABELS.get(type ?? "") ?? null;
}

// The border that sets the major product's card apart from the others.
export const UMT_MAJOR_PRODUCT_CARD_SX = { borderColor: "warning.main", borderWidth: 2 } as const;

// A single product's persisted Test PR / Ignore Test Reason already
// satisfies Integration Tests' own completeness rule: a non-blank Test PR,
// OR a non-blank Ignore Test Reason.
export function umtProductHasIntegrationTestInfo(product: UmtUpdateProduct): boolean {
  return Boolean(product.testPr?.trim()) || Boolean(product.ignoreTestReason?.trim());
}

export function umtProductHasHelmChartTag(product: UmtUpdateProduct): boolean {
  return Boolean(product.helmChartTag?.trim());
}

// True when Integration Tests is complete enough to proceed: for a
// containerized update, every product has a non-blank Helm Chart Tag, as the
// backend checks on Staging → UATStaging (a product added on the way into
// Staging has none); otherwise every product must satisfy
// umtProductHasIntegrationTestInfo. Vacuously true for an empty/absent
// product list.
export function isIntegrationTestsComplete(
  products: UmtUpdateProduct[] | null | undefined,
  isContainerizedUpdate: boolean,
): boolean {
  if (!products || products.length === 0) return true;
  if (isContainerizedUpdate) return products.every(umtProductHasHelmChartTag);
  return products.every(umtProductHasIntegrationTestInfo);
}

// Test PRs — the ones a product needs before StagingRequested — live in the
// wso2-support organisation. A format check only: it doesn't check that the PR
// belongs to the product's own repo, or that it is merged.
const TEST_PR_REGEX = /^https:\/\/github\.com\/wso2-support\/[A-Za-z0-9._-]+\/pull\/[0-9]+$/;

export function umtTestPrError(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed || TEST_PR_REGEX.test(trimmed)) return undefined;
  return "The Test PR must be a pull request under https://github.com/wso2-support/.";
}

export interface UmtIntegrationTestDraftRow {
  testPr: string;
  isIgnored: boolean;
  ignoreReason: string;
  helmChartTag: string;
}

// Submit is blocked while there are no unsaved edits, or (containerized) any
// row's Helm Chart Tag is blank, or (non-containerized) any row is neither a
// valid Test PR nor an ignored row with a non-blank reason.
export function isIntegrationTestsSaveDisabled(params: {
  isDirty: boolean;
  isContainerizedUpdate: boolean;
  rows: UmtIntegrationTestDraftRow[];
}): boolean {
  const { isDirty, isContainerizedUpdate, rows } = params;
  if (!isDirty) return true;
  if (isContainerizedUpdate) return rows.some((row) => !row.helmChartTag.trim());
  return rows.some((row) =>
    row.isIgnored ? !row.ignoreReason.trim() : !row.testPr.trim() || Boolean(umtTestPrError(row.testPr)),
  );
}
