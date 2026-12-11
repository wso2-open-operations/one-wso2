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

import { Box, Button, FormControlLabel, Skeleton, Switch, Typography } from "@wso2/oxygen-ui";
import { AtSignIcon } from "@wso2/oxygen-ui-icons-react";
import { useNotifications } from "@context/notifications/NotificationsContext";
import { useMentionConsent, useSetMentionConsent } from "../api/useMentions";
import { describeAmplifyError } from "../util/amplifyError";
import { AMPLIFY_RADIUS } from "../util/radius";

/** The explanation under the switch: what turning it on means, and that it can be undone. */
export const TAGGING_EXPLANATION =
  "Your name links to your LinkedIn profile in their post, and LinkedIn notifies you. You can turn this off any time; posts already published stay as they are.";
/** Shown instead while LinkedIn isn't connected. */
export const TAGGING_NEEDS_LINKEDIN = "Connect LinkedIn first. Colleagues can only tag people whose LinkedIn is connected.";
/** Shown when the setting can't be read: it can't be changed until it loads. */
export const TAGGING_LOAD_FAILED = "Couldn't load your tagging setting. Try again to see or change it.";
/** A save that raced a change from another tab or device; the setting has been read again. */
export const TAGGING_VERSION_CONFLICT =
  "Your tagging setting was changed somewhere else. Check the setting shown now, then change it again if you need to.";

/**
 * My Connections' Tagging card (ADR-052): "Let colleagues tag me in their Amplify posts", off until the person turns
 * it on. Usable only while their LinkedIn is connected. When the setting can't be read it says so and offers a
 * retry, so turning tagging off is never further away than turning it on was.
 */
export function TaggingConsentRow({ linkedInConnected }: { linkedInConnected: boolean }) {
  const consent = useMentionConsent();
  const save = useSetMentionConsent();
  const { showError, showSuccess } = useNotifications();
  if (consent.isPending) return <Skeleton variant="rounded" height={88} sx={{ mt: 1.5 }} />;
  if (consent.isError) {
    return (
      <Box
        component="section"
        aria-label="Tagging"
        sx={{ display: "flex", alignItems: "center", gap: 1.5, p: 2, mt: 1.5, border: 1, borderColor: "divider", borderRadius: AMPLIFY_RADIUS }}
      >
        <Box sx={{ color: "primary.main", display: "flex" }}>
          <AtSignIcon size={24} aria-hidden />
        </Box>
        <Box sx={{ flexGrow: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }}>Tagging</Typography>
          <Typography variant="body2" color="text.secondary" role="alert">
            {TAGGING_LOAD_FAILED}
          </Typography>
        </Box>
        <Button size="small" variant="outlined" onClick={() => void consent.refetch()}>
          Try again
        </Button>
      </Box>
    );
  }
  const { allowed, version } = consent.data;
  const busy = save.isPending;

  const toggle = (next: boolean) =>
    save.mutate(
      { allowed: next, version },
      {
        onSuccess: () => showSuccess(next ? "Colleagues can now tag you." : "Colleagues can no longer tag you."),
        onError: (err) => showError(describeAmplifyError(err, { VERSION_CONFLICT: TAGGING_VERSION_CONFLICT })),
      },
    );

  return (
    <Box
      component="section"
      aria-label="Tagging"
      sx={{ display: "flex", alignItems: "flex-start", gap: 1.5, p: 2, mt: 1.5, border: 1, borderColor: "divider", borderRadius: AMPLIFY_RADIUS }}
    >
      <Box sx={{ color: "primary.main", display: "flex", pt: 0.25 }}>
        <AtSignIcon size={24} aria-hidden />
      </Box>
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <Typography sx={{ fontWeight: 600 }}>Tagging</Typography>
        <FormControlLabel
          sx={{ ml: 0, mt: 0.5, alignItems: "flex-start", gap: 1 }}
          control={
            <Switch
              checked={allowed}
              onChange={(e) => toggle(e.target.checked)}
              disabled={busy || (!linkedInConnected && !allowed)}
              inputProps={{ "aria-describedby": "tagging-explanation" }}
            />
          }
          label={<Typography variant="body2" sx={{ pt: 1 }}>Let colleagues tag me in their Amplify posts</Typography>}
        />
        <Typography id="tagging-explanation" variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
          {linkedInConnected || allowed ? TAGGING_EXPLANATION : TAGGING_NEEDS_LINKEDIN}
        </Typography>
      </Box>
    </Box>
  );
}
