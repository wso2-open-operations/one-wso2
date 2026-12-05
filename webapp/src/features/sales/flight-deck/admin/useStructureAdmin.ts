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

import { authedDelete, authedPatch, authedPost } from "@api/http";
import { flightDeckServiceUrls } from "@config/apiConfig";
import type { ButtonChanges } from "./buttonAdmin";
import { useChange } from "./useAdminContent";

/**
 * Adds, then changes, then deletes, one after another; stops at the first failure (what came before stays saved).
 * Deletes go last because they can't be undone and adds and changes are the ones the backend may refuse: a failure then
 * costs at most a button that is still there, never one that was lost. The backend has no limit or unique order to trip over.
 */
export function useSaveButtons() {
  return useChange<ButtonChanges>(async (changes, token) => {
    for (const payload of changes.create) await authedPost(flightDeckServiceUrls.customButtons(), token, payload);
    for (const { id, payload } of changes.update) await authedPatch(flightDeckServiceUrls.updateCustomButton(id), token, payload);
    for (const id of changes.remove) await authedDelete(flightDeckServiceUrls.customButton(id), token);
  });
}

export function useCreatePage() {
  return useChange<Record<string, unknown>>((payload, token) => authedPost(flightDeckServiceUrls.routes(), token, payload));
}

export function useUpdatePage() {
  return useChange<{ routeId: number; payload: Record<string, unknown> }>(({ routeId, payload }, token) => authedPatch(flightDeckServiceUrls.route(routeId), token, payload));
}

export function useMovePages() {
  return useChange<{ newParentId: number; routeIds: number[] }>((payload, token) => authedPatch(flightDeckServiceUrls.reparentRoutes(), token, payload));
}

export function useDeletePage() {
  return useChange<{ routeId: number }>(({ routeId }, token) => authedDelete(flightDeckServiceUrls.route(routeId), token));
}

export function useCreateSection() {
  return useChange<Record<string, unknown>>((payload, token) => authedPost(flightDeckServiceUrls.sections(), token, payload));
}

export function useUpdateSection() {
  return useChange<{ sectionId: number; payload: Record<string, unknown> }>(({ sectionId, payload }, token) => authedPatch(flightDeckServiceUrls.section(sectionId), token, payload));
}

export function useDeleteSection() {
  return useChange<{ sectionId: number }>(({ sectionId }, token) => authedDelete(flightDeckServiceUrls.section(sectionId), token));
}

const TAG_LISTS = ["tags"] as const;

export function useCreateTag() {
  // Only the tag list changes: no content has the new tag yet.
  return useChange<{ tagName: string }>(({ tagName }, token) => authedPost(flightDeckServiceUrls.tags(), token, { tagName }), TAG_LISTS);
}

export function useDeleteTag() {
  // Only the tag list changes: contents that already have the tag keep it.
  return useChange<{ tagName: string }>(({ tagName }, token) => authedDelete(flightDeckServiceUrls.tag(tagName), token), TAG_LISTS);
}

export function useCreateTestimonial() {
  return useChange<Record<string, unknown>>((payload, token) => authedPost(flightDeckServiceUrls.testimonials(), token, payload));
}

export function useUpdateTestimonial() {
  return useChange<{ id: number; payload: Record<string, unknown> }>(({ id, payload }, token) => authedPatch(flightDeckServiceUrls.testimonial(id), token, payload));
}

export function useDeleteTestimonial() {
  return useChange<{ id: number }>(({ id }, token) => authedDelete(flightDeckServiceUrls.testimonial(id), token));
}
