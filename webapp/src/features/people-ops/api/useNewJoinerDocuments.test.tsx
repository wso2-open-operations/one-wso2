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

// A new joiner's documents: read only once a joiner is picked, then verified
// or un-verified, with the New Joiners list and the dialog kept in step.

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), del: vi.fn() }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "u1" }, retry: vi.fn() }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "tok" }));
vi.mock("@api/http", async (orig) => ({
  ...(await orig<typeof import("@api/http")>()),
  authedGet: mocks.get,
  authedPost: mocks.post,
  authedDeleteJson: mocks.del,
}));

vi.mock("@config/apiConfig", () => ({
  peopleBackendUrl: "https://people.test",
  peopleServiceUrls: {
    newJoinerDocuments: (id: number) => `https://people.test/new-joiners/${id}/documents`,
    newJoinerDocumentsVerification: (id: number) => `https://people.test/new-joiners/${id}/documents/verification`,
  },
}));

const { HttpError } = await import("@api/http");
const { peopleServiceUrls } = await import("@config/apiConfig");
const { NEW_JOINER_DOCUMENTS_KEY, useNewJoinerDocuments, useUndoVerification, useVerifyDocuments } = await import(
  "./useNewJoinerDocuments"
);
const { NEW_JOINERS_KEY } = await import("./useNewJoiners");

const READY = { status: "READY", personalDetails: null, documents: [], verifiedBy: null, verifiedOn: null, recruiter: null };
const VERIFIED = { ...READY, status: "VERIFIED", verifiedBy: "recruiter@example.com", verifiedOn: "2026-12-19 21:50:34" };
const LIST_KEY = [...NEW_JOINERS_KEY, "u1", { startFrom: "2026-11-19", startTo: null }];

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.get.mockResolvedValue(READY);
});

function renderWith<T>(useChange: (id: number) => T) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  client.setQueryData(LIST_KEY, []);
  return { client, ...renderHook(() => ({ docs: useNewJoinerDocuments(7), change: useChange(7) }), { wrapper }) };
}
const listReadAgain = (client: QueryClient) => client.getQueryState(LIST_KEY)?.isInvalidated === true;

describe("useNewJoinerDocuments", () => {
  it("reads the picked joiner's documents", async () => {
    const { result } = renderWith(useVerifyDocuments);
    await waitFor(() => expect(result.current.docs.data).toEqual(READY));
    expect(mocks.get).toHaveBeenCalledWith(peopleServiceUrls.newJoinerDocuments(7), "tok");
  });

  it("asks for nothing until a joiner is picked", async () => {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useNewJoinerDocuments(null), { wrapper });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.get).not.toHaveBeenCalled();
    expect(result.current.data).toBeUndefined();
    expect(NEW_JOINER_DOCUMENTS_KEY).toEqual(["people-ops", "new-joiner-documents"]);
  });
});

describe("useVerifyDocuments", () => {
  it("posts to the verification, shows the answer and has the list read again", async () => {
    mocks.post.mockResolvedValue(VERIFIED);
    const { result, client } = renderWith(useVerifyDocuments);
    await waitFor(() => expect(result.current.docs.data).toEqual(READY));
    await act(() => result.current.change.mutateAsync());
    expect(mocks.post).toHaveBeenCalledWith(peopleServiceUrls.newJoinerDocumentsVerification(7), "tok", {});
    await waitFor(() => expect(result.current.docs.data).toEqual(VERIFIED));
    expect(listReadAgain(client)).toBe(true);
  });

  it("reads the documents again after a 409", async () => {
    mocks.post.mockRejectedValue(new HttpError("u", 409, JSON.stringify({ message: "changed" })));
    const { result } = renderWith(useVerifyDocuments);
    await waitFor(() => expect(result.current.docs.data).toEqual(READY));
    mocks.get.mockResolvedValue(VERIFIED);
    await act(() => expect(result.current.change.mutateAsync()).rejects.toThrow());
    await waitFor(() => expect(result.current.docs.data).toEqual(VERIFIED));
  });
});

describe("useUndoVerification", () => {
  it("sends DELETE to the verification and shows the answer", async () => {
    mocks.del.mockResolvedValue(READY);
    const { result, client } = renderWith(useUndoVerification);
    await waitFor(() => expect(result.current.docs.data).toEqual(READY));
    mocks.get.mockResolvedValue(VERIFIED);
    await act(() => result.current.change.mutateAsync());
    expect(mocks.del.mock.calls[0][0]).toBe(peopleServiceUrls.newJoinerDocumentsVerification(7));
    expect(mocks.del.mock.calls[0][1]).toBe("tok");
    await waitFor(() => expect(result.current.docs.data).toEqual(READY));
    expect(listReadAgain(client)).toBe(true);
  });
});
