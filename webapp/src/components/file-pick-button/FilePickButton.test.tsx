/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import FilePickButton from "./FilePickButton";

function fileInput(container: HTMLElement): HTMLInputElement {
  return container.querySelector('input[type="file"]') as HTMLInputElement;
}

describe("FilePickButton", () => {
  it("calls onPick with the picked file", async () => {
    const onPick = vi.fn();
    const { container } = render(
      <FilePickButton accept=".csv" onPick={onPick}>
        Import
      </FilePickButton>,
    );
    const file = new File(["a,b"], "rules.csv", { type: "text/csv" });
    await userEvent.setup().upload(fileInput(container), file);
    expect(onPick).toHaveBeenCalledExactlyOnceWith(file);
  });

  it("calls onPick again when the same file is picked twice", async () => {
    const onPick = vi.fn();
    const { container } = render(
      <FilePickButton accept=".csv" onPick={onPick}>
        Import
      </FilePickButton>,
    );
    const user = userEvent.setup();
    const file = new File(["a,b"], "rules.csv", { type: "text/csv" });
    await user.upload(fileInput(container), file);
    await user.upload(fileInput(container), file);
    expect(onPick).toHaveBeenCalledTimes(2);
    expect(fileInput(container).value).toBe("");
  });

  it("passes accept to the input", () => {
    const { container } = render(
      <FilePickButton accept=".csv,text/csv" onPick={() => {}}>
        Import
      </FilePickButton>,
    );
    expect(fileInput(container)).toHaveAttribute("accept", ".csv,text/csv");
  });

  it("does not open the picker while disabled", async () => {
    const { container } = render(
      <FilePickButton accept=".csv" onPick={() => {}} disabled>
        Import
      </FilePickButton>,
    );
    const input = fileInput(container);
    const click = vi.spyOn(input, "click");
    expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();
    expect(input).toBeDisabled();
    // MUI gives a disabled Button `pointer-events: none`; skip that check to try the click anyway.
    await userEvent.setup({ pointerEventsCheck: 0 }).click(screen.getByRole("button", { name: "Import" }));
    expect(click).not.toHaveBeenCalled();
  });
});
