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
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { describeError } from "../../util/salesError";
import { useCreateTracker, useUpdateTracker } from "../api/useTrackers";
import type { Tracker, TrackerType } from "../types";
import {
  MAX_EXCLUSIONS,
  MAX_KEYWORDS,
  MAX_NAME_LENGTH,
  parseExclusions,
  parseKeywords,
  TRACKER_TYPES,
  trackerErrors,
} from "../util/trackerForm";

/**
 * Make a tracker or change one: its name, its type (a label only: a tracker finds the words it
 * lists, not objections in general) and the keywords that count, one per line.
 *
 * Only a tracker admin gets here. Exclusions are phrases that cancel a match inside them: "Hong Kong"
 * for Kong. Changing keywords or exclusions sends the past calls to be scanned again, which the
 * note under the fields says.
 */
export default function TrackerFormDialog({
  tracker,
  onClose,
  onSaved,
}: {
  /** The tracker being changed; omitted to make a new one. */
  tracker?: Tracker;
  onClose: () => void;
  onSaved: (tracker: Tracker) => void;
}) {
  const creating = tracker === undefined;
  const [name, setName] = useState(tracker?.name ?? "");
  const [type, setType] = useState<TrackerType>(tracker?.type ?? "COMPETITOR");
  const [keywords, setKeywords] = useState((tracker?.keywords ?? []).join("\n"));
  const [exclusions, setExclusions] = useState((tracker?.exclusions ?? []).join("\n"));
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const create = useCreateTracker();
  const update = useUpdateTracker();
  const saving = create.isPending || update.isPending;
  const errors = trackerErrors({ name, keywords, exclusions });
  const valid = !errors.name && !errors.keywords && !errors.exclusions;

  const save = async () => {
    setTouched(true);
    if (!valid) return;
    setFailure(null);
    try {
      const words = parseKeywords(keywords);
      const ignored = parseExclusions(exclusions);
      const saved = creating
        ? await create.mutateAsync({ name: name.trim(), type, keywords: words, exclusions: ignored })
        : await update.mutateAsync({
            id: tracker.id,
            change: { name: name.trim(), type, keywords: words, exclusions: ignored },
          });
      onSaved(saved);
    } catch (error: unknown) {
      setFailure(describeError(error));
    }
  };

  const heading = creating ? "New tracker" : "Edit tracker";
  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="tracker-form-title">
      <DialogTitle id="tracker-form-title">{heading}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Every AM sees this tracker and where it came up.
          </Typography>
          <TextField
            label="Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            fullWidth
            slotProps={{ htmlInput: { maxLength: MAX_NAME_LENGTH } }}
            error={touched && Boolean(errors.name)}
            helperText={touched ? errors.name : undefined}
          />
          <TextField select label="Type" value={type} onChange={(e) => setType(e.target.value as TrackerType)} fullWidth>
            {TRACKER_TYPES.map((t) => (
              <MenuItem key={t.value} value={t.value}>
                {t.label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="Keywords"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            required
            fullWidth
            multiline
            minRows={4}
            placeholder={"Kong\nKong Gateway\nKonnect"}
            error={touched && Boolean(errors.keywords)}
            helperText={
              touched && errors.keywords
                ? errors.keywords
                : `One per line, up to ${MAX_KEYWORDS}. Matching ignores case and finds whole words and phrases, and a single word also finds its plural ("API" finds "APIs"). Add the other spellings you care about, including common mishearings.`
            }
          />
          <TextField
            label="Ignore when part of"
            value={exclusions}
            onChange={(e) => setExclusions(e.target.value)}
            fullWidth
            multiline
            minRows={2}
            placeholder={"Hong Kong"}
            error={touched && Boolean(errors.exclusions)}
            helperText={
              touched && errors.exclusions
                ? errors.exclusions
                : `Optional, one per line, up to ${MAX_EXCLUSIONS}. A keyword found inside one of these phrases does not count: "Hong Kong" for the keyword Kong.`
            }
          />
          {!creating && (
            <Typography variant="caption" color="text.secondary">
              Changing the keywords or exclusions scans the past calls again; the results follow within a few minutes.
            </Typography>
          )}
          {failure && <Alert severity="error">{failure}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={() => void save()} disabled={saving}>
          {saving ? "Saving…" : creating ? "Create" : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
