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

import type { JSX } from "react";
import { Box } from "@wso2/oxygen-ui";
import ChoreoLabsMark from "@components/top-bar/ChoreoLabsMark";
import { useFlightColors } from "../flight-deck/flight/palette";

/** Props the rail hands an icon: Sidebar.ItemIcon sets `size` (20) on whatever it wraps. */
export interface RailIconProps {
  size?: number | string;
}

// A product's own logo, drawn where the rail would otherwise put a line icon. The image is
// decorative: the row's label already names the product, so a screen reader hears it once.
function logoIcon(src: string, displayName: string) {
  const Logo = ({ size = 20 }: RailIconProps): JSX.Element => (
    <img src={src} alt="" width={size} height={size} style={{ display: "block", objectFit: "contain" }} />
  );
  Logo.displayName = displayName;
  return Logo;
}

/** Echo, the call-intelligence product (public/echo-logo.png). */
export const EchoLogoIcon = logoIcon("/echo-logo.png", "EchoLogoIcon");

/** QuickQuote, the quote tool: two interlocking Qs (public/quickquote-logo.svg). */
export const Cado2LogoIcon = logoIcon("/quickquote-logo.svg", "Cado2LogoIcon");

/**
 * The Choreo Labs mark, for Sales Pitstop's row while Flight Deck is off. Drawn in the rail's own text colour, so it matches the
 * other icons on every theme. It is decorative: the row's label already names the product.
 */
export function ChoreoLabsLogoIcon({ size = 20 }: RailIconProps): JSX.Element {
  return <Box component={ChoreoLabsMark} sx={{ height: size, display: "block" }} />;
}

/**
 * Flight Deck's own mark, drawn with the same colours as the mark at the top of every Flight Deck page: the top dot in the theme's main
 * colour, the other five blue on the default light theme and white on the default dark one (the text colour on other themes), so the two always match. It is decorative:
 * the row's label already names the product.
 */
export function SalesFlightDeckLogoIcon({ size = 20 }: RailIconProps): JSX.Element {
  const colors = useFlightColors();
  return (
    <svg width={size} height={size} viewBox="0 0 100 86" aria-hidden="true" focusable="false" style={{ display: "block" }}>
      <ellipse cx="50" cy="24" rx="14" ry="7.2" fill={colors.accent} />
      <ellipse cx="33" cy="43" rx="11.5" ry="6" fill={colors.mark} />
      <ellipse cx="67" cy="43" rx="11.5" ry="6" fill={colors.mark} />
      <ellipse cx="17" cy="62" rx="9" ry="4.8" fill={colors.mark} />
      <ellipse cx="83" cy="62" rx="9" ry="4.8" fill={colors.mark} />
      <ellipse cx="50" cy="58" rx="7" ry="3.8" fill={colors.mark} />
    </svg>
  );
}
