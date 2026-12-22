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

import type { Theme } from "@wso2/oxygen-ui";

/**
 * Colours that follow the colour scheme in use, for `sx` callbacks.
 *
 * The themes use CSS variables, so `t.palette` alone always holds the light
 * scheme's colours: a `t.palette.*` value in `sx` stays light in dark mode.
 * `alpha()` cannot take a CSS variable, so tints use `color-mix` instead.
 */

/** The palette of the colour scheme in use. */
export const schemePalette = (t: Theme) => (t.vars ?? t).palette;

/** A colour at `percent` strength over what is behind it, in either scheme. */
export const tint = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;

/**
 * `percent`% of `color`, the rest the body text colour: a coloured label that
 * keeps small-text contrast (4.5:1) on paper in either scheme, where
 * `primary.main` alone can fall short in dark mode (55% passes every theme).
 */
export const textTint = (t: Theme, color: string, percent: number) =>
  `color-mix(in srgb, ${color} ${percent}%, ${schemePalette(t).text.primary})`;
