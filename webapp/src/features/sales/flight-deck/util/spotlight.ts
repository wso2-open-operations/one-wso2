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


import type { FlightDeckTestimonial } from "../api/flightDeckTypes";

/** The first letter of each word, up to `max` of them; an emoji counts as one letter. */
export function initialsOf(name: string, max = 3): string {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => Array.from(w)[0] ?? "")
    .slice(0, max)
    .join("")
    .toUpperCase();
}

export function siteOf(t: Pick<FlightDeckTestimonial, "websiteUrl">): string | null {
  try {
    const url = new URL(t.websiteUrl);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}
