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
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from "@wso2/oxygen-ui";
import type { FlightDeckSection } from "../api/flightDeckTypes";
import { BLANK_SECTION_FORM, createSectionPayload, formFromSection, SECTION_TAG_MAX, SECTION_TITLE_MAX, SECTION_TYPES, sectionTypeName, updateSectionPayload, validateSectionForm, type SectionForm } from "./sectionAdmin";
import { serverReason } from "./serverReason";
import ImageCropper from "./ImageCropper";
import RichNoteField from "./RichNoteField";
import StyleControls from "./StyleControls";
import { hasRichFormatting, plainToNoteHtml, richHtmlToPlain } from "../util/richText";
import { useCreateSection, useUpdateSection } from "./useStructureAdmin";

export default function SectionDialog({ section, routeId, pageName, onClose, onDone }: { section: FlightDeckSection | null; routeId: number; pageName: string; onClose: () => void; onDone: (message: string) => void }) {
  const mode = section ? "edit" : "add";
  const original = section ? formFromSection(section) : null;
  const [form, setForm] = useState<SectionForm>(original ?? BLANK_SECTION_FORM);
  const [showErrors, setShowErrors] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const create = useCreateSection();
  const update = useUpdateSection();
  const errors = showErrors ? validateSectionForm(form) : {};
  const change = original ? updateSectionPayload(original, form) : null;
  const busy = create.isPending || update.isPending;
  const canSave = !busy && (mode === "add" || change !== null);
  const set = (patch: Partial<SectionForm>) => setForm((f) => ({ ...f, ...patch }));
  // An older "vertical" section keeps its kind; it isn't offered for new ones.
  const types = original?.sectionType === "vertical" ? [...SECTION_TYPES, { value: "vertical", label: sectionTypeName("vertical") }] : SECTION_TYPES;

  const save = async () => {
    setShowErrors(true);
    setProblem(null);
    if (Object.keys(validateSectionForm(form)).length > 0) return;
    try {
      if (!section) {
        await create.mutateAsync(createSectionPayload(form, routeId));
        onDone("Section added.");
      } else if (change) {
        await update.mutateAsync({ sectionId: section.sectionId, payload: change });
        onDone("Changes saved.");
      }
      onClose();
    } catch (error) {
      setProblem(serverReason(error, mode === "add" ? "Couldn't add the section. Try again." : "Couldn't save the changes. Try again.", mode === "add" ? { 409: "This page already has a section with that title." } : {}));
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{mode === "add" ? "Add section" : "Edit section"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <Box component="span" sx={{ typography: "body2", color: "text.secondary" }}>On the page “{pageName}”.</Box>
          <TextField select size="small" label="Kind" value={form.sectionType} onChange={(e) => set({ sectionType: e.target.value })} helperText={form.sectionType === "image" ? "A banner picture that can lead somewhere." : "A group of contents with a title."}>
            {types.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
          </TextField>
          <RichNoteField variant="full" label="Title" value={form.titleHtml || plainToNoteHtml(form.title)} onChange={(html) => set({ titleHtml: hasRichFormatting(html) ? html : "", title: richHtmlToPlain(html, "join") })} minHeight={56} placeholder="Section title (select words to format them)" helperText={errors.title ?? `${form.title.trim().length}/${SECTION_TITLE_MAX}`} />
          <RichNoteField variant="full" label="Description (optional)" value={form.descriptionHtml || plainToNoteHtml(form.description)} onChange={(html) => set({ descriptionHtml: hasRichFormatting(html) ? html : "", description: richHtmlToPlain(html) })} minHeight={80} placeholder="Section description (select words to format them)" />
          <StyleControls label="Title style" sample={form.title.trim() || "Section title"} value={form.titleStyle} onChange={(titleStyle) => set({ titleStyle })} />
          <StyleControls label="Description style" sample={form.description.trim() || "Section description"} value={form.descriptionStyle} onChange={(descriptionStyle) => set({ descriptionStyle })} />
          {form.sectionType === "image" && (
            <TextField size="small" label="Image link" value={form.imageUrl} onChange={(e) => set({ imageUrl: e.target.value, crop: original && e.target.value.trim() === original.imageUrl.trim() ? original.crop : null })} error={Boolean(errors.imageUrl)} helperText={errors.imageUrl} placeholder="https://" required />
          )}
          {form.sectionType === "image" && /^https:\/\/\S+$/i.test(form.imageUrl.trim()) && (
            <ImageCropper src={form.imageUrl.trim()} value={form.crop} onChange={(crop) => set({ crop })} />
          )}
          <TextField size="small" label="Link it leads to (optional)" value={form.redirectUrl} onChange={(e) => set({ redirectUrl: e.target.value })} error={Boolean(errors.redirectUrl)} helperText={errors.redirectUrl} placeholder="https://" />
          {form.sectionType === "vertical" && (
            <TextField size="small" label="Tag" value={form.tags} onChange={(e) => set({ tags: e.target.value })} error={Boolean(errors.tags)} helperText={errors.tags ?? `${form.tags.trim().length}/${SECTION_TAG_MAX}`} required />
          )}
          {problem && <Alert severity="error">{problem}</Alert>}
          {mode === "edit" && change === null && !problem && <Box component="span" sx={{ typography: "caption", color: "text.secondary" }}>Nothing has changed yet.</Box>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => void save()} disabled={!canSave}>{busy ? "Saving…" : mode === "add" ? "Add section" : "Save changes"}</Button>
      </DialogActions>
    </Dialog>
  );
}
