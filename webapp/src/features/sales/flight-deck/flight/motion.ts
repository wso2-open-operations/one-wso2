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


import { keyframes } from "@wso2/oxygen-ui";

const REDUCED = "@media (prefers-reduced-motion: reduce)";

const rise = keyframes`
  from { opacity: 0; transform: translateY(8px); }
  to   { opacity: 1; transform: none; }
`;

export function riseIn(index = 0) {
  return {
    // Backwards, not both: the last frame must not be held, or it would override a hover lift on the same element.
    animation: `${rise} 420ms cubic-bezier(.2,.7,.2,1) backwards`,
    animationDelay: `${Math.min(index, 10) * 60}ms`,
    [REDUCED]: { animation: "none" },
  } as const;
}
