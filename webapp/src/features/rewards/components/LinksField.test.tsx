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
import LinksField from "./LinksField";

function Harness({ initial = [""], error }: { initial?: string[]; error?: string }) {
  const [links, setLinks] = useState<string[]>(initial);
  return (
    <>
      <LinksField links={links} onChange={setLinks} error={error} />
      <output data-testid="links">{JSON.stringify(links)}</output>
    </>
  );
}

const held = () => JSON.parse(screen.getByTestId("links").textContent ?? "[]") as string[];

describe("LinksField", () => {
  it("starts with one empty link row that asks for https://", () => {
    render(<Harness />);
    const row = screen.getByRole("textbox", { name: "Link 1" });
    expect(row).toHaveValue("");
    expect(row).toHaveAttribute("placeholder", "https://");
    expect(screen.getByText("Up to 3 links, each starting with https://.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove link/ })).not.toBeInTheDocument();
  });

  it("shows one empty row for an empty list, and keeps what is typed in it", async () => {
    render(<Harness initial={[]} />);
    await userEvent.type(screen.getByRole("textbox", { name: "Link 1" }), "https://example.com/badge");
    expect(held()).toEqual(["https://example.com/badge"]);
  });

  it("adds a row up to three, then turns the button off", async () => {
    render(<Harness />);
    const add = () => screen.getByRole("button", { name: "Add another link" });
    await userEvent.click(add());
    await userEvent.click(add());
    expect(screen.getAllByRole("textbox")).toHaveLength(3);
    expect(add()).toBeDisabled();
    expect(held()).toEqual(["", "", ""]);
  });

  it("removes the row it is asked to and keeps the others in order", async () => {
    render(<Harness initial={["https://a.example", "https://b.example", "https://c.example"]} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove link 2" }));
    expect(held()).toEqual(["https://a.example", "https://c.example"]);
    expect(screen.getByRole("textbox", { name: "Link 2" })).toHaveValue("https://c.example");
  });

  it("flags only the filled rows that are not https links when the form says the links are wrong", () => {
    render(
      <Harness
        initial={["https://ok.example/x", "http://plain.example", ""]}
        error="Use a full link that starts with https://."
      />,
    );
    expect(screen.getByRole("textbox", { name: "Link 1" })).not.toBeInvalid();
    expect(screen.getByRole("textbox", { name: "Link 2" })).toBeInvalid();
    expect(screen.getByRole("textbox", { name: "Link 3" })).not.toBeInvalid();
    expect(screen.getByRole("alert")).toHaveTextContent("Use a full link that starts with https://.");
  });

  it("flags no row while the form has no complaint about the links", () => {
    render(<Harness initial={["http://plain.example"]} />);
    expect(screen.getByRole("textbox", { name: "Link 1" })).not.toBeInvalid();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  describe("focus after Remove", () => {
    const three = ["https://a.example", "https://b.example", "https://c.example"];

    it("moves to the input of the row that took the removed row's place", async () => {
      render(<Harness initial={three} />);
      await userEvent.click(screen.getByRole("button", { name: "Remove link 1" }));
      expect(screen.getByRole("textbox", { name: "Link 1" })).toHaveValue("https://b.example");
      expect(screen.getByRole("textbox", { name: "Link 1" })).toHaveFocus();
    });

    it("does the same for a row in the middle", async () => {
      render(<Harness initial={three} />);
      await userEvent.click(screen.getByRole("button", { name: "Remove link 2" }));
      expect(screen.getByRole("textbox", { name: "Link 2" })).toHaveValue("https://c.example");
      expect(screen.getByRole("textbox", { name: "Link 2" })).toHaveFocus();
    });

    it("moves to Add another link when the last row was removed", async () => {
      render(<Harness initial={three} />);
      await userEvent.click(screen.getByRole("button", { name: "Remove link 3" }));
      expect(held()).toEqual(["https://a.example", "https://b.example"]);
      expect(screen.getByRole("button", { name: "Add another link" })).toHaveFocus();
    });

    it("moves to Add another link when the Remove buttons go with the second-to-last row", async () => {
      render(<Harness initial={["https://a.example", "https://b.example"]} />);
      await userEvent.click(screen.getByRole("button", { name: "Remove link 2" }));
      expect(screen.queryByRole("button", { name: /Remove link/ })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Add another link" })).toHaveFocus();
    });
  });
});
