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

import { beforeEach, describe, expect, it } from "vitest";
import { SIGNING_OUT_EVENT } from "@constants/appEvents";
import {
  OWN_POST_DRAFT_KEY,
  clearOwnPostDraftIfSent,
  readOwnPostDraft,
  readOwnPostDraftCategory,
  writeOwnPostDraft,
  writeOwnPostDraftCategory,
} from "./ownPostDraft";

beforeEach(() => window.sessionStorage.clear());

describe("the own-post draft", () => {
  it("is kept and read back, and an empty one is removed", () => {
    writeOwnPostDraft("Draft #ChoreoLabs");
    expect(readOwnPostDraft()).toBe("Draft #ChoreoLabs");
    writeOwnPostDraft("");
    expect(window.sessionStorage.getItem(OWN_POST_DRAFT_KEY)).toBeNull();
  });

  it("goes on sign-out, so the next account in this tab doesn't see it", () => {
    writeOwnPostDraft("Someone else's draft");
    window.dispatchEvent(new Event(SIGNING_OUT_EVENT));
    expect(readOwnPostDraft()).toBe("");
  });

  it("is cleared by a finished post only when it is still the text that was sent", () => {
    writeOwnPostDraft("A newer draft");
    clearOwnPostDraftIfSent("The post that went out");
    expect(readOwnPostDraft()).toBe("A newer draft");
    clearOwnPostDraftIfSent("  A newer draft ");
    expect(readOwnPostDraft()).toBe("");
  });

  it("keeps what the draft is about until it is posted or the person signs out", () => {
    writeOwnPostDraft("The post");
    writeOwnPostDraftCategory("EVENT");
    clearOwnPostDraftIfSent("Another post");
    expect(readOwnPostDraftCategory()).toBe("EVENT");
    clearOwnPostDraftIfSent("The post");
    expect(readOwnPostDraftCategory()).toBe("");

    writeOwnPostDraftCategory("PRODUCT");
    window.dispatchEvent(new Event(SIGNING_OUT_EVENT));
    expect(readOwnPostDraftCategory()).toBe("");
  });
});
