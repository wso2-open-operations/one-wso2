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


import { useState } from "react";
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from "@wso2/oxygen-ui";
import { useRoutes } from "../api/useFlightDeckPages";
import { BANNER_LABEL_MAX, BANNER_TAG_MAX, BANNER_TEXT_MAX, BANNER_URL_MAX, HIDDEN_CHARACTERS, isBannerAddress, type BannerKind, type CardMaterial, type HomeBanner } from "../layout/homeLayout";
import MaterialPicker from "./MaterialPicker";
import PagePicker from "./PagePicker";

const KINDS: { value: BannerKind; label: string }[] = [
  { value: "page", label: "A page of Flight Deck" },
  { value: "material", label: "A piece of content" },
  { value: "external", label: "A web address" },
];

/** The words of a banner are one line of plain text: a run of spaces or line breaks becomes one space, and hidden characters are dropped. */
const oneLine = (words: string): string => words.replace(/\s+/g, " ").replace(new RegExp(HIDDEN_CHARACTERS.source, "gu"), "");

/** Edits the banner above the Home hero text; Done hands back the whole banner. */
export default function BannerEditorDialog({ banner, onClose, onSave }: { banner: HomeBanner | undefined; onClose: () => void; onSave: (banner: HomeBanner) => void }) {
  const routes = useRoutes();
  const [kind, setKind] = useState<BannerKind>(banner?.kind ?? "page");
  const [tag, setTag] = useState(banner?.tag ?? "");
  const [text, setText] = useState(banner?.text ?? "");
  const [linkLabel, setLinkLabel] = useState(banner?.linkLabel ?? "");
  const [pagePath, setPagePath] = useState(banner?.pagePath ?? "");
  const [material, setMaterial] = useState<CardMaterial | undefined>(banner?.material);
  const [url, setUrl] = useState(banner?.url ?? "");
  const [showErrors, setShowErrors] = useState(false);

  const textError = showErrors && !text.trim() ? "Write the message." : undefined;
  const urlError = showErrors && kind === "external" && !isBannerAddress(url.trim()) ? "Use a full address that starts with https://" : undefined;
  const pageError = showErrors && kind === "page" && !pagePath ? "Choose the page this opens." : undefined;
  const materialError = showErrors && kind === "material" && !material ? "Choose the content this opens." : undefined;

  const save = () => {
    setShowErrors(true);
    if (!text.trim() || (kind === "page" && !pagePath) || (kind === "material" && !material) || (kind === "external" && !isBannerAddress(url.trim()))) return;
    const next: HomeBanner = { visible: banner?.visible ?? true, text: text.trim(), kind };
    if (tag.trim()) next.tag = tag.trim();
    if (linkLabel.trim()) next.linkLabel = linkLabel.trim();
    if (kind === "page") next.pagePath = pagePath;
    else if (kind === "material" && material) next.material = material;
    else next.url = url.trim();
    // Still the same target, so still gone or hidden: keep saying so, or the draft would differ from what is published for no reason.
    const sameTarget = banner?.kind === kind && (kind === "page" ? banner.pagePath === pagePath : kind === "material" ? banner.material?.contentId === material?.contentId : banner.url === next.url);
    if (banner?.available === false && sameTarget) next.available = false;
    onSave(next);
    onClose();
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{banner ? "Edit the banner" : "Add a banner"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <Stack direction="row" spacing={2}>
            <TextField size="small" label="Tag" value={tag} onChange={(e) => setTag(oneLine(e.target.value).slice(0, BANNER_TAG_MAX))} placeholder="New" helperText={`Optional · ${tag.length}/${BANNER_TAG_MAX}`} sx={{ width: 160 }} />
            <TextField size="small" fullWidth label="Message" value={text} onChange={(e) => setText(oneLine(e.target.value).slice(0, BANNER_TEXT_MAX))} multiline minRows={2} maxRows={3} error={Boolean(textError)} helperText={textError ?? `${text.length}/${BANNER_TEXT_MAX} · shown in up to two lines`} />
          </Stack>
          <Stack direction="row" spacing={2}>
            <TextField size="small" fullWidth label="Link words" value={linkLabel} onChange={(e) => setLinkLabel(oneLine(e.target.value).slice(0, BANNER_LABEL_MAX))} placeholder="Learn more" />
            <TextField select size="small" fullWidth label="The link opens" value={kind} onChange={(e) => setKind(e.target.value as BannerKind)}>
              {KINDS.map((k) => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}
            </TextField>
          </Stack>
          {kind === "page" && (
            <PagePicker tree={routes.data} value={pagePath} onChange={setPagePath} loading={routes.isPending} failed={routes.isError && !routes.data} onRetry={() => void routes.refetch()} error={pageError} help="Opens in a new tab." />
          )}
          {kind === "material" && <MaterialPicker value={material} onChange={setMaterial} error={materialError} />}
          {kind === "external" && (
            <TextField size="small" fullWidth label="Web address" value={url} onChange={(e) => setUrl(e.target.value.slice(0, BANNER_URL_MAX))} placeholder="https://example.com/news" error={Boolean(urlError)} helperText={urlError ?? "Opens in a new tab."} />
          )}
          <Box><Typography variant="caption" color="text.secondary">The banner sits above &ldquo;AI Wingman on standby&rdquo; on Home.</Typography></Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save}>Done</Button>
      </DialogActions>
    </Dialog>
  );
}
