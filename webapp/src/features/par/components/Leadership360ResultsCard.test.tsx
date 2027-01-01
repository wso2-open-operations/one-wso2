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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { Leadership360ResultsEntry, Leadership360Survey } from "../api/leadership360Types";

const query = <T,>(data: T) => ({ data, isLoading: false, isError: false, refetch: vi.fn() });

let surveys: Leadership360Survey[] = [];
let results: Leadership360ResultsEntry[] = [];
// A test's own survey-list lookup (a failed one).
let surveysLookup: object | undefined;
const asked: { surveyId: number | undefined; view: string }[] = [];

vi.mock("../api/useLeadership360", async (importOriginal) => ({
  cycleSurvey: (await importOriginal<typeof import("../api/useLeadership360")>()).cycleSurvey,
  useLeadership360Surveys: () => surveysLookup ?? query(surveys),
  useLeadership360Results: (surveyId: number | undefined, view: string) => {
    asked.push({ surveyId, view });
    return query(results);
  },
}));
vi.mock("./Leadership360Results", () => ({
  Leadership360Results: ({ surveyId, view }: { surveyId: number; view: string }) => (
    <div>
      Results of survey {surveyId} ({view})
    </div>
  ),
}));

const { default: Leadership360ResultsCard } = await import("./Leadership360ResultsCard");

const survey = (surveyId: number, status: Leadership360Survey["status"], parCycleId?: number): Leadership360Survey => ({
  surveyId,
  surveyName: `Survey ${surveyId}`,
  formTemplateId: 1,
  status,
  parCycleId,
});
const ada = { workEmail: "ada@example.com", employeeName: "Ada", jobRole: null, employeeThumbnail: null };

beforeEach(() => {
  surveys = [survey(5, "OPEN", 9), survey(2, "CLOSED")];
  results = [];
  asked.length = 0;
  surveysLookup = undefined;
});

describe("Leadership360ResultsCard", () => {
  it("says when the surveys couldn't be loaded, with Retry, rather than that there are no results", () => {
    const refetch = vi.fn();
    surveysLookup = { ...query(undefined), isError: true, error: new Error("HTTP 500"), refetch };
    render(<Leadership360ResultsCard view="ALL" leaderEmail="ada@example.com" parCycleId={9} fallback={<div>No results</div>} />);
    expect(screen.getByText(/Couldn't load the Leadership 360° results/)).toBeInTheDocument();
    expect(screen.queryByText("No results")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("shows the cycle's survey's results in place, live, asking only for your own", () => {
    results = [{ leader: ada, responseCount: 4, available: true }];
    render(<Leadership360ResultsCard view="SELF" parCycleId={9} />);
    expect(screen.getByText("Your Leadership 360° results")).toBeInTheDocument();
    expect(screen.getByText("Survey 5")).toBeInTheDocument();
    expect(screen.getByText(/Updates as feedback comes in/)).toBeInTheDocument();
    expect(screen.getByText("Results of survey 5 (SELF)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View results" })).not.toBeInTheDocument();
    expect(asked.every((a) => a.surveyId === 5 && a.view === "SELF")).toBe(true);
  });

  it("gives the count before there are enough responses", () => {
    results = [{ leader: ada, responseCount: 2, available: false }];
    render(<Leadership360ResultsCard view="SELF" parCycleId={9} />);
    expect(screen.getByText("2 responses so far; results show from 3.")).toBeInTheDocument();
    expect(screen.queryByText(/Results of survey/)).not.toBeInTheDocument();
  });

  it("below 3, shows the leader's manager the results as they come in", () => {
    const bea = { ...ada, workEmail: "bea@example.com", employeeName: "Bea" };
    results = [{ leader: bea, responseCount: 1, available: true }];
    render(<Leadership360ResultsCard view="REPORTS" leaderEmail="bea@example.com" parCycleId={9} />);
    expect(screen.getByText(/^Updates as feedback comes in\. As their lead/)).toBeInTheDocument();
    expect(screen.getByText("Results of survey 5 (REPORTS)")).toBeInTheDocument();
  });

  it("tells the leader's manager when no one has responded yet", () => {
    const bea = { ...ada, workEmail: "bea@example.com", employeeName: "Bea" };
    results = [{ leader: bea, responseCount: 0, available: false }];
    render(<Leadership360ResultsCard view="REPORTS" leaderEmail="bea@example.com" parCycleId={9} />);
    expect(screen.getByText("No responses yet.")).toBeInTheDocument();
    expect(screen.queryByText(/Results of survey/)).not.toBeInTheDocument();
  });

  it("shows a closed cycle's survey as final results (History)", () => {
    surveys = [survey(5, "OPEN", 9), survey(2, "CLOSED", 4)];
    results = [{ leader: ada, responseCount: 6, available: true }];
    render(<Leadership360ResultsCard view="SELF" parCycleId={4} />);
    expect(screen.getByText("Survey 2")).toBeInTheDocument();
    expect(screen.getByText("Results from a survey that has closed.")).toBeInTheDocument();
  });

  it("shows any leader's results to People Ops, asking for every leader's", () => {
    const bea = { ...ada, workEmail: "bea@example.com", employeeName: "Bea" };
    results = [
      { leader: ada, responseCount: 4, available: true },
      { leader: bea, responseCount: 3, available: true },
    ];
    render(<Leadership360ResultsCard view="ALL" leaderEmail="Bea@example.com" parCycleId={9} />);
    expect(screen.getByText("Leadership 360° results")).toBeInTheDocument();
    expect(screen.getByText(/As People Ops you also see every response in full/)).toBeInTheDocument();
    expect(screen.getByText("Results of survey 5 (ALL)")).toBeInTheDocument();
    expect(asked.every((a) => a.view === "ALL")).toBe(true);
  });

  it("compact, is one line: View results opens them in a dialog", () => {
    results = [{ leader: ada, responseCount: 4, available: true }];
    render(<Leadership360ResultsCard view="SELF" parCycleId={9} compact />);
    expect(screen.getByText("Your Leadership 360° results")).toBeInTheDocument();
    expect(screen.queryByText("Survey 5")).not.toBeInTheDocument();
    expect(screen.queryByText(/Results of survey/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View results" }));
    expect(screen.getByRole("dialog", { name: "Your Leadership 360° results" })).toHaveTextContent("Results of survey 5 (SELF)");
  });

  it("compact, shows nothing until the results can be seen", () => {
    results = [{ leader: ada, responseCount: 2, available: false }];
    const { container } = render(<Leadership360ResultsCard view="SELF" parCycleId={9} compact />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing for someone outside the leadership team", () => {
    const { container } = render(<Leadership360ResultsCard view="SELF" parCycleId={9} />);
    expect(container).toBeEmptyDOMElement();
  });
});
