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

import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import MarkedText from "./MarkedText";

const marks = (container: HTMLElement) => [...container.querySelectorAll("mark")].map((m) => m.textContent);

describe("MarkedText", () => {
  it("marks each keyword, in any case, and keeps the rest of the line as it is", () => {
    const text = "We use kong and Konnect today";
    const { container } = render(<MarkedText text={text} keywords={["Kong", "Konnect"]} exclusions={[]} />);
    expect(marks(container)).toEqual(["kong", "Konnect"]);
    expect(container.textContent).toBe("We use kong and Konnect today");
  });

  it("does not mark a keyword inside an exclusion", () => {
    const text = "Hong Kong and Kong";
    const { container } = render(<MarkedText text={text} keywords={["Kong"]} exclusions={["Hong Kong"]} />);
    expect(marks(container)).toEqual(["Kong"]);
  });

  it("marks nothing when no keyword is in the line", () => {
    const { container } = render(<MarkedText text="Nothing here" keywords={["Kong"]} exclusions={[]} />);
    expect(marks(container)).toEqual([]);
  });
});
