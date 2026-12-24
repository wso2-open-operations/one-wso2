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
  FormControl,
  FormControlLabel,
  FormHelperText,
  FormLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { describeError } from "@features/sales/util/salesError";
import { useCreateTracker, useUpdateTracker } from "../api/useTrackers";
import type { Tracker, TrackerScope, TrackerType } from "../types";
import {
  MAX_EXCLUSIONS,
  MAX_KEYWORDS,
  MAX_NAME_LENGTH,
  parseExclusions,
  parseKeywords,
  TRACKER_TYPES,
  trackerErrors,
} from "../util/trackerForm";
import { visibilityError } from "../util/trackerScope";

/** Said when a private tracker is about to be shared: who will see what. */
const SHARING_NOTICE = "Everyone will see this tracker and which calls match it.";

/**
 * Make a tracker or change one: its name, its type (a label only: a tracker finds the words it
 * lists, not objections in general) and the keywords that count, one per line.
 *
 * Anyone may make a private tracker, up to the private limit; sharing it with everyone is for those
 * the backend allows (`canShare`), and the owner may switch between the two. Exclusions are phrases
 * that cancel a match inside them: "Hong Kong" for Kong. Changing keywords or exclusions sends the
 * past calls to be scanned again, which the note under the fields says.
 */
export default function TrackerFormDialog({
  tracker,
  canShare,
  privateUsed,
  privateLimit,
  onClose,
  onSaved,
}: {
  /** The tracker being changed; omitted to make a new one. */
  tracker?: Tracker;
  /** Whether the caller may make a tracker shared. */
  canShare: boolean;
  /** How many private trackers the caller has, and the most they may have. */
  privateUsed: number;
  privateLimit: number;
  onClose: () => void;
  onSaved: (tracker: Tracker) => void;
}) {
  const creating = tracker === undefined;
  const [name, setName] = useState(tracker?.name ?? "");
  const [type, setType] = useState<TrackerType>(tracker?.type ?? "COMPETITOR");
  const [keywords, setKeywords] = useState((tracker?.keywords ?? []).join("\n"));
  const [exclusions, setExclusions] = useState((tracker?.exclusions ?? []).join("\n"));
  const [scope, setScope] = useState<TrackerScope>(tracker?.scope ?? "PRIVATE");
  const [touched, setTouched] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const create = useCreateTracker();
  const update = useUpdateTracker();
  const saving = create.isPending || update.isPending;
  const errors = trackerErrors({ name, keywords, exclusions });
  const visibility = visibilityError({
    chosen: scope,
    current: tracker?.scope,
    canShare,
    used: privateUsed,
    limit: privateLimit,
  });
  const valid = !errors.name && !errors.keywords && !errors.exclusions && visibility === null;
  const sharing = scope === "SHARED" && tracker?.scope === "PRIVATE";
  const shareDisabled = !canShare && tracker?.scope !== "SHARED";

  const save = async () => {
    setTouched(true);
    if (!valid) return;
    setFailure(null);
    try {
      const words = parseKeywords(keywords);
      const ignored = parseExclusions(exclusions);
      const saved = creating
        ? await create.mutateAsync({ name: name.trim(), type, keywords: words, exclusions: ignored, scope })
        : await update.mutateAsync({
            id: tracker.id,
            change: {
              name: name.trim(),
              type,
              keywords: words,
              exclusions: ignored,
              // Sent only when the editor changed it, or when it is Private. The backend acts on a
              // scope only when it differs from the stored one. An unchanged Shared left out keeps
              // whatever the owner decided since (possibly Private in another tab); an unchanged
              // Private sent can only keep or make something private, never publish it.
              ...(scope !== tracker.scope || scope === "PRIVATE" ? { scope } : {}),
            },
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
          <FormControl error={touched && visibility !== null}>
            <FormLabel id="tracker-visibility-label">Visibility</FormLabel>
            <RadioGroup
              aria-labelledby="tracker-visibility-label"
              value={scope}
              onChange={(e) => setScope(e.target.value as TrackerScope)}
            >
              <FormControlLabel
                value="PRIVATE"
                control={<Radio />}
                label="Private: only you can see it and its matches"
              />
              <FormControlLabel
                value="SHARED"
                control={<Radio />}
                disabled={shareDisabled}
                label="Shared: everyone can see it"
              />
            </RadioGroup>
            {shareDisabled && <FormHelperText>Sharing is not available to your account.</FormHelperText>}
            {scope === "PRIVATE" && tracker?.scope !== "PRIVATE" && (
              <FormHelperText>
                {privateUsed} of {privateLimit} private trackers used.
              </FormHelperText>
            )}
            {visibility !== null && <FormHelperText>{visibility}</FormHelperText>}
          </FormControl>
          {sharing && <Alert severity="info">{SHARING_NOTICE}</Alert>}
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
          <TextField
            select
            label="Type"
            value={type}
            onChange={(e) => setType(e.target.value as TrackerType)}
            fullWidth
          >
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
                : `One per line, up to ${MAX_KEYWORDS}; a comma stays part of its line. Matching ignores ` +
                  `case and finds whole words and phrases, and a single word also finds its plural ` +
                  `("API" finds "APIs"). Add the other spellings you ` +
                  "care about, including common mishearings."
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
                : `Optional, one per line, up to ${MAX_EXCLUSIONS}. A keyword found inside one of these phrases ` +
                  'does not count: "Hong Kong" for the keyword Kong.'
            }
          />
          <Typography variant="caption" color="text.secondary">
            A new or changed tracker is checked against past calls shortly after it is saved. The page shows when
            it is still checking.
          </Typography>
          {failure && <Alert severity="error">{failure}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button variant="contained" onClick={() => void save()} disabled={saving || visibility !== null}>
          {saving ? "Saving…" : creating ? "Create" : "Save"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
