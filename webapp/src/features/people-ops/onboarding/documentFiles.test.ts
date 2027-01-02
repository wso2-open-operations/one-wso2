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

// Saving one of a new joiner's uploaded files under its own name.

import { afterEach, describe, expect, it, vi } from "vitest";
import { bytesOf, captureDownloads } from "../../../test/downloads";

const mocks = vi.hoisted(() => ({ fetchWithReauth: vi.fn() }));
vi.mock("@api/http", async (orig) => ({
  ...(await orig<typeof import("@api/http")>()),
  fetchWithReauth: mocks.fetchWithReauth,
}));

const { downloadDocumentFile, fetchDocumentPreview, isPreviewable } = await import("./documentFiles");
const { fetchReceiptObjectUrl } = await import("@features/finance/util/financeReceipts");

afterEach(() => {
  vi.restoreAllMocks();
  mocks.fetchWithReauth.mockReset();
});

describe("downloadDocumentFile", () => {
  it("saves the bytes under the given name", async () => {
    const saved = captureDownloads();
    // A plain response: jsdom's Blob is not the one a real Response builds.
    mocks.fetchWithReauth.mockResolvedValue({ ok: true, blob: async () => new Blob(["abc"], { type: "application/pdf" }) });
    await downloadDocumentFile("https://people.test/f", "tok", "Jane Doe.pdf");
    expect(mocks.fetchWithReauth).toHaveBeenCalledWith("https://people.test/f", {}, "tok");
    expect(saved.filenames).toEqual(["Jane Doe.pdf"]);
    expect(new TextDecoder().decode(await bytesOf(saved.blobs[0]))).toBe("abc");
  });

  it("fails when the People App refuses the file", async () => {
    captureDownloads();
    mocks.fetchWithReauth.mockResolvedValue(new Response("nope", { status: 404 }));
    await expect(downloadDocumentFile("https://people.test/f", "tok", "x.pdf")).rejects.toThrow();
  });
});

describe("previews", () => {
  it("are the finance receipt helpers", () => {
    expect(fetchDocumentPreview).toBe(fetchReceiptObjectUrl);
    expect(isPreviewable("application/pdf")).toBe(true);
    expect(isPreviewable("text/html")).toBe(false);
  });
});
