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


import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PillTabs } from "./kit";

const options = [{ id: "", label: "All" }, { id: "new", label: "What's new" }, { id: "you", label: "For you" }];

describe("PillTabs", () => {
  it("chooses another option, including one whose id is empty", () => {
    const onChange = vi.fn();
    const { rerender } = render(<PillTabs value="new" onChange={onChange} options={options} label="Feed" />);
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(onChange).toHaveBeenLastCalledWith("");
    rerender(<PillTabs value="" onChange={onChange} options={options} label="Feed" />);
    fireEvent.click(screen.getByRole("button", { name: "For you" }));
    expect(onChange).toHaveBeenLastCalledWith("you");
  });

  it("keeps the chosen option when it is clicked again, rather than choosing nothing", () => {
    const onChange = vi.fn();
    render(<PillTabs value="new" onChange={onChange} options={options} label="Feed" />);
    fireEvent.click(screen.getByRole("button", { name: "What's new" }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
