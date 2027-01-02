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

// Onboarding email templates: read by URL, changed with the version they were
// read at, and every change marks the dependent lists stale.

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  put: vi.fn(),
  putWithProgress: vi.fn(),
  del: vi.fn(),
  delJson: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
}));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "u1" }, retry: vi.fn() }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "tok" }));
vi.mock("@api/http", async (orig) => ({
  ...(await orig<typeof import("@api/http")>()),
  authedGet: mocks.get,
  authedPut: mocks.put,
  authedPutWithProgress: mocks.putWithProgress,
  authedDelete: mocks.del,
  authedDeleteJson: mocks.delJson,
  authedPost: mocks.post,
  authedPatch: mocks.patch,
}));
vi.mock("@config/apiConfig", () => {
  const base = "https://people.test/onboarding-email-templates";
  return {
    peopleBackendUrl: "https://people.test",
    peopleServiceUrls: {
      onboardingEmailTemplates: base,
      onboardingEmailTemplateChoices: `${base}/choices`,
      onboardingEmailTemplatePreview: `${base}/preview`,
      onboardingEmailTemplate: (id: number) => `${base}/${id}`,
      onboardingEmailTemplateFiles: (id: number) => `${base}/${id}/files`,
      onboardingEmailTemplateFile: (id: number, name: string) => `${base}/${id}/files/${encodeURIComponent(name)}`,
    },
  };
});

const {
  ONBOARDING_EMAIL_TEMPLATES_KEY,
  useCreateOnboardingEmailTemplate,
  useDeleteOnboardingEmailTemplate,
  useDeleteTemplateFile,
  useOnboardingEmailTemplate,
  useOnboardingEmailTemplateChoices,
  useOnboardingEmailTemplates,
  usePreviewOnboardingEmailTemplate,
  useSaveOnboardingEmailTemplate,
  useUploadTemplateFile,
} = await import("./useOnboardingEmailTemplates");
const { NEW_JOINERS_KEY } = await import("./useNewJoiners");
const { ONBOARDING_EMAIL_KEY } = await import("./useOnboardingEmail");

const BASE = "https://people.test/onboarding-email-templates";
const VERSION = "2026-12-20 10:00:00.123456";
const FILE = { name: "a.pdf", size: 10, uploadedOn: "2026-12-20 10:00:00" };
const VIEW = {
  id: 4,
  countryCode: "LK",
  employmentType: "Permanent",
  subject: "Welcome",
  body: "<p>Hi <!-- [FIRST_NAME] --></p>",
  cc: [],
  recruiter: null,
  files: [],
  updatedBy: "hr@example.com",
  updatedOn: "2026-12-20 10:00:00",
  version: VERSION,
};

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const NEW_JOINERS = [...NEW_JOINERS_KEY, "u1", {}];
const EMAIL = [...ONBOARDING_EMAIL_KEY, "u1", 42];
const LIST = [...ONBOARDING_EMAIL_TEMPLATES_KEY, "u1", "list"];
const stale = (key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated === true;

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(NEW_JOINERS, []);
  client.setQueryData(EMAIL, {});
  client.setQueryData(LIST, []);
});

describe("onboarding email template URLs", () => {
  it("encodes the file name in its URL", async () => {
    // The real builder, not the mocked one.
    const { peopleServiceUrls } = await vi.importActual<typeof import("@config/apiConfig")>("@config/apiConfig");
    const url = peopleServiceUrls.onboardingEmailTemplateFile(4, "Jane Doe #2.pdf");
    expect(url.endsWith("/onboarding-email-templates/4/files/Jane%20Doe%20%232.pdf")).toBe(true);
    const accented = peopleServiceUrls.onboardingEmailTemplateFile(4, "Résumé ü 100%.pdf");
    expect(accented.endsWith("/onboarding-email-templates/4/files/R%C3%A9sum%C3%A9%20%C3%BC%20100%25.pdf")).toBe(true);
  });
});

describe("reading templates", () => {
  it("reads the list", async () => {
    client.clear();
    mocks.get.mockResolvedValue([]);
    const { result } = renderHook(() => useOnboardingEmailTemplates(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([]));
    expect(mocks.get).toHaveBeenCalledWith(BASE, "tok");
  });

  it("reads the choices", async () => {
    const choices = { countries: [{ code: "LK", name: "Sri Lanka" }], employmentTypes: ["Permanent"], missing: [], unplaced: 0 };
    mocks.get.mockResolvedValue(choices);
    const { result } = renderHook(() => useOnboardingEmailTemplateChoices(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(choices));
    expect(mocks.get).toHaveBeenCalledWith(`${BASE}/choices`, "tok");
  });

  it("reads one template", async () => {
    mocks.get.mockResolvedValue(VIEW);
    const { result } = renderHook(() => useOnboardingEmailTemplate(4), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(VIEW));
    expect(mocks.get).toHaveBeenCalledWith(`${BASE}/4`, "tok");
  });

  it("asks for nothing until a template is picked", async () => {
    renderHook(() => useOnboardingEmailTemplate(null), { wrapper });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.get).not.toHaveBeenCalled();
  });
});

describe("changing templates", () => {
  it("creates a template and marks the dependents stale", async () => {
    mocks.post.mockResolvedValue(VIEW);
    const { result } = renderHook(() => useCreateOnboardingEmailTemplate(), { wrapper });
    const template = {
      countryCode: "LK",
      employmentType: "Permanent",
      subject: "Welcome",
      body: "<p>Hi</p>",
      cc: [],
      recruiter: null,
      requiredDocuments: ["NIC"],
    };
    await act(() => result.current.mutateAsync(template));
    expect(mocks.post).toHaveBeenCalledWith(BASE, "tok", template);
    expect(stale(LIST) && stale(NEW_JOINERS) && stale(EMAIL)).toBe(true);
  });

  it("saves the change with its version and marks the dependents stale", async () => {
    mocks.patch.mockResolvedValue(VIEW);
    const { result } = renderHook(() => useSaveOnboardingEmailTemplate(4), { wrapper });
    const change = { version: VERSION, subject: "Welcome", body: "<p>Hi</p>", cc: [], recruiter: null, requiredDocuments: ["NIC"] };
    await act(() => result.current.mutateAsync(change));
    expect(mocks.patch).toHaveBeenCalledWith(`${BASE}/4`, "tok", change);
    expect(stale(LIST) && stale(NEW_JOINERS) && stale(EMAIL)).toBe(true);
  });

  it("deletes with the version in the query string and marks the dependents stale", async () => {
    mocks.del.mockResolvedValue(undefined);
    const { result } = renderHook(() => useDeleteOnboardingEmailTemplate(), { wrapper });
    await act(() => result.current.mutateAsync({ id: 4, version: VERSION }));
    expect(mocks.del).toHaveBeenCalledWith(`${BASE}/4?version=2026-12-20%2010%3A00%3A00.123456`, "tok");
    expect(stale(LIST) && stale(NEW_JOINERS) && stale(EMAIL)).toBe(true);
  });

  it("previews without touching the caches", async () => {
    mocks.post.mockResolvedValue({ subject: "Hi", body: "<p>Hi Jane</p>" });
    const { result } = renderHook(() => usePreviewOnboardingEmailTemplate(), { wrapper });
    await act(() => result.current.mutateAsync({ subject: "Hi", body: "<p>Hi</p>", requiredDocuments: ["NIC"] }));
    expect(mocks.post).toHaveBeenCalledWith(`${BASE}/preview`, "tok", { subject: "Hi", body: "<p>Hi</p>", requiredDocuments: ["NIC"] });
    expect(stale(LIST)).toBe(false);
  });
});

describe("template files", () => {
  const upload = (file: File, replace: boolean, onProgress = vi.fn()) => {
    const { result } = renderHook(() => useUploadTemplateFile(4), { wrapper });
    return act(() => result.current.mutateAsync({ file, replace, onProgress }));
  };
  const pdf = () => new File(["abc"], "a.pdf", { type: "application/pdf" });

  it("replaces a file with ?replace=true", async () => {
    mocks.putWithProgress.mockResolvedValue([FILE]);
    await upload(pdf(), true);
    expect(mocks.putWithProgress).toHaveBeenCalledWith(
      `${BASE}/4/files?replace=true`,
      "tok",
      { name: "a.pdf", content: "YWJj" },
      expect.any(Function),
    );
  });

  it("adds a file without ?replace", async () => {
    mocks.putWithProgress.mockResolvedValue([FILE]);
    await upload(pdf(), false);
    expect(mocks.putWithProgress).toHaveBeenCalledWith(
      `${BASE}/4/files`,
      "tok",
      { name: "a.pdf", content: "YWJj" },
      expect.any(Function),
    );
  });

  it("passes on how much of the file has been sent", async () => {
    mocks.putWithProgress.mockImplementation(async (_url, _token, _body, onProgress: (share: number) => void) => {
      onProgress(0.4);
      onProgress(1);
      return [FILE];
    });
    const onProgress = vi.fn();
    await upload(pdf(), false, onProgress);
    expect(onProgress.mock.calls).toEqual([[0.4], [1]]);
  });

  it("puts the returned files into the cached view and marks the counts and attachments stale", async () => {
    mocks.get.mockResolvedValue(VIEW);
    const view = renderHook(() => useOnboardingEmailTemplate(4), { wrapper });
    await waitFor(() => expect(view.result.current.data).toEqual(VIEW));
    mocks.putWithProgress.mockResolvedValue([FILE]);
    await upload(pdf(), false);
    await waitFor(() => expect(view.result.current.data?.files).toEqual([FILE]));
    expect(mocks.get).toHaveBeenCalledTimes(1);
    expect(stale(LIST) && stale(EMAIL)).toBe(true);
    expect(stale(NEW_JOINERS)).toBe(false);
  });

  it("deletes a file by its encoded name and shows the files that remain", async () => {
    mocks.get.mockResolvedValue({ ...VIEW, files: [FILE] });
    const view = renderHook(() => useOnboardingEmailTemplate(4), { wrapper });
    await waitFor(() => expect(view.result.current.data?.files).toEqual([FILE]));
    mocks.delJson.mockResolvedValue([]);
    const { result } = renderHook(() => useDeleteTemplateFile(4), { wrapper });
    await act(() => result.current.mutateAsync("Jane Doe #2.pdf"));
    expect(mocks.delJson).toHaveBeenCalledWith(`${BASE}/4/files/Jane%20Doe%20%232.pdf`, "tok", undefined);
    await waitFor(() => expect(view.result.current.data?.files).toEqual([]));
    expect(stale(LIST) && stale(EMAIL)).toBe(true);
  });
});
