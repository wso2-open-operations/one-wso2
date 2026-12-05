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

import { describe, expect, it } from "vitest";
import type { FlightDeckCustomButton } from "../api/flightDeckTypes";
import { blankDraft, draftFromButton, hasChanges, planButtonChanges, validateButtons, type ButtonDraft } from "./buttonAdmin";

const saved = (id: number, over: Partial<FlightDeckCustomButton> = {}): FlightDeckCustomButton => ({ id, contentId: "5", label: `B${id}`, icon: "link", action: "link", actionValue: `https://example.com/${id}`, isVisible: true, order: id - 1, ...over });
const draft = (over: Partial<ButtonDraft> = {}): ButtonDraft => ({ ...blankDraft("n0"), label: "Go", actionValue: "https://example.com", ...over });

describe("validateButtons", () => {
  it("accepts a button with words or an icon, and a full address", () => {
    expect(validateButtons([draft()], [])).toEqual({});
    expect(validateButtons([draft({ label: "", icon: "document" })], [])).toEqual({});
  });
  it("needs words or an icon, and an address", () => {
    expect(validateButtons([draft({ label: "  ", icon: "none", actionValue: "" })], [])).toEqual({ n0: { label: "Give it words or choose an icon.", actionValue: "Add the address." } });
  });
  it("needs a full address, but leaves one nobody changed alone", () => {
    expect(validateButtons([draft({ actionValue: "example.com" })], []).n0?.actionValue).toMatch(/full web address/);
    expect(validateButtons([draft({ actionValue: "https://x" })], []).n0?.actionValue).toMatch(/full web address/);
    const old = saved(1, { actionValue: "https://localhost/odd" });
    expect(validateButtons([draftFromButton(old)], [old])).toEqual({});
    expect(validateButtons([{ ...draftFromButton(old), actionValue: "https://localhost/other" }], [old]).b1?.actionValue).toMatch(/full web address/);
  });
  it("keeps to the database's 255 characters", () => {
    expect(validateButtons([draft({ label: "x".repeat(256) })], []).n0?.label).toMatch(/under 255/);
    expect(validateButtons([draft({ actionValue: `https://example.com/${"x".repeat(250)}` })], []).n0?.actionValue).toMatch(/under 255/);
  });
  it("names the row each problem is on", () => {
    expect(Object.keys(validateButtons([draft(), { ...draft({ actionValue: "" }), key: "n1" }], []))).toEqual(["n1"]);
  });
});

describe("planButtonChanges", () => {
  const two = [saved(1), saved(2)];
  it("is nothing when nothing changed", () => {
    const plan = planButtonChanges(two, two.map(draftFromButton), 5);
    expect(hasChanges(plan)).toBe(false);
  });
  it("adds a new button at the end, with the content's id, order and orange colour, as Pitstop does", () => {
    const plan = planButtonChanges(two, [...two.map(draftFromButton), draft({ label: " Go ", icon: "document", action: "download", actionValue: " https://example.com/f.pdf " })], 5);
    expect(plan.create).toEqual([{ contentId: "5", label: "Go", description: "", icon: "document", color: "orange", action: "download", actionValue: "https://example.com/f.pdf", isVisible: true, order: 2 }]);
    expect(plan.remove).toEqual([]);
    expect(plan.update).toEqual([]);
  });
  it("deletes what is taken out, and renumbers what is left", () => {
    const plan = planButtonChanges(two, [draftFromButton(two[1])], 5);
    expect(plan.remove).toEqual([1]);
    expect(plan.update).toEqual([{ id: 2, payload: { order: 0 } }]);
  });
  it("sends only the fields that changed on a button", () => {
    const edited = [{ ...draftFromButton(two[0]), label: "Renamed", isVisible: false }, draftFromButton(two[1])];
    expect(planButtonChanges(two, edited, 5).update).toEqual([{ id: 1, payload: { label: "Renamed", isVisible: false } }]);
    expect(planButtonChanges(two, [{ ...draftFromButton(two[0]), icon: "none", action: "download", actionValue: "https://example.com/x" }, draftFromButton(two[1])], 5).update).toEqual([{ id: 1, payload: { icon: "none", action: "download", actionValue: "https://example.com/x" } }]);
  });
  it("reads a button with no icon as 'none', so it isn't called a change", () => {
    const plain = saved(1, { icon: null });
    expect(hasChanges(planButtonChanges([plain], [draftFromButton(plain)], 5))).toBe(false);
  });
  it("deletes, adds and changes in one go", () => {
    const edited = [draftFromButton(two[1]), draft({ label: "New" })];
    const plan = planButtonChanges(two, edited, 5);
    expect(plan.remove).toEqual([1]);
    expect(plan.create).toHaveLength(1);
    expect(plan.update).toEqual([{ id: 2, payload: { order: 0 } }]);
  });
});
