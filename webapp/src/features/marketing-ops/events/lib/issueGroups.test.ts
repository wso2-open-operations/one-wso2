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

// Which state cells go with accept-all and which are answered one at a time.

import { describe, expect, it } from "vitest";
import type { FieldDef } from "../eventsTypes";
import { applySuggestions, fromPayload, type Model } from "../rules/model";
import type { Reference } from "../rules/reference";
import type { EventsConfig } from "../rules/schema";
import { issuesByField } from "./issueGroups";

function def(field_name: string, pattern?: string): FieldDef {
  return { field_name, header_label: field_name, data_type: "text", picklist: [], mandatory: false, pattern };
}
const configWith = (state: FieldDef): EventsConfig => ({
  statuses: [{ name: "Booth", score: 5, enabled: true }],
  fields: { Booth: [def("Email"), def("Country"), state] },
});
const ref: Reference = {
  countries: ["India", "United States"],
  states: { India: ["Kerala", "Tamil Nadu"], "United States": ["Tennessee", "Texas"] },
  stateRequired: [],
  assisted: false,
};
const event = { name: "DSI Forum", date: "2026-11-20", campaignUrl: "" };

const load = (config: EventsConfig, rows: [string, string][]): Model =>
  fromPayload(
    { tabs: { Booth: rows.map(([country, state], i) => ({ email: `p${i}@example.com`, country, state })) } },
    event,
    ref,
    config,
  );
const ids = (m: Model, cells: { row_id: string }[]) => cells.map((c) => m.tabs.Booth.findIndex((r) => r.id === c.row_id));
const stateGroup = (m: Model, config: EventsConfig) =>
  issuesByField(m.tabs.Booth, ["email", "country", "state"], config, "Booth").find((g) => g.field === "state")!;

describe("issuesByField — states", () => {
  const config = configWith(def("State"));

  it("keeps the model's guesses out of accept-all, and spelling fixes in it", () => {
    let m = load(config, [
      ["India", "tamil nadu"], // 0: our own spelling fix
      ["India", "TN"], //         1: the model's guess
      ["United States", "Texs"], // 2: the server's spelling fix
      ["United States", "TN"], //   3: nobody knows
      ["India", ""], //             4: blank, not required — no finding
    ]);
    m = applySuggestions(
      m,
      [
        { key: `Booth|${m.tabs.Booth[1].id}|state`, value: "Tamil Nadu", source: "llm" },
        { key: `Booth|${m.tabs.Booth[2].id}|state`, value: "Texas", source: "fuzzy" },
      ],
      ref,
      config,
    );
    const g = stateGroup(m, config);
    expect(ids(m, g.suggested)).toEqual([0, 1, 2]);
    expect(ids(m, g.aiStates)).toEqual([1]);
    expect(ids(m, g.states)).toEqual([0, 1, 2, 3]);
    expect(g.blocked).toBe(1);
  });

  it("still finds a state when the column's pattern finding comes first", () => {
    const patterned = configWith(def("State", "^[A-Za-z ]+$"));
    const m = load(patterned, [["India", "TN1"]]);
    const g = stateGroup(m, patterned);
    expect(ids(m, g.states)).toEqual([0]);
    expect(g.blocked).toBe(1);
  });

  it("puts the model's answer on the state finding, not the pattern finding before it", () => {
    const patterned = configWith(def("State", "^[A-Za-z ]+$"));
    let m = load(patterned, [["India", "TN1"]]);
    m = applySuggestions(m, [{ key: `Booth|${m.tabs.Booth[0].id}|state`, value: "Tamil Nadu", source: "llm" }], ref, patterned);
    const issues = m.tabs.Booth[0].issues.filter((i) => i.field === "state");
    expect(issues.map((i) => [i.code, i.suggestion])).toEqual([
      ["pattern_mismatch", undefined],
      ["unknown_state", "Tamil Nadu"],
    ]);
    expect(ids(m, stateGroup(m, patterned).suggested)).toEqual([]);
  });
});
