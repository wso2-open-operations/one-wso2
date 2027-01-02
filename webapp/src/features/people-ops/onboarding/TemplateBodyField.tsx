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

// The onboarding email template's body in three views: Visual, where the words
// are edited in place and each placeholder is a chip; Edit HTML, the raw HTML
// beside a live preview, where a whole template is pasted; and Preview, the
// email as the People App fills it in with sample data.
//
// `body` is always the saved form, with placeholders as comments. Only the
// Visual view works on the chip form (toEditable / fromEditable).

import { useMemo, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, Menu, MenuItem, Stack, Tab, Tabs, TextField, Typography } from "@wso2/oxygen-ui";
import { PlusIcon } from "@wso2/oxygen-ui-icons-react";
import { describeError } from "@api/errors";
import { usePreviewOnboardingEmailTemplate } from "../api/useOnboardingEmailTemplates";
import OnboardingEmailBodyEditor, { type BodyEditorHandle } from "./OnboardingEmailBodyEditor";
import { DOCUMENTS_BUTTON_HTML, PLACEHOLDERS, chipHtml, fromEditable, toEditable } from "./templateBody";

export type BodyView = "visual" | "html" | "preview";

type PreviewState =
  | { status: "loading" }
  | { status: "ready"; subject: string; body: string }
  | { status: "error"; message: string };

const frameSx = { width: "100%", height: 520, border: 1, borderColor: "divider", borderRadius: 1, bgcolor: "#fff" };

export default function TemplateBodyField({
  body,
  onChange,
  subject,
  requiredDocuments,
  initialView = "visual",
  disabled = false,
}: {
  body: string;
  onChange: (html: string) => void;
  /** The subject, for Preview. */
  subject: string;
  /** The required documents as they stand, for Preview's list. */
  requiredDocuments: string[];
  initialView?: BodyView;
  disabled?: boolean;
}) {
  const [view, setView] = useState<BodyView>(initialView);
  // What the Visual frame was last loaded with. A new value reloads the frame
  // and loses the caret, so it changes only on coming into Visual, never as
  // the body is typed in.
  const [loaded, setLoaded] = useState(body);
  const editable = useMemo(() => toEditable(loaded), [loaded]);
  const editor = useRef<BodyEditorHandle>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  // Set when an insert found no caret in the email; cleared by the next insert or view change.
  const [noCaret, setNoCaret] = useState(false);
  const [preview, setPreview] = useState<PreviewState>({ status: "loading" });
  const asked = useRef(0);
  const previewer = usePreviewOnboardingEmailTemplate();

  const open = async (next: BodyView) => {
    if (next === "visual") setLoaded(body);
    setView(next);
    setNoCaret(false);
    if (next !== "preview") return;
    const mine = ++asked.current;
    setPreview({ status: "loading" });
    try {
      const filled = await previewer.mutateAsync({ subject, body, requiredDocuments });
      if (mine === asked.current) setPreview({ status: "ready", subject: filled.subject, body: filled.body });
    } catch (err) {
      if (mine === asked.current) setPreview({ status: "error", message: describeError(err) });
    }
  };

  const insert = (html: string) => {
    setMenu(null);
    setNoCaret(!editor.current?.insertHtml(html));
  };

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: "center", borderBottom: 1, borderColor: "divider", mb: 1.5 }}>
        <Tabs value={view} onChange={(_, next: BodyView) => void open(next)} sx={{ flex: 1 }}>
          <Tab value="visual" label="Visual" />
          <Tab value="html" label="Edit HTML" />
          <Tab value="preview" label="Preview" />
        </Tabs>
        {view === "visual" && (
          <>
            <Button
              size="small"
              startIcon={<PlusIcon size={16} />}
              disabled={disabled}
              aria-label="Insert into body"
              onClick={(e) => setMenu(e.currentTarget)}
            >
              Insert
            </Button>
            <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
              {PLACEHOLDERS.map((p) => (
                <MenuItem
                  key={p.name}
                  onClick={() => insert(p.name === "DOCUMENTS_LINK" ? DOCUMENTS_BUTTON_HTML : chipHtml(p.name))}
                >
                  {p.label}
                </MenuItem>
              ))}
            </Menu>
          </>
        )}
      </Stack>

      {view === "visual" && (
        <>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 0.75 }}>
            Click into the email to change its words. Pasted text comes in plain.
          </Typography>
          {noCaret && (
            <Typography variant="caption" color="warning.main" component="p" role="status" sx={{ mb: 0.75 }}>
              Click into the email where it should go, then choose Insert.
            </Typography>
          )}
          <OnboardingEmailBodyEditor
            html={editable}
            editable={!disabled}
            onChange={(html) => onChange(fromEditable(html))}
            handle={editor}
          />
        </>
      )}

      {view === "html" && (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2 }}>
          <TextField
            label="HTML"
            multiline
            minRows={20}
            fullWidth
            value={body}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            slotProps={{ input: { sx: { fontFamily: "monospace", fontSize: 13 } } }}
          />
          <Box component="iframe" title="Live preview" srcDoc={body} sandbox="" sx={frameSx} />
        </Box>
      )}

      {view === "preview" && (
        <Stack spacing={1.5}>
          {preview.status === "loading" && <CircularProgress size={24} aria-label="Loading the preview" />}
          {preview.status === "error" && <Alert severity="error">{preview.message}</Alert>}
          {preview.status === "ready" && (
            <>
              <Typography sx={{ fontWeight: 600 }}>{preview.subject}</Typography>
              <Box component="iframe" title="Preview of the onboarding email" srcDoc={preview.body} sandbox="" sx={frameSx} />
            </>
          )}
        </Stack>
      )}
    </Box>
  );
}
