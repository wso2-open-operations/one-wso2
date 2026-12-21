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

import { useSyncExternalStore } from "react";
import { isPreviewEnabled, isShownAsPreview, type PreviewFeature } from "@config/previewFeatures";
import {
  getSalesPreviewMembership,
  subscribeSalesPreviewMembership,
  type SalesPreviewMembership,
} from "@config/salesPreview";

/**
 * The signed-in person's Sales preview membership, or null until it is known. Re-renders the
 * caller when it changes.
 */
export function useSalesPreviewMembership(): SalesPreviewMembership | null {
  return useSyncExternalStore(subscribeSalesPreviewMembership, getSalesPreviewMembership);
}

/**
 * Whether a preview feature is shown to the signed-in person, as `isPreviewEnabled` answers it,
 * re-rendering the caller when the person's Sales preview membership becomes known or changes.
 *
 * @param feature - The preview feature.
 */
export function usePreviewEnabled(feature: PreviewFeature): boolean {
  // Passed in rather than read inside, so a compiled caller recomputes when it changes.
  return isPreviewEnabled(feature, useSalesPreviewMembership());
}

/**
 * Whether the signed-in person sees a feature only as a member of the Sales preview group, as
 * `isShownAsPreview` answers it, re-rendering the caller when that changes.
 *
 * @param feature - The preview feature.
 */
export function useShownAsPreview(feature: PreviewFeature): boolean {
  return isShownAsPreview(feature, useSalesPreviewMembership());
}
