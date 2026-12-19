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

import { afterEach, describe, expect, it } from "vitest";
import { isPreviewEnabled, isShownAsPreview, type PreviewFeatureValue } from "./previewFeatures";
import { readSalesPreviewGroups, setSalesPreviewMembership, usesSalesPreview } from "./salesPreview";

const original = window.config;

function setFlags(flags: Record<string, PreviewFeatureValue | undefined> | undefined) {
  window.config = {
    ...(original ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: flags,
  } as Window["config"];
}

afterEach(() => {
  window.config = original;
  setSalesPreviewMembership(null);
});

describe("isPreviewEnabled", () => {
  // A deployment that names nothing shows nothing: prod is safe because nobody
  // wrote `amplify: true`, not because someone remembered `false`.
  it("is off when the deployment lists no features", () => {
    setFlags(undefined);
    expect(isPreviewEnabled("amplify")).toBe(false);
  });

  it("is off unless the flag is exactly true", () => {
    setFlags({ amplify: undefined });
    expect(isPreviewEnabled("amplify")).toBe(false);
  });

  // `amplify` is a preview key like the others: off unless the deployment sets it.
  it("turns Amplify on when the deployment sets it", () => {
    setFlags({ amplify: true });
    expect(isPreviewEnabled("amplify")).toBe(true);
  });

  it("keeps the flags independent of each other", () => {
    setFlags({ amplify: true, nda: false });
    expect(isPreviewEnabled("amplify")).toBe(true);
    expect(isPreviewEnabled("nda")).toBe(false);
  });
});

describe("the Sales preview value", () => {
  type Membership = "member" | "non-member" | "unresolved";
  const join = (membership: Membership) => {
    if (membership === "unresolved") setSalesPreviewMembership(null);
    else setSalesPreviewMembership({ sub: "user-1", member: membership === "member" });
  };

  // Each value against each state of the person's membership: [value, membership, shown, badged].
  const cases: [PreviewFeatureValue | undefined, Membership, boolean, boolean][] = [
    [undefined, "member", false, false],
    [undefined, "non-member", false, false],
    [undefined, "unresolved", false, false],
    [false, "member", false, false],
    [false, "non-member", false, false],
    [false, "unresolved", false, false],
    [true, "member", true, false],
    [true, "non-member", true, false],
    [true, "unresolved", true, false],
    ["preview", "member", true, true],
    ["preview", "non-member", false, false],
    ["preview", "unresolved", false, false],
  ];

  it.each(cases)("%s for a %s: shown %s, badged %s", (value, membership, shown, badged) => {
    setFlags({ salesDashboard: value });
    join(membership);
    expect(isPreviewEnabled("salesDashboard")).toBe(shown);
    expect(isShownAsPreview("salesDashboard")).toBe(badged);
  });

  it("is off on a feature outside Sales, even for a member", () => {
    setFlags({ amplify: "preview" });
    join("member");
    expect(isPreviewEnabled("amplify")).toBe(false);
    expect(isShownAsPreview("amplify")).toBe(false);
  });

  it("is off again once the membership is forgotten, as it is when another person signs in", () => {
    setFlags({ flightDeck: "preview" });
    join("member");
    expect(isPreviewEnabled("flightDeck")).toBe(true);
    setSalesPreviewMembership(null);
    expect(isPreviewEnabled("flightDeck")).toBe(false);
    setSalesPreviewMembership({ sub: "user-2", member: false });
    expect(isPreviewEnabled("flightDeck")).toBe(false);
  });
});

describe("usesSalesPreview", () => {
  it("is true only when a Sales feature is set to \"preview\"", () => {
    setFlags(undefined);
    expect(usesSalesPreview()).toBe(false);
    setFlags({ flightDeck: true, salesDashboard: false });
    expect(usesSalesPreview()).toBe(false);
    setFlags({ amplify: "preview" });
    expect(usesSalesPreview()).toBe(false);
    setFlags({ flightDeck: true, quickquote: "preview" });
    expect(usesSalesPreview()).toBe(true);
  });
});

describe("readSalesPreviewGroups", () => {
  it("keeps trimmed, non-empty names", () => {
    expect(readSalesPreviewGroups([" sales-preview ", "", 3, null, "pilot"])).toEqual(["sales-preview", "pilot"]);
  });

  it("reads a single name as a list of one, and anything else as none", () => {
    expect(readSalesPreviewGroups("sales-preview")).toEqual(["sales-preview"]);
    expect(readSalesPreviewGroups(undefined)).toEqual([]);
    expect(readSalesPreviewGroups({ group: "sales-preview" })).toEqual([]);
  });
});
