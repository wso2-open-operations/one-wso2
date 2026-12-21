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


import { Box } from "@wso2/oxygen-ui";
import { flightDeckPagePath } from "../flightDeckPaths";
import { FD } from "../flight/palette";
import type { HomeBanner } from "../layout/homeLayout";

const FONT = "'Sora Variable', Sora, Inter, Arial, sans-serif";

/** Where the banner's link goes: a page inside Flight Deck, a content's own link, or the web address the admin typed. */
function bannerHref(banner: HomeBanner): string | undefined {
  if (banner.kind === "page") return banner.pagePath ? flightDeckPagePath(banner.pagePath) : undefined;
  if (banner.kind === "material") return banner.material?.link;
  return banner.url;
}

/** The banner above the hero text: a small tag, a message of up to two lines, and one link that opens in a new tab. Shown only when it is on and what it opens still exists. */
export default function HeroBanner({ banner }: { banner: HomeBanner }) {
  const href = bannerHref(banner);
  if (!banner.visible || banner.available === false || !href) return null;
  return (
    <Box sx={{ alignSelf: "flex-start", maxWidth: "100%", boxSizing: "border-box", display: "flex", alignItems: "center", columnGap: 2, rowGap: 1, flexWrap: "wrap", mb: { xs: 2, md: 3 }, py: 1.25, pl: 1.5, pr: 2.5, borderRadius: "18px", bgcolor: "rgba(5,10,28,0.72)", border: "1.5px solid", borderColor: FD.heroAccent, boxShadow: "0 0 0 4px rgba(255,115,0,0.12), 0 8px 24px rgba(0,0,0,0.35)", fontFamily: FONT }}>
      {banner.tag && (
        <Box component="span" sx={{ flex: "none", px: 1.5, py: "5px", borderRadius: "6px", bgcolor: "rgba(169,194,255,0.16)", border: "1px solid rgba(169,194,255,0.5)", color: "#A9C2FF", fontSize: 13, fontWeight: 700, letterSpacing: "0.6px", lineHeight: 1.2 }}>{banner.tag}</Box>
      )}
      <Box component="span" sx={{ flex: "0 1 auto", minWidth: 0, maxWidth: 360, fontSize: 16, fontWeight: 600, lineHeight: 1.35, color: "#FFFFFF", overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{banner.text}</Box>
      <Box component="a" href={href} target="_blank" rel="noopener noreferrer" aria-label={`${banner.linkLabel ?? "Learn more"}: ${banner.text} (opens in a new tab)`} sx={{ flex: "0 1 auto", minWidth: 0, overflowWrap: "anywhere", color: FD.heroAccent, fontSize: 16, fontWeight: 700, textDecoration: "none", "&:hover, &:focus-visible": { textDecoration: "underline" } }}>
        {banner.linkLabel ?? "Learn more"} <span aria-hidden>→</span>
      </Box>
    </Box>
  );
}
