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
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EventNameField from "./EventNameField";

function Harness({ error }: { error?: string }) {
  const [value, setValue] = useState("");
  return (
    <>
      <EventNameField value={value} onChange={setValue} error={error} />
      <output data-testid="name">{value}</output>
    </>
  );
}

describe("EventNameField", () => {
  it("is a required 'Hackathon name' with the one-claim-per-hackathon help", () => {
    render(<Harness />);
    const input = screen.getByRole("textbox", { name: /Hackathon name/ });
    expect(input).toBeRequired();
    const help = "One claim per hackathon. Use the event's official name. If you won, claim Win a hackathon only.";
    expect(screen.getByText(help)).toBeInTheDocument();
    expect(input).toHaveAccessibleDescription(/One claim per hackathon/);
  });

  it("passes what is typed on", async () => {
    render(<Harness />);
    await userEvent.type(screen.getByRole("textbox", { name: /Hackathon name/ }), "WSO2 Hackathon 2027");
    expect(screen.getByTestId("name")).toHaveTextContent("WSO2 Hackathon 2027");
  });

  it("shows the message of a broken rule beside the help, and marks the field invalid", () => {
    render(<Harness error="Enter the hackathon's name." />);
    const input = screen.getByRole("textbox", { name: /Hackathon name/ });
    expect(input).toBeInvalid();
    expect(screen.getByRole("alert")).toHaveTextContent("Enter the hackathon's name.");
    expect(input).toHaveAccessibleDescription(/One claim per hackathon.*Enter the hackathon's name\./);
  });

  it("has no alert while the rules are kept", () => {
    render(<Harness />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
