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
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { usePageSections, useRoutes } from "../api/useFlightDeckPages";
import { useTags } from "../api/useLibrary";
import type { AdminContentRow } from "../api/flightDeckTypes";
import { FlightScene, SCENE_NAME, SCENES } from "../flight/art";
import { sceneOfValue, sceneValue } from "../util/contentPicture";
import { flattenRoutes } from "../util/routeTree";
import { BLANK_FORM, CONTENT_TYPES, createPayload, formFromRow, LINK_KINDS, needsTranscript, TILE, TITLE_MAX_LENGTH, updatePayload, validateForm, type ContentForm } from "./contentForm";
import RichNoteField from "./RichNoteField";
import { sectionLabels } from "./sectionAdmin";
import TagsField from "./TagsField";
import { serverReason } from "./serverReason";
import { useCreateContent, useTranscriptLink, useUpdateContent } from "./useAdminContent";

const transcriptHelp = (type: string) =>
  type === "external" ? "A Google Doc with the video's transcript. Used only so Smart Search can find the video; never shown to anyone." : "A Google Doc describing this material. Used only so Smart Search can find it; never shown to anyone.";

type ContentEditorProps = { row: AdminContentRow | null; open: boolean; onClose: () => void; onDone: (message: string) => void; /** For a new content that goes to one fixed place (Essentials): no page or section is asked for. */ fixedSection?: { id: number; label: string } };

/** Every opening, and every other content, starts from a fresh form: nothing typed for one is ever sent for another. */
export default function ContentEditorDialog(props: ContentEditorProps) {
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(props.open);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setSession((n) => n + 1);
  }
  return <ContentEditorSession key={`${props.row?.contentId ?? "new"}-${session}`} {...props} />;
}

function ContentEditorSession({ row, open, onClose, onDone, fixedSection }: ContentEditorProps) {
  const mode = row ? "edit" : "add";
  const isTile = row?.contentType === "route_content";
  const [form, setForm] = useState<ContentForm>(() => (row ? formFromRow(row) : fixedSection ? { ...BLANK_FORM, where: String(fixedSection.id) } : BLANK_FORM));
  const placed = mode === "add" && Boolean(fixedSection);
  // The stand-in document arrives after the dialog opens; what was typed over it is kept apart until then.
  const [typedTranscript, setTypedTranscript] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // A new tag is made as soon as it is chosen; saving waits until it is in the selection.
  const [tagPending, setTagPending] = useState(false);

  const routes = useRoutes();
  const pages = flattenRoutes(routes.data);
  const sections = usePageSections(mode === "add" && form.pagePath ? form.pagePath : null);
  const sectionChoices = (sections.data ?? []).filter((s) => s.sectionType !== "image");
  const sectionNames = sectionLabels(sectionChoices);
  const tags = useTags();
  const create = useCreateContent();
  const update = useUpdateContent();
  const transcript = useTranscriptLink(row?.contentId ?? null, open && mode === "edit" && !isTile && needsTranscript(form.contentType, form.contentSubtype));

  const transcriptApplies = !isTile && needsTranscript(form.contentType, form.contentSubtype) && !(mode === "edit" && transcript.data === null);
  const fetchedTranscript = transcript.data ?? "";
  const effective: ContentForm = { ...form, transcriptLink: typedTranscript ?? fetchedTranscript };
  const unchanged = mode === "edit" && row ? { contentLink: row.contentLink ?? "", transcriptLink: fetchedTranscript } : undefined;
  const errors = showErrors ? validateForm(effective, mode, isTile || effective.where === TILE, placed, unchanged) : {};
  const page = pages.find((p) => p.path === form.pagePath);
  const tile = mode === "add" && !placed && form.where === TILE;
  const change = row ? updatePayload(row, fetchedTranscript, effective) : null;
  const waiting = mode === "edit" && transcriptApplies && (transcript.isPending || transcript.isError);
  const busy = create.isPending || update.isPending || tagPending;
  const canSave = !busy && !waiting && (mode === "add" || change !== null);

  const set = (patch: Partial<ContentForm>) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    if (tagPending) return;
    setShowErrors(true);
    setProblem(null);
    if (Object.keys(validateForm(effective, mode, isTile || tile, placed, unchanged)).length > 0) return;
    try {
      if (mode === "add") {
        await create.mutateAsync(createPayload(effective, { routeId: page?.routeId ?? null }));
        onDone(fixedSection ? `Added to ${fixedSection.label}.` : "Content added.");
      } else if (row && change) {
        await update.mutateAsync({ contentId: row.contentId, payload: change });
        onDone("Changes saved.");
      }
      onClose();
    } catch (error) {
      // The backend refuses a link that is already in the place it was meant for, with a bare "conflict": say so, in that place's words.
      const alreadyThere = fixedSection ? `That link is already in ${fixedSection.label}.` : tile ? "That link is already a tile on this page." : "That link is already in this section.";
      setProblem(serverReason(error, mode === "add" ? "Couldn't add the content. Try again." : "Couldn't save the changes. Try again.", mode === "add" ? { 409: alreadyThere } : {}));
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{mode === "add" ? (fixedSection ? `Add to ${fixedSection.label}` : "Add content") : "Edit content"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          {placed && fixedSection && <Typography variant="body2" color="text.secondary">It will appear in {fixedSection.label} for everyone.</Typography>}
          {mode === "add" && !placed && (
            <>
              <Autocomplete
                size="small"
                options={pages}
                value={pages.find((p) => p.path === form.pagePath) ?? null}
                disabled={routes.isPending}
                getOptionLabel={(o) => o.label}
                isOptionEqualToValue={(a, b) => a.path === b.path}
                filterOptions={(all, { inputValue }) => {
                  const words = inputValue.toLowerCase().split(/\s+/).filter(Boolean);
                  return all.filter((o) => words.every((w) => o.label.toLowerCase().includes(w)));
                }}
                noOptionsText="No page matches that."
                onChange={(_, option) => set({ pagePath: option?.path ?? "", where: "" })}
                renderInput={(params) => <TextField {...params} label="Page" placeholder="Type to search, or choose" error={Boolean(errors.where) && !form.pagePath} />}
              />
              <TextField
                select
                size="small"
                label="Section"
                value={form.where}
                onChange={(e) => set({ where: e.target.value })}
                disabled={!form.pagePath || sections.isPending}
                error={Boolean(errors.where)}
                helperText={errors.where ?? (form.pagePath && sections.isError ? "Couldn't load this page's sections." : undefined)}
                slotProps={{ inputLabel: { shrink: true } }}
                SelectProps={{ displayEmpty: true }}
              >
                <MenuItem value="">Choose a section, or the page itself</MenuItem>
                {sectionChoices.map((s) => <MenuItem key={s.sectionId} value={String(s.sectionId)}>{sectionNames.get(s.sectionId)}</MenuItem>)}
                <MenuItem value={TILE}>A tile on the page itself</MenuItem>
              </TextField>
            </>
          )}
          {mode === "edit" && row && (
            <Typography variant="body2" color="text.secondary">
              {[row.pageName, row.sectionTitle].filter(Boolean).join(" › ") || "Not placed on a page"}
            </Typography>
          )}
          <TextField size="small" label="Title" value={form.description} onChange={(e) => set({ description: e.target.value })} error={Boolean(errors.description)} helperText={errors.description} slotProps={{ htmlInput: { maxLength: TITLE_MAX_LENGTH + 20 } }} required />
          <TextField size="small" label="Link" value={form.contentLink} onChange={(e) => set({ contentLink: e.target.value })} error={Boolean(errors.contentLink)} helperText={errors.contentLink} placeholder="https://" required />
          {!isTile && !tile && (
            <>
              <Stack direction="row" spacing={2}>
                <TextField select size="small" label="Type" value={form.contentType} onChange={(e) => set({ contentType: e.target.value })} fullWidth>
                  {CONTENT_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
                </TextField>
                {form.contentType === "external" && (
                  <TextField select size="small" label="Kind of link" value={form.contentSubtype} onChange={(e) => set({ contentSubtype: e.target.value })} fullWidth>
                    {LINK_KINDS.map((k) => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}
                  </TextField>
                )}
              </Stack>
              {transcriptApplies && (
                <TextField
                  size="small"
                  label={form.contentType === "external" ? "Video transcript (Google Doc)" : "Material info link (Google Doc)"}
                  value={typedTranscript ?? fetchedTranscript}
                  onChange={(e) => setTypedTranscript(e.target.value)}
                  error={Boolean(errors.transcriptLink)}
                  helperText={errors.transcriptLink ?? (transcript.isPending && mode === "edit" ? "Loading…" : transcript.isError ? "Couldn't load the current one." : transcriptHelp(form.contentType))}
                  placeholder="https://docs.google.com/…"
                  disabled={mode === "edit" && transcript.isPending}
                />
              )}
              <PicturePicker value={form.thumbnail} error={errors.thumbnail} onChange={(thumbnail) => set({ thumbnail })} />
              <RichNoteField label="Note (optional)" value={form.noteHtml} onChange={(noteHtml) => set({ noteHtml })} helperText="Shown with the content when it is opened. Select words to format them." />
              <TagsField value={form.tags} existing={(tags.data ?? []).map((t) => t.tagName)} onChange={(next) => set({ tags: next })} onPending={setTagPending} />
              <FormControlLabel
                control={<Checkbox checked={form.reused} onChange={(e) => set({ reused: e.target.checked })} />}
                label={<Box component="span">Reused content<Typography variant="caption" color="text.secondary" component="span" sx={{ display: "block" }}>Tick this for a second copy of a content that is already somewhere else, so What&apos;s new and Trending count it once. It is not listed in the Content tab.</Typography></Box>}
                sx={{ alignItems: "flex-start" }}
              />
            </>
          )}
          {mode === "edit" && (
            <FormControlLabel control={<Checkbox checked={form.verify} onChange={(e) => set({ verify: e.target.checked })} />} label="Mark as verified: I checked it is still right" />
          )}
          {mode === "edit" && transcriptApplies && transcript.isError && (
            <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void transcript.refetch()}>Retry</Button>}>Couldn&apos;t load the current stand-in document, so this can&apos;t be saved yet.</Alert>
          )}
          {problem && <Alert severity="error">{problem}</Alert>}
          {mode === "edit" && change === null && !problem && <Box component="span" sx={{ typography: "caption", color: "text.secondary" }}>Nothing has changed yet.</Box>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => void save()} disabled={!canSave}>{tagPending ? "Adding the tag…" : busy ? "Saving…" : mode === "add" ? "Add content" : "Save changes"}</Button>
      </DialogActions>
    </Dialog>
  );
}

type PictureMode = "auto" | "scene" | "link";

const modeOf = (value: string): PictureMode => (value.trim() === "" ? "auto" : sceneOfValue(value) ? "scene" : "link");

function PicturePicker({ value, error, onChange }: { value: string; error?: string; onChange: (value: string) => void }) {
  const [mode, setMode] = useState<PictureMode>(() => modeOf(value));
  const chosen = sceneOfValue(value);
  const choose = (next: PictureMode | null) => {
    if (!next || next === mode) return;
    setMode(next);
    onChange(next === "scene" ? sceneValue(SCENES[0]) : "");
  };
  return (
    <Box>
      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.75 }}>Picture</Typography>
      <ToggleButtonGroup exclusive size="small" value={mode} onChange={(_, next: PictureMode | null) => choose(next)} aria-label="Where the picture comes from">
        <ToggleButton value="auto">Automatic</ToggleButton>
        <ToggleButton value="scene">Flight picture</ToggleButton>
        <ToggleButton value="link">Picture address</ToggleButton>
      </ToggleButtonGroup>
      {mode === "auto" && <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>Shows the material itself when it can be shown (Slides, Sheets, Docs, Drive files, YouTube). Anything else gets a flight picture.</Typography>}
      {mode === "scene" && (
        <Box role="radiogroup" aria-label="Flight picture" sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 1, mt: 1 }}>
          {SCENES.map((name) => (
            <Box
              key={name}
              component="button"
              type="button"
              role="radio"
              aria-checked={chosen === name}
              aria-label={SCENE_NAME[name]}
              onClick={() => onChange(sceneValue(name))}
              sx={{ position: "relative", height: 56, p: 0, overflow: "hidden", cursor: "pointer", bgcolor: "transparent", borderRadius: 1.5, border: "3px solid", borderColor: chosen === name ? "primary.main" : "divider", "&:hover": { borderColor: chosen === name ? "primary.main" : "text.secondary" } }}
            >
              <FlightScene scene={name} />
            </Box>
          ))}
        </Box>
      )}
      {mode === "link" && <TextField size="small" fullWidth label="Picture address" value={value} onChange={(e) => onChange(e.target.value)} error={Boolean(error)} helperText={error ?? "Leave empty to use Automatic."} placeholder="https://" sx={{ mt: 1 }} />}
    </Box>
  );
}
