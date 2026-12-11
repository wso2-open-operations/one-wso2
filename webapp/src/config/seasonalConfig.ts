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

// Seasonal effects, such as the December snowfall.
//
// One config key, `ONE_WSO2_SEASONAL_EFFECTS`, switches all of them for a
// deployment:
//
//   on            — each effect shows during its own dates (snow: 1 to 31
//                   December, see snowSeason.ts).
//   off (default) — none of them ever shows.
//
// Off by default like every other on/off key in config.js, so a deployment that
// says nothing looks exactly as it did before, and turning an effect on is a
// deliberate config change rather than a side effect of shipping the code.

function resolveSeasonalEffects(): boolean {
  const configured = window.config?.ONE_WSO2_SEASONAL_EFFECTS;
  if (configured === undefined) return false;
  if (typeof configured !== "boolean") {
    // A loose check would read the string "false" as truthy and switch effects
    // on for someone trying to switch them off. config.js is hand-edited per
    // deployment, so this is a realistic mistake rather than a theoretical one.
    console.warn(
      `[seasonal] ONE_WSO2_SEASONAL_EFFECTS must be a boolean, got ${typeof configured}. ` +
        `Treating it as false (no seasonal effects).`,
    );
    return false;
  }
  return configured;
}

/** Whether this deployment shows seasonal effects at all. Read once, at load. */
export const seasonalEffectsEnabled: boolean = resolveSeasonalEffects();
