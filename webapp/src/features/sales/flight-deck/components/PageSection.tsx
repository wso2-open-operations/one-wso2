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

import { useState } from "react";
import { Alert, Box, Button, Card, CardActionArea, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { ExternalLinkIcon } from "@wso2/oxygen-ui-icons-react";
import { useContentActions } from "../api/useContentActions";
import { usePinnedIds } from "../api/useFlightDeckHome";
import { useSectionContents } from "../api/useFlightDeckPages";
import type { FlightDeckContent, FlightDeckSection } from "../api/flightDeckTypes";
import { validCrop } from "../util/cropImage";
import { cssOf } from "../util/pageStyle";
import { RichOrPlain } from "./RichHtml";
import SectionAdminRow, { type SectionAdmin } from "../admin/SectionAdminRow";
import { useBalancedRow } from "../util/useBalancedRow";
import ContentCard from "./ContentCard";

const httpsOrNull = (value: string | undefined): string | null => {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
};

function ImageSection({ section, admin }: { section: FlightDeckSection; admin?: SectionAdmin }) {
  // The picture that failed to load, so a replacement picture is tried instead of staying hidden.
  const [failedImage, setFailedImage] = useState<string | null>(null);
  // The picture's own size, known once it has loaded: a crop is in the picture's pixels, so it is drawn from that.
  const [loaded, setLoaded] = useState<{ src: string; w: number; h: number } | null>(null);
  const original = httpsOrNull(section.imageUrl);
  const link = httpsOrNull(section.redirectUrl);
  const shown = original && failedImage !== original ? original : null;
  const natural = shown && loaded && loaded.src === shown ? loaded : null;
  const wanted = section.customSectionTheme?.cropSizing;
  const cropShape = wanted && wanted.width > 0 && wanted.height > 0 ? wanted : null;
  // The cropped part is cut with the page's own layout, not drawn off screen, so it is the same for any picture host, keeps
  // transparency, and is exactly the frame the admin saw. A crop that does not fit the picture is ignored, and the picture shows whole.
  const usable = natural !== null && natural.w > 0 && natural.h > 0;
  const crop = cropShape && (!natural || (usable && validCrop(cropShape, natural.w, natural.h))) ? cropShape : null;
  const picture = shown && (
    <Box
      component="img"
      src={shown}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onLoad={(e) => setLoaded({ src: shown, w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
      onError={() => setFailedImage(shown)}
      style={crop ? { position: "absolute", maxWidth: "none", visibility: natural ? "visible" : "hidden", width: natural ? `${(natural.w / crop.width) * 100}%` : "100%", left: `${(-crop.x / crop.width) * 100}%`, top: `${(-crop.y / crop.height) * 100}%` } : undefined}
      sx={crop ? undefined : { display: "block", width: "100%", height: "auto", maxHeight: "70vh", objectFit: "contain" }}
    />
  );
  // The banner has its height from the start (the crop's shape), or from the picture once it has loaded: it never collapses and then jumps.
  const body = (
    <Box sx={{ position: "relative", minHeight: shown && (crop || natural) ? undefined : 160, display: "flex", alignItems: "flex-end", justifyContent: "center", bgcolor: "action.hover" }}>
      {crop ? (
        <Box sx={{ position: "relative", flex: "0 0 auto", overflow: "hidden", width: `min(100%, calc(70vh * ${crop.width / crop.height}))`, aspectRatio: `${crop.width} / ${crop.height}` }}>{picture}</Box>
      ) : picture}
      <Box sx={{ position: shown ? "absolute" : "relative", left: 0, right: 0, bottom: 0, width: "100%", p: 2, background: "linear-gradient(0deg, rgba(7,13,28,.85), rgba(7,13,28,0))", color: "#fff" }}>
        <Typography component="div" role="heading" aria-level={2} sx={{ fontSize: 22, fontWeight: 800, overflowWrap: "anywhere" }} style={cssOf(section.customSectionTheme?.title)}><RichOrPlain info={section.customSectionTheme?.title} text={section.title} noLinks={Boolean(link)} /></Typography>
        {section.description && <Typography variant="body2" component="div" sx={{ opacity: 0.85, overflowWrap: "anywhere" }} style={cssOf(section.customSectionTheme?.description)}><RichOrPlain info={section.customSectionTheme?.description} text={section.description} noLinks={Boolean(link)} /></Typography>}
      </Box>
    </Box>
  );
  return (
    <Box component="section" aria-label={section.title} sx={{ mb: 5 }}>
      {admin && <SectionAdminRow section={section} admin={admin} />}
      <Card variant="outlined">
        {link ? <CardActionArea component="a" href={link} target="_blank" rel="noopener noreferrer" aria-label={`${section.title} (opens in a new tab)`}>{body}</CardActionArea> : body}
      </Card>
    </Box>
  );
}

function ContentSection({ section, onOpen, onProblem, admin }: { section: FlightDeckSection; onOpen: (item: FlightDeckContent) => void; onProblem: (message: string) => void; admin?: SectionAdmin }) {
  const contents = useSectionContents(section.sectionId);
  const pinned = usePinnedIds();
  const { togglePin, toggleLike } = useContentActions(onProblem);
  const pinnedIds = new Set(pinned.data ?? []);
  const seen = new Set<number>();
  const items = (contents.data?.pages ?? []).flatMap((p) => p.items).filter((c) => !seen.has(c.contentId) && seen.add(c.contentId));
  const { attach: rowRef, sx: rowSx } = useBalancedRow(contents.isPending ? 4 : items.length, 300, 300, 20, "start", false);
  const id = `page-section-${section.sectionId}`;
  const related = httpsOrNull(section.redirectUrl);

  return (
    <Box component="section" aria-labelledby={id} sx={{ mb: 5 }}>
      <Box sx={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 1, flexWrap: "wrap", mb: "20px" }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography id={id} component="div" role="heading" aria-level={2} sx={{ m: 0, display: "flex", alignItems: "center", gap: "14px", fontSize: 26, fontWeight: 600, letterSpacing: "-0.4px", overflowWrap: "anywhere", "&::before": { content: '""', flex: "none", width: 4, height: 24, bgcolor: "var(--fd-accent)" } }} style={cssOf(section.customSectionTheme?.title)}><RichOrPlain info={section.customSectionTheme?.title} text={section.title} /></Typography>
          {section.description && <Typography variant="body2" component="div" color="text.secondary" sx={{ mt: 0.5, ml: "18px", overflowWrap: "anywhere" }} style={cssOf(section.customSectionTheme?.description)}><RichOrPlain info={section.customSectionTheme?.description} text={section.description} /></Typography>}
        </Box>
        {related && <Button component="a" href={related} target="_blank" rel="noopener noreferrer" size="small" endIcon={<ExternalLinkIcon size={14} />} aria-label={`View related contents of ${section.title} (opens in a new tab)`} sx={{ flexShrink: 0 }}>View related contents</Button>}
      </Box>
      {admin && <SectionAdminRow section={section} admin={admin} />}
      {contents.isError && items.length === 0 ? (
        <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void contents.refetch()}>Retry</Button>}>Couldn&apos;t load {section.title}.</Alert>
      ) : contents.isPending ? (
        <Box aria-busy="true" ref={rowRef} aria-label={`Loading ${section.title}`} sx={rowSx}>
          {[0, 1, 2, 3].map((k) => <Skeleton key={k} variant="rectangular" height={310} sx={{ borderRadius: "18px" }} />)}
        </Box>
      ) : items.length === 0 ? (
        <Typography variant="body2" color="text.secondary">Nothing here yet.</Typography>
      ) : (
        <>
          <Box ref={rowRef} role="list" aria-label={section.title} sx={rowSx}>
            {items.map((item, k) => (
              <Box key={item.contentId} role="listitem">
                <ContentCard deck item={item} index={k % 12} pinned={pinnedIds.has(item.contentId)} onOpen={onOpen} onTogglePin={togglePin} onToggleLike={toggleLike} />
              </Box>
            ))}
          </Box>
          {contents.isError && (
            <Alert severity="warning" sx={{ mt: 2 }} action={<Button color="inherit" size="small" onClick={() => void (contents.isFetchNextPageError ? contents.fetchNextPage() : contents.refetch())}>Retry</Button>}>{contents.isFetchNextPageError ? "Couldn't load more." : "Couldn't refresh this list."}</Alert>
          )}
          {contents.hasNextPage && (
            <Stack sx={{ alignItems: "center", mt: 3 }}>
              <Button variant="outlined" disabled={contents.isFetchingNextPage} onClick={() => void contents.fetchNextPage()}>{contents.isFetchingNextPage ? "Loading…" : "See more"}</Button>
            </Stack>
          )}
        </>
      )}
    </Box>
  );
}

/** `admin` is given only to an admin, who then sees what they can do to the section. */
export default function PageSection(props: { section: FlightDeckSection; onOpen: (item: FlightDeckContent) => void; onProblem: (message: string) => void; admin?: SectionAdmin }) {
  return props.section.sectionType === "image" ? <ImageSection section={props.section} admin={props.admin} /> : <ContentSection {...props} />;
}
