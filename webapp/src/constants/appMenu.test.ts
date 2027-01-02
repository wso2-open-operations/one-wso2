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
import { capabilitiesFromPrivileges } from "./appMenu";

// The privilege numbers people-app's /user-info sends
// (backend/modules/authorization/constants.bal).
const EMPLOYEE = 987;
const EMPLOYEE_VIEW = 989;
const RESIGNATION = 985;
const QR_EXPORT = 983;
const SERVICE_DESK = 991;
const LEAD = 993;
const ADMIN = 999;
const RECRUITMENT = 981;

const caps = (privileges: number[]) => [...capabilitiesFromPrivileges(privileges)].sort();

describe("capabilitiesFromPrivileges", () => {
  it("gives everyone the employee capability, even before privileges arrive", () => {
    expect(caps([])).toEqual(["employee"]);
    expect([...capabilitiesFromPrivileges(undefined)]).toEqual(["employee"]);
  });

  it.each([
    [EMPLOYEE_VIEW, "employeeView"],
    [RESIGNATION, "resignation"],
    [QR_EXPORT, "qrExport"],
    [SERVICE_DESK, "serviceDesk"],
    [LEAD, "lead"],
    [ADMIN, "admin"],
    [RECRUITMENT, "recruitment"],
  ])("reads privilege %i as %s, and nothing more", (privilege, capability) => {
    expect(caps([EMPLOYEE, privilege])).toEqual(["employee", capability].sort());
  });

  it("holds several at once", () => {
    expect(caps([EMPLOYEE, EMPLOYEE_VIEW, RESIGNATION, LEAD])).toEqual(
      ["employee", "employeeView", "lead", "resignation"].sort(),
    );
  });

  it("ignores a privilege it does not know", () => {
    expect(caps([EMPLOYEE, 123])).toEqual(["employee"]);
  });
});
