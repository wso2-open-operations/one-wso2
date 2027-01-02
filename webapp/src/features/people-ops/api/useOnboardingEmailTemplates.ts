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

// The onboarding email templates admins manage under Master Data, and their
// files. Every change also marks what depends on a template as stale: the New
// Joiners list (whether a joiner has an email) and each joiner's onboarding
// email (its subject, body and attachments).

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAsgardeo } from "@asgardeo/react";
import { authedDeleteJson, authedDelete, authedGet, authedPatch, authedPost, authedPutWithProgress } from "@api/http";
import { httpRetry } from "@api/errors";
import { useAccessToken } from "@hooks/useAccessToken";
import { foldIdentityError, useAsgardeoSub } from "@hooks/useAsgardeoSub";
import { fileToBase64 } from "@features/leave/util/fileToBase64";
import { peopleBackendUrl, peopleServiceUrls } from "@config/apiConfig";
import type {
  NewOnboardingEmailTemplate,
  OnboardingEmailTemplateChange,
  OnboardingEmailTemplateChoices,
  OnboardingEmailTemplateListItem,
  OnboardingEmailTemplateView,
  TemplateFile,
  TemplatePreview,
  TemplatePreviewRequest,
} from "./peopleOpsTypes";
import { NEW_JOINERS_KEY } from "./useNewJoiners";
import { ONBOARDING_EMAIL_KEY } from "./useOnboardingEmail";

export const ONBOARDING_EMAIL_TEMPLATES_KEY = ["people-ops", "onboarding-email-templates"] as const;

function useTemplateQuery<T>(suffix: "list" | "choices" | number | null, url: string | null, staleTime?: number) {
  const { isSignedIn } = useAsgardeo();
  const getAccessToken = useAccessToken();
  const { state: subState, retry: retryIdentity } = useAsgardeoSub();
  const userSub = subState.status === "ready" ? subState.sub : undefined;

  const query = useQuery<T>({
    queryKey: [...ONBOARDING_EMAIL_TEMPLATES_KEY, userSub, suffix],
    enabled: isSignedIn && Boolean(peopleBackendUrl) && Boolean(userSub) && url !== null,
    queryFn: async () => {
      // refetch() runs even while disabled.
      if (url === null) throw new Error("No template picked.");
      const data = await authedGet<T>(url, await getAccessToken());
      if (!data) throw new Error("The People App sent back nothing.");
      return data;
    },
    ...(staleTime === undefined ? {} : { staleTime }),
    retry: httpRetry,
  });
  return foldIdentityError(query, subState, retryIdentity);
}

export function useOnboardingEmailTemplates() {
  return useTemplateQuery<OnboardingEmailTemplateListItem[]>("list", peopleServiceUrls.onboardingEmailTemplates);
}

export function useOnboardingEmailTemplateChoices() {
  return useTemplateQuery<OnboardingEmailTemplateChoices>("choices", peopleServiceUrls.onboardingEmailTemplateChoices);
}

// One template, asked for only once it is picked. Always read fresh: its
// version must be the latest, or the next save is refused.
export function useOnboardingEmailTemplate(id: number | null) {
  return useTemplateQuery<OnboardingEmailTemplateView>(
    id,
    id === null ? null : peopleServiceUrls.onboardingEmailTemplate(id),
    0,
  );
}

// A change to a template reaches the New Joiners list and every joiner's email.
function readDependentsAgain(qc: QueryClient): void {
  void qc.invalidateQueries({ queryKey: ONBOARDING_EMAIL_TEMPLATES_KEY });
  void qc.invalidateQueries({ queryKey: NEW_JOINERS_KEY });
  void qc.invalidateQueries({ queryKey: ONBOARDING_EMAIL_KEY });
}

function requireBody<T>(value: T | null): T {
  if (value === null || value === undefined) throw new Error("The People App sent back nothing.");
  return value;
}

export function useCreateOnboardingEmailTemplate() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<OnboardingEmailTemplateView, Error, NewOnboardingEmailTemplate>({
    mutationFn: async (template) =>
      requireBody(
        await authedPost<OnboardingEmailTemplateView>(
          peopleServiceUrls.onboardingEmailTemplates,
          await getAccessToken(),
          template,
        ),
      ),
    onSuccess: () => readDependentsAgain(qc),
  });
}

export function useSaveOnboardingEmailTemplate(id: number) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<OnboardingEmailTemplateView, Error, OnboardingEmailTemplateChange>({
    mutationFn: async (change) =>
      requireBody(
        await authedPatch<OnboardingEmailTemplateView>(
          peopleServiceUrls.onboardingEmailTemplate(id),
          await getAccessToken(),
          change,
        ),
      ),
    onSuccess: () => readDependentsAgain(qc),
  });
}

export function useDeleteOnboardingEmailTemplate() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<void, Error, { id: number; version: string }>({
    mutationFn: async ({ id, version }) => {
      const url = `${peopleServiceUrls.onboardingEmailTemplate(id)}?version=${encodeURIComponent(version)}`;
      await authedDelete(url, await getAccessToken());
    },
    onSuccess: () => readDependentsAgain(qc),
  });
}

export function usePreviewOnboardingEmailTemplate() {
  const getAccessToken = useAccessToken();
  return useMutation<TemplatePreview, Error, TemplatePreviewRequest>({
    mutationFn: async (request) =>
      requireBody(
        await authedPost<TemplatePreview>(
          peopleServiceUrls.onboardingEmailTemplatePreview,
          await getAccessToken(),
          request,
        ),
      ),
  });
}

// The People App answers a file change with the template's files as they now
// are: they replace the cached view's, and the counts and attachments elsewhere
// are read again.
function filesChanged(qc: QueryClient, id: number, files: TemplateFile[]): void {
  qc.setQueriesData<OnboardingEmailTemplateView>(
    {
      queryKey: ONBOARDING_EMAIL_TEMPLATES_KEY,
      predicate: (query) => query.queryKey.at(-1) === id,
    },
    (view) => (view ? { ...view, files } : view),
  );
  void qc.invalidateQueries({ queryKey: ONBOARDING_EMAIL_TEMPLATES_KEY, predicate: (query) => query.queryKey.at(-1) !== id });
  void qc.invalidateQueries({ queryKey: ONBOARDING_EMAIL_KEY });
}

export function useUploadTemplateFile(id: number) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  // onProgress gets the share of the file sent to the People App, from 0 to 1.
  // At 1 the People App is still saving it in Google Drive.
  return useMutation<TemplateFile[], Error, { file: File; replace: boolean; onProgress?: (share: number) => void }>({
    mutationFn: async ({ file, replace, onProgress }) => {
      const base = peopleServiceUrls.onboardingEmailTemplateFiles(id);
      const body = { name: file.name, content: await fileToBase64(file) };
      return requireBody(
        await authedPutWithProgress<TemplateFile[]>(
          replace ? `${base}?replace=true` : base,
          await getAccessToken(),
          body,
          (share) => onProgress?.(share),
        ),
      );
    },
    onSuccess: (files) => filesChanged(qc, id, files),
  });
}

export function useDeleteTemplateFile(id: number) {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  return useMutation<TemplateFile[], Error, string>({
    mutationFn: async (name) =>
      // No body to send: the People App answers with the files that remain.
      requireBody(
        await authedDeleteJson<TemplateFile[]>(
          peopleServiceUrls.onboardingEmailTemplateFile(id, name),
          await getAccessToken(),
          undefined,
        ),
      ),
    onSuccess: (files) => filesChanged(qc, id, files),
  });
}
