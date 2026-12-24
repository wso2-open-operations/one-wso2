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
import { Avatar, Box, Button, ButtonBase, Chip, Typography } from "@wso2/oxygen-ui";
import { AtSignIcon, ImageIcon } from "@wso2/oxygen-ui-icons-react";
import { useAmplifyMe, useMyOwnPosts, usePointValues } from "../api/useAmplifyData";
import { useAmplifyPeople } from "../api/useAmplifyPeople";
import { initials, visibleText } from "../util/mentions";
import { draftPreview, useOwnPostDraft, type OwnPostDraftSummary } from "../util/ownPostDraft";
import { DEFAULT_OWN_POST_RULES, ownPostAwards, postsLeftThisWeek } from "../util/ownPosts";
import WriteOwnPostDialog from "./WriteOwnPostDialog";
import { AMPLIFY_RADIUS } from "../util/radius";

/** What the prompt box says, like LinkedIn's "Start a post". */
export const OWN_POST_PROMPT = "What do you want to talk about?";

/** The prompt box while a draft is kept: the draft's first words, or that it has photos only. */
export function draftPrompt(draft: OwnPostDraftSummary): string {
  const words = draftPreview(visibleText(draft.text));
  const photos = draft.photos === 1 ? "1 photo" : `${draft.photos} photos`;
  if (!words) return `Your draft: ${photos}`;
  return draft.photos > 0 ? `${words} · ${photos}` : words;
}

/**
 * Celebrate's own-post starter, under the points tiles: "Write your own post about Choreo Labs" with the points a post
 * earns once Amplify has posted it (GET /point-values `OWN_POST`), then the caller's photo and a prompt box like
 * LinkedIn's "Start a post", with Photos and Tag colleagues beside the posts left this week. Every part opens the
 * Write a post dialog; when the weekly limit is used up the prompt says so and stays disabled. While a draft is kept
 * the prompt shows it, marked "Draft", so it isn't forgotten.
 */
export default function OwnPostPanel() {
  const awards = ownPostAwards(usePointValues().data);
  const me = useAmplifyMe().data?.employee;
  const people = useAmplifyPeople();
  const rules = useMyOwnPosts().data?.rules ?? DEFAULT_OWN_POST_RULES;
  const [open, setOpen] = useState(false);

  const person = me ? people.get(me.email.toLowerCase()) : undefined;
  const name = person?.name || me?.displayName || "You";
  const left = postsLeftThisWeek(rules);
  const usedUp = left === 0;
  const write = () => setOpen(true);
  const draft = useOwnPostDraft();

  return (
    <Box
      component="section"
      aria-label="Your own post"
      sx={{
        border: "1px solid",
        borderColor: "divider",
        borderRadius: AMPLIFY_RADIUS,
        p: 2.5,
        mb: 3,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 2, mb: 2 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" sx={{ fontWeight: 700, fontSize: 17 }}>
            Write your own post about Choreo Labs
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Amplify posts it on your LinkedIn, and it earns{" "}
            <Box component="strong" sx={{ color: "text.primary" }}>
              +{awards.approved}
            </Box>{" "}
            once it&apos;s posted.
          </Typography>
        </Box>
        <Chip color="primary" label={`+${awards.approved} points`} sx={{ fontWeight: 700, flexShrink: 0 }} />
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
        <Avatar src={person?.photoUrl ?? undefined} alt="" sx={{ width: 48, height: 48, flexShrink: 0 }}>
          {initials(name)}
        </Avatar>
        <ButtonBase
          onClick={write}
          disabled={usedUp}
          aria-label={draft ? "Continue your draft" : "Write a post"}
          sx={{
            flex: 1,
            minWidth: 0,
            justifyContent: "flex-start",
            textAlign: "left",
            px: 2.5,
            py: 1.5,
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 999,
            color: "text.secondary",
            fontSize: 15,
            transition: "background-color 120ms, border-color 120ms",
            "&:hover": { bgcolor: "action.hover", borderColor: "text.secondary" },
            "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
            "&.Mui-disabled": { opacity: 0.6 },
          }}
        >
          {usedUp ? (
            "You've used this week's posts. Come back in a few days."
          ) : draft ? (
            <Box component="span" sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0, width: "100%" }}>
              <Chip size="small" color="warning" label="Draft" sx={{ fontWeight: 700, flexShrink: 0 }} />
              <Box
                component="span"
                sx={{ color: "text.primary", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
              >
                {draftPrompt(draft)}
              </Box>
            </Box>
          ) : (
            OWN_POST_PROMPT
          )}
        </ButtonBase>
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1, mt: 1.5, pl: { sm: 7.5 } }}>
        <Button size="small" startIcon={<ImageIcon size={16} />} onClick={write} disabled={usedUp}>
          Photos
        </Button>
        <Button size="small" startIcon={<AtSignIcon size={16} />} onClick={write} disabled={usedUp}>
          Tag colleagues
        </Button>
        {left !== null && (
          <Typography variant="caption" color="text.secondary" sx={{ ml: { sm: "auto" } }}>
            {left} of {rules.weeklyLimit} posts left this week
          </Typography>
        )}
      </Box>

      <WriteOwnPostDialog open={open} onClose={() => setOpen(false)} />
    </Box>
  );
}
