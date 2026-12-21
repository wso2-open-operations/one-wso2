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
import { personName, verdictLook } from "./nextStepsFormat";

describe("nextStepsFormat", () => {
  it("names a verdict, and an unknown one as itself", () => {
    expect(verdictLook("STALE")).toEqual({ label: "Stale", color: "warning" });
    expect(verdictLook("SOMETHING_NEW")).toEqual({ label: "SOMETHING_NEW", color: "default" });
  });

  it("names a person by name, else by their email", () => {
    expect(personName({ name: "Amal", email: "amal@example.com", source: "SALESFORCE" })).toBe("Amal");
    expect(personName({ email: "sena@example.com", source: "SALESFORCE" })).toBe("sena");
    expect(personName(null)).toBe("Unassigned");
  });
});
