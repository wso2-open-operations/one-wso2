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

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DealNextStepsSummary, NextStepLaneSummary } from "../types";
import NextStepsLine from "./NextStepsLine";

const laneSummary = (overrides: Partial<NextStepLaneSummary>): NextStepLaneSummary => ({
  lane: "AM",
  applies: true,
  owner: { name: "Amal", email: "amal@example.com", source: "SALESFORCE" },
  value: "Deep-dive with the platform team on 18 Dec",
  verdict: "OK",
  reason: "",
  openTasks: 0,
  overdueTasks: 0,
  ...overrides,
});

describe("NextStepsLine", () => {
  it("shows the AM's Next Step and a badge per lane that applies", () => {
    const summary: DealNextStepsSummary = {
      opportunityId: "006E200000AAAAAIAA",
      lanes: [
        laneSummary({ openTasks: 2, overdueTasks: 1 }),
        laneSummary({ lane: "SE", value: null, verdict: "EMPTY", reason: "Empty in Salesforce.", owner: null }),
        laneSummary({ lane: "PARTNER", applies: false, verdict: "NOT_APPLICABLE" }),
      ],
    };
    render(<NextStepsLine summary={summary} />);

    expect(screen.getByText("Deep-dive with the platform team on 18 Dec")).toBeInTheDocument();
    expect(screen.getByText("AM: Up to date")).toBeInTheDocument();
    // The reason is in the chip's text for screen readers, beside its visible label.
    expect(screen.getByText(". Amal · 2 open, 1 overdue")).toBeInTheDocument();
    expect(screen.getByText("SE: Empty")).toBeInTheDocument();
    expect(screen.getByText(". Unassigned · Empty in Salesforce.")).toBeInTheDocument();
    expect(screen.queryByText(/^Partner:/)).not.toBeInTheDocument();
  });

  it("says when Salesforce has no Next Step", () => {
    render(
      <NextStepsLine
        summary={{ opportunityId: "x", lanes: [laneSummary({ value: null, verdict: "EMPTY", reason: "Empty." })] }}
      />,
    );

    expect(screen.getByText("None in Salesforce")).toBeInTheDocument();
  });
});
