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
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { usePageSections, useRoutes } from "../api/useFlightDeckPages";
import { useTags } from "../api/useLibrary";
import type { AdminContentRow } from "../api/flightDeckTypes";
import { flattenRoutes } from "../util/routeTree";
import { BLANK_FORM, CONTENT_TYPES, createPayload, formFromRow, allowsOptionalTranscript, hasTranscriptField, LINK_KINDS, needsTranscript, TILE, TITLE_MAX_LENGTH, updatePayload, validateForm, type ContentForm } from "./contentForm";
import { matchLabels } from "./pageAdmin";
import PicturePicker from "./PicturePicker";
import RichNoteField from "./RichNoteField";
import { sectionLabels } from "./sectionAdmin";
import TagsField from "./TagsField";
import { serverReason } from "./serverReason";
import { useCreateContent, useTranscriptLink, useUpdateContent } from "./useAdminContent";

const transcriptLabel = (type: string, subtype: string) =>
  allowsOptionalTranscript(type, subtype) ? "Transcript link (Google Doc, optional)" : type === "external" ? "Video transcript (Google Doc)" : "Material info link (Google Doc)";

const transcriptHelp = (type: string, subtype: string) =>
  allowsOptionalTranscript(type, subtype)
    ? "Only if Smart Search can't read this web page, such as a private or internal site. A Google Doc with the page's text, used only for search and never shown to anyone."
    : type === "external" ? "A Google Doc with the video's transcript. Used only so Smart Search can find the video; never shown to anyone." : "A Google Doc describing this material. Used only so Smart Search can find it; never shown to anyone.";

type ContentEditorProps = { row: AdminContentRow | null; open: boolean; onClose: () => void; onDone: (message: string) => void; /** For a new content that goes to one fixed place (Essentials): no page or section is asked for. */ fixedSection?: { id: number; label: string }; /** For a new link tile on one fixed page: no page or section is asked for. */ fixedPage?: { path: string; label: string } };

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

function ContentEditorSession({ row, open, onClose, onDone, fixedSection, fixedPage }: ContentEditorProps) {
  const mode = row ? "edit" : "add";
  const isTile = row?.contentType === "route_content";
  const [form, setForm] = useState<ContentForm>(() => (row ? formFromRow(row) : fixedSection ? { ...BLANK_FORM, where: String(fixedSection.id) } : fixedPage ? { ...BLANK_FORM, pagePath: fixedPage.path, where: TILE } : BLANK_FORM));
  const placed = mode === "add" && Boolean(fixedSection || fixedPage);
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
  const transcript = useTranscriptLink(row?.contentId ?? null, open && mode === "edit" && !isTile && hasTranscriptField(form.contentType, form.contentSubtype));

  const transcriptApplies = !isTile && hasTranscriptField(form.contentType, form.contentSubtype) && !(mode === "edit" && transcript.data === null);
  // A transcript that belonged to a video, course or record is not carried over to a web page: it described something else.
  const savedKind = row ? formFromRow(row) : null;
  const carriedOver = savedKind !== null && needsTranscript(savedKind.contentType, savedKind.contentSubtype) && !needsTranscript(form.contentType, form.contentSubtype);
  // The other way round: a web page's stand-in document described that page, so a video, course or record starts with none and one is chosen for it.
  const startsFresh = savedKind !== null && !needsTranscript(savedKind.contentType, savedKind.contentSubtype) && needsTranscript(form.contentType, form.contentSubtype);
  const fetchedTranscript = carriedOver || startsFresh ? "" : (transcript.data ?? "");
  const effective: ContentForm = { ...form, transcriptLink: typedTranscript ?? fetchedTranscript };
  const unchanged = mode === "edit" && row ? { contentLink: row.contentLink ?? "", transcriptLink: fetchedTranscript, thumbnail: row.thumbnail ?? "" } : undefined;
  const errors = showErrors ? validateForm(effective, mode, isTile || effective.where === TILE, placed, unchanged) : {};
  const page = pages.find((p) => p.path === form.pagePath);
  const tile = mode === "add" && form.where === TILE;
  const basicChange = row ? updatePayload(row, fetchedTranscript, effective) : null;
  // A video's transcript is dropped on the way to a web page: said outright (or the one typed since), so it never depends on the backend noticing.
  const change = basicChange && carriedOver && hasTranscriptField(form.contentType, form.contentSubtype) ? { ...basicChange, transcriptLink: effective.transcriptLink.trim() } : basicChange;
  // Only the material that needs one waits for it: a web page can be saved without it, and then never sends it.
  const waiting = mode === "edit" && transcriptApplies && needsTranscript(form.contentType, form.contentSubtype) && !startsFresh && (transcript.isPending || transcript.isError);
  const linkChanged = form.contentLink.trim() !== (row?.contentLink ?? "").trim();
  // While the saved transcript of a web page is still loading, its link isn't changed: it may have one. If the load failed, the save goes ahead
  // and the server refuses a changed link when there is a transcript, in words the admin sees.
  const transcriptLoading = mode === "edit" && !isTile && allowsOptionalTranscript(form.contentType, form.contentSubtype) && savedKind !== null && !needsTranscript(savedKind.contentType, savedKind.contentSubtype)
    && transcript.isPending && effective.transcriptLink.trim() === "" && linkChanged;
  // Nothing typed yet for the new kind: the server would keep the web page's old document, so the admin has to choose one here.
  const needsPick = mode === "edit" && startsFresh && transcriptApplies && effective.transcriptLink.trim() === "";
  const busy = create.isPending || update.isPending || tagPending;
  const canSave = !busy && !waiting && !transcriptLoading && !needsPick && (mode === "add" || change !== null);

  const set = (patch: Partial<ContentForm>) => setForm((f) => ({ ...f, ...patch }));
  // Choosing another kind. What was typed for one side (needs a transcript, or doesn't) is dropped when the item moves to the other: it described something else.
  const changeKind = (patch: Partial<ContentForm>) => {
    const next = { ...form, ...patch };
    if (needsTranscript(form.contentType, form.contentSubtype) !== needsTranscript(next.contentType, next.contentSubtype)) setTypedTranscript(null);
    set(patch);
  };

  const save = async () => {
    if (tagPending) return;
    setShowErrors(true);
    setProblem(null);
    if (Object.keys(validateForm(effective, mode, isTile || tile, placed, unchanged)).length > 0) return;
    // A tile belongs to a page that has to be in the page list; without it nothing is sent, rather than a tile on no page.
    if (tile && !page) {
      setProblem("Couldn't find that page. Reload the screen and try again.");
      return;
    }
    try {
      if (mode === "add") {
        await create.mutateAsync(createPayload(effective, { routeId: page?.routeId ?? null }));
        onDone(fixedSection ? `Added to ${fixedSection.label}.` : fixedPage ? `Tile added to ${fixedPage.label}.` : "Content added.");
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
      <DialogTitle>{mode === "add" ? (fixedSection ? `Add to ${fixedSection.label}` : fixedPage ? `Add a tile to ${fixedPage.label}` : "Add content") : "Edit content"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          {placed && fixedSection && <Typography variant="body2" color="text.secondary">It will appear in {fixedSection.label} for everyone.</Typography>}
          {placed && fixedPage && <Typography variant="body2" color="text.secondary">It will appear as a tile on {fixedPage.label} for everyone.</Typography>}
          {mode === "add" && !placed && (
            <>
              <Autocomplete
                size="small"
                options={pages}
                value={pages.find((p) => p.path === form.pagePath) ?? null}
                disabled={routes.isPending}
                getOptionLabel={(o) => o.label}
                isOptionEqualToValue={(a, b) => a.path === b.path}
                filterOptions={(all, { inputValue }) => matchLabels(all, inputValue)}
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
                <MenuItem value="">Choose a section, or a redirection link</MenuItem>
                {sectionChoices.map((s) => <MenuItem key={s.sectionId} value={String(s.sectionId)}>{sectionNames.get(s.sectionId)}</MenuItem>)}
                <MenuItem value={TILE}>Redirection link</MenuItem>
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
                <TextField select size="small" label="Type" value={form.contentType} onChange={(e) => changeKind({ contentType: e.target.value })} fullWidth>
                  {CONTENT_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
                </TextField>
                {form.contentType === "external" && (
                  <TextField select size="small" label="Kind of link" value={form.contentSubtype} onChange={(e) => changeKind({ contentSubtype: e.target.value })} fullWidth>
                    {LINK_KINDS.map((k) => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}
                  </TextField>
                )}
              </Stack>
              {transcriptApplies && (
                <TextField
                  size="small"
                  label={transcriptLabel(form.contentType, form.contentSubtype)}
                  value={typedTranscript ?? fetchedTranscript}
                  onChange={(e) => setTypedTranscript(e.target.value)}
                  error={Boolean(errors.transcriptLink)}
                  helperText={errors.transcriptLink ?? (needsPick ? "Add the Google Doc for this one. The web page's document isn't carried over." : transcript.isPending && mode === "edit" && !startsFresh ? "Loading…" : transcript.isError && !startsFresh ? "Couldn't load the current one." : transcriptHelp(form.contentType, form.contentSubtype))}
                  placeholder="https://docs.google.com/…"
                  disabled={mode === "edit" && transcript.isPending && !startsFresh}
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
          {mode === "edit" && transcriptApplies && transcript.isError && !startsFresh && (
            <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void transcript.refetch()}>Retry</Button>}>{needsTranscript(form.contentType, form.contentSubtype) ? "Couldn't load the current stand-in document, so this can't be saved yet." : carriedOver ? "Couldn't load the current transcript. Saving will remove the video's transcript link, unless you type a new one." : linkChanged && typedTranscript === null ? "Couldn't load the current transcript link. If this page has one, saving a new link will ask you to update it too. Retry first if you're not sure." : "Couldn't load the current transcript link. Other changes can still be saved, and the link stays as it is unless you type a new one."}</Alert>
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

