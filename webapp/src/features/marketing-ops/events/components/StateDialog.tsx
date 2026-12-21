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
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { Check, X } from "@wso2/oxygen-ui-icons-react";
import type { PendingState } from "../rules/model";
import { primaryBtn, quietBtn } from "./eventsStyles";

// States not on their country's list, one at a time — the same shape as the job-title
// dialog (TitleDialog).
//
// A state the model guessed ("TN" in India → Tamil Nadu) was accepted with the rest of
// the column, unread. Here each distinct state is shown with its suggestion and answered
// on its own: the suggestion, or another of the country's states picked from the list.
// Nothing can be typed: Salesforce takes only its own states. One answer covers every row
// with that state and country, on every tab, and the next one comes up.

export default function StateDialog({
  open,
  pending,
  onAnswer,
  onClose,
}: {
  open: boolean;
  /** What is still unanswered, live — an answered state drops out, which is how the
   *  dialog moves on. */
  pending: PendingState[];
  onAnswer: (key: string, state: string) => void;
  onClose: () => void;
}) {
  // Skipping moves past a state without answering it; it comes round again at the end.
  const [skipped, setSkipped] = useState<string[]>([]);
  // Picking from the list instead of the suggestion, and what is picked.
  const [picking, setPicking] = useState(false);
  // Held with the state it was picked for, so a pick never carries over to the next one.
  const [pick, setPick] = useState<{ key: string; state: string } | null>(null);
  // The states answered here. Counted against the live list, so one undone while the
  // dialog is open isn't counted.
  const [answeredKeys, setAnsweredKeys] = useState<string[]>([]);

  if (!open) return null;

  const order = [
    ...pending.filter((p) => !skipped.includes(p.key)),
    ...skipped.map((k) => pending.find((p) => p.key === k)).filter((p): p is PendingState => !!p),
  ];
  const current = order[0];
  const answered = answeredKeys.filter((k) => !pending.some((p) => p.key === k)).length;
  const picked = pick && current && pick.key === current.key ? pick.state : null;
  // With no suggestion, the list is the only way to answer. A state already picked keeps
  // the list open, even if a suggestion arrives meanwhile.
  const choosing = !!current && (picking || !current.suggestion || !!picked);

  const reset = () => {
    setPicking(false);
    setPick(null);
  };
  const answer = (state: string) => {
    if (!current) return;
    onAnswer(current.key, state);
    setSkipped((s) => s.filter((k) => k !== current.key));
    reset();
    setAnsweredKeys((ks) => (ks.includes(current.key) ? ks : [...ks, current.key]));
  };
  const skip = () => {
    if (!current) return;
    setSkipped((s) => [...s.filter((k) => k !== current.key), current.key]);
    reset();
  };
  const close = () => {
    setSkipped([]);
    reset();
    setAnsweredKeys([]);
    onClose();
  };

  return (
    <Dialog open onClose={close} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontSize: 16, fontWeight: 800, display: "flex", alignItems: "center", gap: 1 }}>
        States to check
        {/* Closing answers nothing: whatever is left stays flagged, and reopening picks up
            where the list stands. */}
        <Tooltip title="Close — anything not answered stays flagged" arrow>
          <IconButton
            size="small"
            onClick={close}
            aria-label="Close"
            sx={{ ml: "auto", mr: -1, color: "text.secondary", "&:hover": { color: "text.primary" } }}
          >
            <X size={18} />
          </IconButton>
        </Tooltip>
      </DialogTitle>
      <DialogContent>
        {!current ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, py: 2 }}>
            <Box sx={{ color: "success.main", display: "inline-flex" }}>
              <Check size={18} />
            </Box>
            <Typography sx={{ fontSize: 14 }}>
              {answered
                ? `Done — ${answered} ${answered === 1 ? "state" : "states"} answered. Every state is on the list.`
                : "Every state is on the list."}
            </Typography>
          </Box>
        ) : (
          <>
            <Typography sx={{ fontSize: 12, color: "text.secondary", mb: 2 }}>
              {order.length} {order.length === 1 ? "state" : "states"} left · each answer applies to every row
              with that state and country, on every tab
            </Typography>

            <Typography sx={LABEL_SX}>
              In the list{current.country ? ` · ${current.country}` : ""} · {current.rows}{" "}
              {current.rows === 1 ? "row" : "rows"}
            </Typography>
            <Typography sx={{ fontSize: 15, fontWeight: 600, mb: 2, wordBreak: "break-word" }}>
              {current.value}
            </Typography>

            {current.suggestion && (
              <>
                <Typography sx={LABEL_SX}>Suggested</Typography>
                <Typography sx={{ fontSize: 15, fontWeight: 600, color: "success.main", mb: 2 }}>
                  {current.suggestion}
                </Typography>
              </>
            )}

            {choosing && (
              <>
                <Typography sx={LABEL_SX}>
                  {current.country ? `States in ${current.country}` : "States"}
                </Typography>
                <Autocomplete
                  // A new list for each state, so nothing typed carries over.
                  key={current.key}
                  options={current.options}
                  value={picked}
                  onChange={(_, v) => setPick(v ? { key: current.key, state: v } : null)}
                  openOnFocus
                  renderInput={(p) => (
                    <TextField
                      {...p}
                      size="small"
                      autoFocus
                      placeholder="Pick a state"
                      inputProps={{ ...p.inputProps, "aria-label": "Pick a state" }}
                    />
                  )}
                />
              </>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2, gap: 1, flexWrap: "wrap" }}>
        {!current ? (
          <Button variant="contained" sx={primaryBtn} onClick={close}>
            Close
          </Button>
        ) : (
          <>
            {order.length > 1 && (
              <Button sx={{ ...quietBtn, mr: "auto" }} onClick={skip}>
                Skip for now
              </Button>
            )}
            {choosing ? (
              <>
                {current.suggestion && (
                  <Button sx={quietBtn} onClick={reset}>
                    Back
                  </Button>
                )}
                <Button variant="contained" sx={primaryBtn} disabled={!picked} onClick={() => picked && answer(picked)}>
                  {picked ? `Use ${picked}` : "Pick a state"}
                </Button>
              </>
            ) : (
              <>
                <Button sx={quietBtn} onClick={() => setPicking(true)}>
                  Pick another
                </Button>
                <Button
                  variant="contained"
                  sx={primaryBtn}
                  onClick={() => current.suggestion && answer(current.suggestion)}
                >
                  Use {current.suggestion}
                </Button>
              </>
            )}
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}

const LABEL_SX = {
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: "0.14em",
  textTransform: "uppercase" as const,
  color: "text.disabled",
  mb: 0.6,
};
