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

import type { HiringCountry } from "../api/peopleOpsTypes";

// "Sri Lanka (LK)": the hiring location's name with the country code the ATS uses.
// Just the code when the country isn't a hiring location, before the countries
// have loaded, or when the location is named by its code (the US, UK and UAE are).
export function countryLabel(code: string, countries: readonly HiringCountry[] | undefined): string {
  return namedCountry(code, countries?.find((c) => c.code === code)?.name);
}

// The same label from a name already known, such as a new joiner's offerCountryName.
export function namedCountry(code: string, name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed && trimmed.toLowerCase() !== code.toLowerCase() ? `${trimmed} (${code})` : code;
}
