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


// States not on their country's list: one question per state and country, answered on
// every row that holds it, and only with one of the country's states.

import { describe, expect, it } from "vitest";
import type { FieldDef } from "../eventsTypes";
import { answerState, applySuggestions, fromPayload, pendingStates, type Model } from "./model";
import type { Reference } from "./reference";
import type { EventsConfig } from "./schema";
import { UNKNOWN_STATE } from "./validate";

function def(field_name: string): FieldDef {
  return { field_name, header_label: field_name, data_type: "text", picklist: [], mandatory: false };
}
const fields = [def("Email"), def("Country"), def("State")];
const config: EventsConfig = {
  statuses: [
    { name: "Booth", score: 5, enabled: true },
    { name: "Session", score: 10, enabled: true },
  ],
  fields: { Booth: fields, Session: fields },
};
const ref: Reference = {
  countries: ["India", "United States"],
  states: { India: ["Kerala", "Tamil Nadu"], "United States": ["Tennessee", "Texas"] },
  stateRequired: [],
  assisted: false,
};
const event = { name: "DSI Forum", date: "2026-11-20", campaignUrl: "" };

const person = (i: number, country: string, state: string) => ({ email: `p${i}@example.com`, country, state });

function load(): Model {
  return fromPayload(
    {
      tabs: {
        Booth: [person(1, "India", "TN"), person(2, "United States", "TN"), person(3, "India", "tamil nadu"), person(4, "India", "")],
        Session: [person(5, "India", "tn")],
      },
    },
    event,
    ref,
    config,
  );
}
const stateIssue = (m: Model, tab: string, i: number) => m.tabs[tab][i].issues.find((x) => x.code === UNKNOWN_STATE);

describe("pendingStates", () => {
  it("asks once per state and country, across tabs, with the country's states as the answers", () => {
    const pending = pendingStates(load());
    expect(pending.map((p) => [p.value, p.country, p.rows, p.suggestion])).toEqual([
      ["TN", "India", 2, undefined],
      ["TN", "United States", 1, undefined],
      ["tamil nadu", "India", 1, "Tamil Nadu"],
    ]);
    expect(pending[0].options).toEqual(["Kerala", "Tamil Nadu"]);
  });

  it("carries the model's guess once it arrives", () => {
    const m = load();
    const withGuess = applySuggestions(
      m,
      [{ key: `Booth|${m.tabs.Booth[0].id}|state`, value: "Tamil Nadu" }],
      ref,
      config,
    );
    const india = pendingStates(withGuess).find((p) => p.value === "TN" && p.country === "India");
    expect(india?.suggestion).toBe("Tamil Nadu");
    expect(stateIssue(withGuess, "Session", 0)).toMatchObject({ suggestion: "Tamil Nadu", source: "llm" });
  });
});

describe("server answers", () => {
  const answer = (m: Model, value: string, source?: string) =>
    applySuggestions(m, [{ key: `Booth|${m.tabs.Booth[0].id}|state`, value, source }], ref, config);

  it("keeps a spelling fix marked as one, and anything else as the model's guess", () => {
    expect(stateIssue(answer(load(), "Tamil Nadu", "fuzzy"), "Booth", 0)?.source).toBe("fuzzy");
    expect(stateIssue(answer(load(), "Tamil Nadu", "llm"), "Booth", 0)?.source).toBe("llm");
    expect(stateIssue(answer(load(), "Tamil Nadu"), "Booth", 0)?.source).toBe("llm");
  });

  it("offers a suggestion only as one of the country's states, spelled the list's way", () => {
    const india = (m: Model) => pendingStates(m).find((p) => p.value === "TN" && p.country === "India");
    expect(india(answer(load(), "tamil nadu"))?.suggestion).toBe("Tamil Nadu");
    expect(india(answer(load(), "Goa"))?.suggestion).toBeUndefined();
  });
});

describe("answerState", () => {
  it("sets the state on every row with that state and country, and nowhere else", () => {
    const m = load();
    const key = pendingStates(m)[0].key;
    const next = answerState(m, key, "Tamil Nadu", ref, config);
    expect(next.tabs.Booth[0].data.state).toBe("Tamil Nadu");
    expect(next.tabs.Session[0].data.state).toBe("Tamil Nadu");
    expect(next.tabs.Booth[1].data.state).toBe("TN");
    expect(stateIssue(next, "Booth", 0)).toBeUndefined();
    expect(pendingStates(next).map((p) => p.country)).toEqual(["United States", "India"]);
  });

  it("changes nothing for a state that isn't the country's", () => {
    const m = load();
    const key = pendingStates(m)[0].key;
    expect(answerState(m, key, "Texas", ref, config)).toBe(m);
  });
});
