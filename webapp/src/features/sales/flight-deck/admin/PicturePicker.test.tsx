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
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PicturePicker from "./PicturePicker";

describe("the image library of the picture picker", () => {
  it("offers the Choreo Labs picture after the flight pictures, and saves it when chosen", async () => {
    const onChange = vi.fn();
    render(<PicturePicker value="scene:sunset" onChange={onChange} />);
    const library = screen.getByRole("radiogroup", { name: "Image library" });
    const names = within(library).getAllByRole("radio").map((r) => r.getAttribute("aria-label"));
    expect(names).toHaveLength(9);
    expect(names[8]).toBe("Choreo Labs");
    await userEvent.click(within(library).getByRole("radio", { name: "Choreo Labs" }));
    expect(onChange).toHaveBeenCalledWith("scene:choreo");
  });

  it("shows the Choreo Labs picture as the chosen one when it is the saved value", () => {
    render(<PicturePicker value="scene:choreo" onChange={() => undefined} />);
    expect(screen.getByRole("radio", { name: "Choreo Labs" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Carrier at sunset" })).toHaveAttribute("aria-checked", "false");
  });
});
