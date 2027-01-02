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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { refreshAccessToken } = vi.hoisted(() => ({ refreshAccessToken: vi.fn() }));
vi.mock("@api/authBridge", () => ({ refreshAccessToken }));

import { HttpError, authedPutWithProgress } from "./http";
import { resetUnauthorizedOrigins } from "./tokenExpiry";

function jwt(payload: Record<string, unknown>): string {
  const seg = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${seg({ alg: "RS256" })}.${seg(payload)}.sig`;
}
const liveToken = () => jwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
const deadToken = () => jwt({ exp: Math.floor(Date.now() / 1000) - 3600 });

// A stand-in for XMLHttpRequest: records what was sent, and lets each test say
// how far the upload got and what came back.
class FakeXhr {
  static all: FakeXhr[] = [];
  method = "";
  url = "";
  headers: Record<string, string> = {};
  body: unknown = undefined;
  status = 0;
  statusText = "";
  responseText = "";
  responseHeaders = "";
  upload: { onprogress: ((e: ProgressEvent) => void) | null; onload: (() => void) | null } = {
    onprogress: null,
    onload: null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  constructor() {
    FakeXhr.all.push(this);
  }
  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  send(body: unknown) {
    this.body = body;
  }
  getAllResponseHeaders() {
    return this.responseHeaders;
  }
  progress(loaded: number, total: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total } as ProgressEvent);
  }
  respond(status: number, body: string) {
    this.upload.onload?.();
    this.status = status;
    this.responseText = body;
    this.responseHeaders = "content-type: application/json\r\n";
    this.onload?.();
  }
}

// The request goes out after the body is serialised and the token read, a few
// microtasks after the call: wait until the nth one exists.
async function nth(n: number): Promise<FakeXhr> {
  await vi.waitFor(() => expect(FakeXhr.all.length).toBeGreaterThan(n));
  return FakeXhr.all[n];
}

const URL = "https://people.test/onboarding-email-templates/4/files";
const BODY = { name: "a.pdf", content: "YWJj" };

beforeEach(() => {
  FakeXhr.all = [];
  resetUnauthorizedOrigins();
  refreshAccessToken.mockReset();
  refreshAccessToken.mockResolvedValue("fresh-token");
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("authedPutWithProgress", () => {
  it("sends the JSON body with the bearer token, reports the share sent, and reads the answer", async () => {
    const token = liveToken();
    const shares: number[] = [];
    const done = authedPutWithProgress<{ name: string }[]>(URL, token, BODY, (share) => shares.push(share));

    const xhr = await nth(0);
    expect(xhr.method).toBe("PUT");
    expect(xhr.url).toBe(URL);
    expect(xhr.body).toBe(JSON.stringify(BODY));
    expect(xhr.headers["Content-Type"]).toBe("application/json");
    expect(xhr.headers.Authorization).toBe(`Bearer ${token}`);
    xhr.progress(25, 100);
    xhr.progress(100, 100);
    xhr.respond(200, JSON.stringify([{ name: "a.pdf" }]));

    expect(await done).toEqual([{ name: "a.pdf" }]);
    expect(shares).toEqual([0.25, 1, 1]);
  });

  it("throws an HttpError with the status and body on a refusal", async () => {
    const done = authedPutWithProgress(URL, liveToken(), BODY, () => {}).catch((e: unknown) => e);
    (await nth(0)).respond(409, JSON.stringify({ message: "a.pdf is already attached" }));

    const err = await done;
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).status).toBe(409);
    expect((err as HttpError).responseBody).toContain("already attached");
  });

  // The same renewal rule as every other request: a token already expired when
  // it was sent never got past the gateway, so the upload is sent again.
  it("renews a token that had expired before it was sent and sends the upload again", async () => {
    const shares: number[] = [];
    const done = authedPutWithProgress(URL, deadToken(), BODY, (share) => shares.push(share));
    (await nth(0)).respond(401, "");

    const again = await nth(1);
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(again.headers.Authorization).toBe("Bearer fresh-token");
    expect(again.body).toBe(JSON.stringify(BODY));
    again.progress(50, 100);
    again.respond(200, "[]");

    expect(await done).toEqual([]);
    expect(shares).toContain(0.5);
  });

  it("fails like fetch when the request gets no answer", async () => {
    const done = authedPutWithProgress(URL, liveToken(), BODY, () => {}).catch((e: unknown) => e);
    (await nth(0)).onerror?.();

    expect(await done).toBeInstanceOf(TypeError);
  });
});
