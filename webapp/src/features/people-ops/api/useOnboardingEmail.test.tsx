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

// A new joiner's onboarding email: asked for only once a joiner is picked, and
// from that joiner's own address; then saved, reset and sent there, with the
// dialog always showing what the People App says the email now is.

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), del: vi.fn(), post: vi.fn() }));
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
  authedDelete: mocks.del,
  authedPost: mocks.post,
}));
vi.mock("@config/apiConfig", () => ({
  peopleBackendUrl: "https://people.test",
  peopleServiceUrls: {
    newJoinerOnboardingEmail: (id: number) => `https://people.test/new-joiners/${id}/onboarding-email`,
    newJoinerOnboardingEmailSend: (id: number) => `https://people.test/new-joiners/${id}/onboarding-email/send`,
  },
}));

const { HttpError } = await import("@api/http");
const { useOnboardingEmail, useResetOnboardingEmail, useSaveOnboardingEmail, useSendOnboardingEmail } = await import(
  "./useOnboardingEmail"
);
const { NEW_JOINERS_KEY } = await import("./useNewJoiners");

const EMAIL = {
  candidateVacancyId: 42,
  to: "jane@example.com",
  cc: [],
  subject: "Hi",
  body: "<p>Hi</p>",
  attachments: [],
  status: "TEMPLATE",
  sentBy: null,
  sentOn: null,
  debugRecipients: [],
};
const DRAFT = { ...EMAIL, subject: "Hello", status: "DRAFT" };
const SENT = { ...DRAFT, status: "SENT", sentBy: "hr@example.com", sentOn: "2026-12-19 21:50:34" };
const URL = "https://people.test/new-joiners/42/onboarding-email";

function render(candidateVacancyId: number | null) {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useOnboardingEmail(candidateVacancyId), { wrapper });
}

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.get.mockResolvedValue(EMAIL);
});

// The email and one of its changes, as the dialog uses them together.
function renderWith<T>(useChange: (id: number) => T) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  // A New Joiners page behind the dialog, whose chips show where each email stands.
  client.setQueryData(LIST_KEY, []);
  return { client, ...renderHook(() => ({ email: useOnboardingEmail(42), change: useChange(42) }), { wrapper }) };
}

const LIST_KEY = [...NEW_JOINERS_KEY, "u1", { startFrom: "2026-11-19", startTo: null }];
const listReadAgain = (client: QueryClient) => client.getQueryState(LIST_KEY)?.isInvalidated === true;

describe("useOnboardingEmail", () => {
  it("asks for the picked joiner's onboarding email", async () => {
    const { result } = render(42);
    await waitFor(() => expect(result.current.data).toEqual(EMAIL));
    expect(mocks.get).toHaveBeenCalledWith("https://people.test/new-joiners/42/onboarding-email", "tok");
  });

  it("asks for nothing until a joiner is picked", async () => {
    const { result } = render(null);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.get).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();
  });
});

describe("useSaveOnboardingEmail", () => {
  it("saves HR's draft at the joiner's address and shows what the People App sent back", async () => {
    mocks.put.mockResolvedValue(DRAFT);
    const { result } = renderWith(useSaveOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
    const draft = { subject: "Hello", body: "<p>Hi</p>", cc: [], requiredDocuments: ["SSN"] };
    await act(() => result.current.change.mutateAsync(draft));
    expect(mocks.put).toHaveBeenCalledWith(URL, "tok", draft);
    await waitFor(() => expect(result.current.email.data).toEqual(DRAFT));
  });

  it("has the New Joiners list read again, so its chip shows the draft", async () => {
    mocks.put.mockResolvedValue(DRAFT);
    const { result, client } = renderWith(useSaveOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
    await act(() => result.current.change.mutateAsync({ subject: "Hello", body: "<p>Hi</p>", cc: [], requiredDocuments: ["SSN"] }));
    expect(listReadAgain(client)).toBe(true);
  });

  it("reads the email again when the save is refused because it was sent meanwhile", async () => {
    mocks.put.mockRejectedValue(new HttpError(URL, 409, JSON.stringify({ message: "This onboarding email has already been sent, so it can't be changed" })));
    const { result } = renderWith(useSaveOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
    mocks.get.mockResolvedValue(SENT);
    await act(() => expect(result.current.change.mutateAsync({ subject: "Hello", body: "", cc: [], requiredDocuments: ["SSN"] })).rejects.toThrow());
    await waitFor(() => expect(result.current.email.data).toEqual(SENT));
  });

  it("has the list read again too when the save finds it sent meanwhile", async () => {
    mocks.put.mockRejectedValue(new HttpError(URL, 409, JSON.stringify({ message: "This onboarding email has already been sent, so it can't be changed" })));
    const { result, client } = renderWith(useSaveOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
    await act(() => expect(result.current.change.mutateAsync({ subject: "Hello", body: "", cc: [], requiredDocuments: ["SSN"] })).rejects.toThrow());
    expect(listReadAgain(client)).toBe(true);
  });

  it("doesn't read it again when the People App only asks for a fix", async () => {
    mocks.put.mockRejectedValue(new HttpError(URL, 400, JSON.stringify({ message: "The subject can't be empty." })));
    const { result } = renderWith(useSaveOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
    await act(() => expect(result.current.change.mutateAsync({ subject: "", body: "", cc: [], requiredDocuments: ["SSN"] })).rejects.toThrow());
    expect(mocks.get).toHaveBeenCalledTimes(1);
  });

  it("leaves the list alone when nothing was saved", async () => {
    mocks.put.mockRejectedValue(new HttpError(URL, 400, JSON.stringify({ message: "The subject can't be empty." })));
    const { result, client } = renderWith(useSaveOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
    await act(() => expect(result.current.change.mutateAsync({ subject: "", body: "", cc: [], requiredDocuments: ["SSN"] })).rejects.toThrow());
    expect(listReadAgain(client)).toBe(false);
  });
});

describe("useResetOnboardingEmail", () => {
  it("throws the draft away and reads the email again, back to the template", async () => {
    mocks.get.mockResolvedValue(DRAFT);
    mocks.del.mockResolvedValue(undefined);
    const { result } = renderWith(useResetOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(DRAFT));
    mocks.get.mockResolvedValue(EMAIL);
    await act(() => result.current.change.mutateAsync());
    expect(mocks.del).toHaveBeenCalledWith(URL, "tok");
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
  });

  it("has the New Joiners list read again, so its Draft chip goes", async () => {
    mocks.get.mockResolvedValue(DRAFT);
    mocks.del.mockResolvedValue(undefined);
    const { result, client } = renderWith(useResetOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(DRAFT));
    await act(() => result.current.change.mutateAsync());
    expect(listReadAgain(client)).toBe(true);
  });
});

describe("useSendOnboardingEmail", () => {
  it("sends the email and shows it as sent", async () => {
    mocks.post.mockResolvedValue(SENT);
    const { result } = renderWith(useSendOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
    await act(() => result.current.change.mutateAsync());
    expect(mocks.post).toHaveBeenCalledWith(`${URL}/send`, "tok", {});
    await waitFor(() => expect(result.current.email.data).toEqual(SENT));
  });

  it("has the New Joiners list read again, so its chip shows Sent", async () => {
    mocks.post.mockResolvedValue(SENT);
    const { result, client } = renderWith(useSendOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
    await act(() => result.current.change.mutateAsync());
    expect(listReadAgain(client)).toBe(true);
  });

  it("reads the email again after a failed send, so the dialog shows whether it went out", async () => {
    mocks.post.mockRejectedValue(new HttpError(`${URL}/send`, 500, JSON.stringify({ message: "Couldn't send the onboarding email. Try again." })));
    const { result } = renderWith(useSendOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
    await act(() => expect(result.current.change.mutateAsync()).rejects.toThrow());
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
  });

  it("has the list read again after a failed send too, as it may have gone out", async () => {
    mocks.post.mockRejectedValue(new HttpError(`${URL}/send`, 500, JSON.stringify({ message: "Couldn't send the onboarding email. Try again." })));
    const { result, client } = renderWith(useSendOnboardingEmail);
    await waitFor(() => expect(result.current.email.data).toEqual(EMAIL));
    await act(() => expect(result.current.change.mutateAsync()).rejects.toThrow());
    expect(listReadAgain(client)).toBe(true);
  });
});
