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
  Dialog,
  DialogActions,
  DialogContent,
  FormControl,
  FormControlLabel,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { LockIcon } from "@wso2/oxygen-ui-icons-react";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import { useNotifications } from "@context/notifications/NotificationsContext";
import type { ReferralChannel, ReferralColleague } from "../api/amplifyTypes";
import { useReferralColleagues, useSaveReferral, type ReferralBody } from "../api/useReferral";
import { useDebouncedValue } from "@hooks/useDebouncedValue";
import {
  COLLEAGUE_SEARCH_MAX_LENGTH,
  COLLEAGUE_SEARCH_MIN_LENGTH,
  OTHER_MAX_LENGTH,
  REFERRAL_LABELS,
  REFERRAL_ORDER,
  referralBody,
} from "../util/referral";

/** How long the colleague search waits for typing to pause, like the PO people search. */
export const COLLEAGUE_SEARCH_DEBOUNCE_MS = 300;
import { describeAmplifyError } from "../util/amplifyError";
import { amplifyRadiusSx } from "../util/radius";
import { ClosableDialogTitle } from "./ShareDialog";


/**
 * "How did you hear about Amplify?" (#2576), asked once of a newcomer: when they first link LinkedIn, or after an
 * Amplify if they haven't answered yet. amplify-api decides who is asked (`answered` false only for newcomers who
 * haven't answered). Skip is an answer too, so it never comes back. Who was named is visible only to Amplify's
 * dashboard users.
 */
export default function ReferralQuestionDialog({
  open,
  onClose,
  queuedMessage,
}: {
  open: boolean;
  onClose: () => void;
  /** What just happened (the repost was queued, LinkedIn was linked), shown above the question in place of a toast. */
  queuedMessage: string;
}) {
  const save = useSaveReferral();
  const { showError } = useNotifications();
  const [channel, setChannel] = useState<ReferralChannel | null>(null);
  const [colleague, setColleague] = useState<ReferralColleague | null>(null);
  const [search, setSearch] = useState("");
  const [otherText, setOtherText] = useState("");
  const debounced = useDebouncedValue(search, COLLEAGUE_SEARCH_DEBOUNCE_MS);
  const colleagues = useReferralColleagues(channel === "COLLEAGUE" ? debounced : "");
  const tooShort = search.trim().length < COLLEAGUE_SEARCH_MIN_LENGTH;
  const busy = save.isPending;
  const body = referralBody(channel, colleague, otherText);

  const send = (answer: ReferralBody) =>
    save.mutate(answer, {
      onSuccess: onClose,
      onError: (err) => {
        // A skip that didn't save just closes; the question comes back after the next Amplify.
        if (answer.channel !== "SKIPPED") showError(describeAmplifyError(err));
        else onClose();
      },
    });

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : () => send({ channel: "SKIPPED" })}
      maxWidth="sm"
      fullWidth
      aria-labelledby="amplify-referral-title"
      slotProps={{ paper: { sx: { ...dialogPaperSx, ...amplifyRadiusSx } } }}
    >
      <ClosableDialogTitle id="amplify-referral-title" onClose={() => send({ channel: "SKIPPED" })} disabled={busy}>
        Thanks for amplifying
      </ClosableDialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Alert severity="success">{queuedMessage}</Alert>
          <FormControl component="fieldset" disabled={busy}>
            <Typography component="legend" sx={{ fontWeight: 700, fontSize: 16 }}>
              How did you hear about Amplify?
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
              We only ask once. It helps us see what brings people to Amplify.
            </Typography>
            <RadioGroup
              value={channel ?? ""}
              onChange={(e) => setChannel(e.target.value as ReferralChannel)}
              aria-labelledby="amplify-referral-title"
            >
              {REFERRAL_ORDER.map((c) => (
                <FormControlLabel key={c} value={c} control={<Radio />} label={REFERRAL_LABELS[c]} />
              ))}
            </RadioGroup>
          </FormControl>

          {channel === "COLLEAGUE" && (
            <Autocomplete<ReferralColleague>
              options={tooShort ? [] : (colleagues.data ?? [])}
              value={colleague}
              onChange={(_, v) => setColleague(v)}
              inputValue={search}
              onInputChange={(_, v) => setSearch(v.slice(0, COLLEAGUE_SEARCH_MAX_LENGTH))}
              getOptionLabel={(c) => c.displayName}
              isOptionEqualToValue={(a, b) => a.employeeId === b.employeeId}
              filterOptions={(x) => x}
              loading={!tooShort && colleagues.isFetching}
              noOptionsText={
                tooShort
                  ? `Type at least ${COLLEAGUE_SEARCH_MIN_LENGTH} letters of their name`
                  : colleagues.isError
                    ? "Couldn't search. Try again."
                    : "No colleague found"
              }
              disabled={busy}
              renderOption={({ key, ...props }, c) => (
                <li key={key} {...props}>
                  <Box>
                    <Box>{c.displayName}</Box>
                    {c.team && (
                      <Typography variant="caption" color="text.secondary">
                        {c.team}
                      </Typography>
                    )}
                  </Box>
                </li>
              )}
              renderInput={(params) => <TextField {...params} label="Who was it?" autoFocus />}
            />
          )}

          {channel === "OTHER" && (
            <TextField
              label="Tell us more (optional)"
              placeholder="For example, a town hall or an email"
              value={otherText}
              onChange={(e) => setOtherText(e.target.value.slice(0, OTHER_MAX_LENGTH))}
              disabled={busy}
            />
          )}

          <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1, color: "text.secondary" }}>
            <LockIcon size={14} style={{ marginTop: 3, flexShrink: 0 }} aria-hidden="true" />
            <Typography variant="caption">
              Only people with access to Amplify dashboards see who you named.
            </Typography>
          </Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={() => send({ channel: "SKIPPED" })} disabled={busy} color="inherit">
          Skip
        </Button>
        <Button variant="contained" onClick={() => body && send(body)} disabled={busy || !body}>
          {busy ? "Saving…" : "Submit"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
