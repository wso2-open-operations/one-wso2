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

import { Link } from "react-router";
import { Alert, Box, Button, CardActionArea, Skeleton, Typography } from "@wso2/oxygen-ui";
import { FlightScene, type Accent, type Scene } from "../flight/art";
import { riseIn } from "../flight/motion";
import FallbackImage from "./FallbackImage";
import { useOpenContent } from "../api/useContentActions";
import { useProducts } from "../api/useFlightDeckPages";
import { flightDeckPagePath } from "../flightDeckPaths";
import { pictureOfValue } from "../util/contentPicture";
import { useBalancedRow } from "../util/useBalancedRow";

const LOOKS: { scene: Scene; accent: Accent }[] = [
  { scene: "launch", accent: "orange" },
  { scene: "hud", accent: "indigo" },
  { scene: "break", accent: "teal" },
  { scene: "deck", accent: "sky" },
  { scene: "radar", accent: "violet" },
];

export default function ProductsSection() {
  const { products, isError, refetch } = useProducts();
  const { attach: rowRef, sx: rowSx } = useBalancedRow(products?.length ?? 5, 200, 340, 16);
  const openLink = useOpenContent("library");
  return (
    <Box component="section" aria-labelledby="lib-products" sx={{ mb: 5 }}>
      <Box sx={{ mb: "18px" }}>
        <Typography id="lib-products" component="h2" sx={{ m: 0, display: "flex", alignItems: "center", gap: "14px", fontSize: 26, fontWeight: 600, letterSpacing: "-0.4px" }}>
          <Box component="span" aria-hidden sx={{ width: 4, height: 24, bgcolor: "var(--fd-accent)" }} />
          Products
        </Typography>
      </Box>
      {isError ? (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void refetch()}>Retry</Button>}>Couldn&apos;t load the products.</Alert>
      ) : !products ? (
        <Box ref={rowRef} aria-busy="true" aria-label="Loading products" sx={{ ...rowSx, justifyContent: "flex-start" }}>
          {[0, 1, 2, 3, 4].map((k) => <Skeleton key={k} variant="rectangular" height={250} sx={{ borderRadius: "18px" }} />)}
        </Box>
      ) : products.length === 0 ? (
        <Typography variant="body2" color="text.secondary">No products found under Flight Deck&apos;s Products page.</Typography>
      ) : (
        <Box ref={rowRef} role="list" aria-label="Products" sx={{ ...rowSx, justifyContent: "flex-start" }}>
          {products.map((p, n) => {
            const look = LOOKS[n % LOOKS.length];
            // The admin's choice for this page, else a picture picked by its place in the list.
            const picture = pictureOfValue(p.picture);
            const body = (
              <>
                <Box sx={{ position: "relative", height: 180, overflow: "hidden" }}>
                  {picture.kind === "image" ? (
                    <FallbackImage src={picture.url} fallback={<FlightScene scene={look.scene} accent={look.accent} pick={p.key} />} />
                  ) : picture.kind === "scene" ? (
                    <FlightScene scene={picture.scene} pick={p.key} />
                  ) : (
                    <FlightScene scene={look.scene} accent={look.accent} pick={p.key} />
                  )}
                </Box>
                <Typography sx={{ p: "16px 18px", fontSize: 16, fontWeight: 600, lineHeight: 1.3, overflowWrap: "anywhere", textAlign: "left" }}>{p.label}</Typography>
              </>
            );
            return (
              <Box key={p.key} role="listitem">
                <Box sx={{ height: "100%", borderRadius: "18px", overflow: "hidden", bgcolor: "var(--fd-panel)", border: "1px solid var(--fd-line)", color: "var(--fd-ink)", boxShadow: "var(--fd-shadow)", transition: "transform .22s cubic-bezier(.4,0,.2,1)", "&:hover": { transform: "translateY(-3px)" }, ...riseIn(n) }}>
                  {p.kind === "page" ? (
                    <CardActionArea component={Link} to={flightDeckPagePath(p.path)} aria-label={p.label} sx={{ height: "100%" }}>{body}</CardActionArea>
                  ) : (
                    <CardActionArea onClick={() => openLink(p.content)} aria-label={`${p.label} (opens in a new tab)`} sx={{ height: "100%" }}>{body}</CardActionArea>
                  )}
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}
