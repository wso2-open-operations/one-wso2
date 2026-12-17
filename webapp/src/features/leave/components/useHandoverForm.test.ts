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
import { act, renderHook } from "@testing-library/react";
import { useHandoverForm } from "./useHandoverForm";

// The state both apply forms share. The pages test what the user sees; this
// pins the steps they rely on: check, send, clear.
describe("useHandoverForm", () => {
  it("starts with one empty row, no number and no errors showing", () => {
    const { result } = renderHook(() => useHandoverForm("me@example.com"));
    expect(result.current.sectionProps.handovers).toEqual([{ email: null, note: "" }]);
    expect(result.current.sectionProps.emergencyContact).toBe("");
    expect(result.current.sectionProps.showErrors).toBe(false);
    expect(result.current.sectionProps.applicantEmail).toBe("me@example.com");
  });

  it("shows what is missing only once validate finds a problem", () => {
    const { result } = renderHook(() => useHandoverForm("me@example.com"));
    let problem = "";
    act(() => {
      problem = result.current.validate();
    });
    expect(problem).toBe("Choose the person taking over each piece of work.");
    expect(result.current.sectionProps.showErrors).toBe(true);
  });

  it("checks the emergency number after the people", () => {
    const { result } = renderHook(() => useHandoverForm("me@example.com"));
    act(() => {
      result.current.sectionProps.onHandoversChange([{ email: "john@example.com", note: "Payroll" }]);
      result.current.sectionProps.onEmergencyContactChange("call my mum");
    });
    let problem = "";
    act(() => {
      problem = result.current.validate();
    });
    expect(problem).toBe("Enter a phone number, using digits, spaces, a leading +, hyphens and brackets.");
  });

  it("sends the rows and the number trimmed, and an empty number as null", () => {
    const { result } = renderHook(() => useHandoverForm("me@example.com"));
    act(() => {
      result.current.sectionProps.onHandoversChange([{ email: " john@example.com ", note: " Payroll " }]);
      result.current.sectionProps.onEmergencyContactChange(" +44 20 7946 0958 ");
    });
    expect(result.current.validate()).toBe("");
    expect(result.current.payload()).toEqual({
      handovers: [{ email: "john@example.com", note: "Payroll" }],
      emergencyContact: "+44 20 7946 0958",
    });

    act(() => result.current.sectionProps.onEmergencyContactChange("   "));
    expect(result.current.payload().emergencyContact).toBeNull();
  });

  it("clears everything on reset, after a submit", () => {
    const { result } = renderHook(() => useHandoverForm("me@example.com"));
    act(() => {
      result.current.sectionProps.onHandoversChange([
        { email: "john@example.com", note: "Payroll" },
        { email: "amy@example.com", note: "Vendor calls" },
      ]);
      result.current.sectionProps.onEmergencyContactChange("+44 20 7946 0958");
    });
    act(() => result.current.sectionProps.onHandoversChange([{ email: null, note: "" }]));
    act(() => {
      result.current.validate();
    });
    expect(result.current.sectionProps.showErrors).toBe(true);

    act(() => result.current.reset());
    expect(result.current.sectionProps.handovers).toEqual([{ email: null, note: "" }]);
    expect(result.current.sectionProps.emergencyContact).toBe("");
    expect(result.current.sectionProps.showErrors).toBe(false);
  });
});
