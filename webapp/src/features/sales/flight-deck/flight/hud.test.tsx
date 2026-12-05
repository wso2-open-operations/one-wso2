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
import { render, screen } from "@testing-library/react";
import { FlightHero } from "./kit";

const track = { label: "Must-reads", value: 2, max: 5 };

describe("the hero's progress display", () => {
  it("shows a track on its own, with no readouts", () => {
    render(<FlightHero eyebrow="Home" title="Hello" scene="sunset" track={track} />);
    expect(screen.getAllByLabelText("Must-reads: 2 of 5").length).toBeGreaterThan(0);
  });

  it("shows a track beside readouts", () => {
    render(<FlightHero eyebrow="Home" title="Hello" scene="sunset" hud={[{ label: "Open", value: "3" }]} track={track} />);
    expect(screen.getAllByLabelText("Must-reads: 2 of 5").length).toBeGreaterThan(0);
  });

  it("shows nothing of it with neither readouts nor a track", () => {
    render(<FlightHero eyebrow="Home" title="Hello" scene="sunset" />);
    expect(screen.queryByLabelText(/of 5/)).not.toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });
});
