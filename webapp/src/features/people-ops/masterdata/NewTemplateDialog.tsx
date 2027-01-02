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

// The first step of a new onboarding email: which country and employment type
// it is for, and whether to start from a copy or from pasted HTML. Nothing is
// stored here. Continue opens the editor, and its first Save creates it.

import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormLabel,
  MenuItem,
  Radio,
  RadioGroup,
  TextField,
} from "@wso2/oxygen-ui";
import type { OnboardingEmailTemplateChoices, OnboardingEmailTemplateListItem } from "../api/peopleOpsTypes";
import { countryLabel } from "./countryLabel";

export const ONBOARDING_EMAILS_PATH = "/people-ops/master-data/onboarding-emails";

export interface NewTemplateDialogProps {
  open: boolean;
  /** The pair to start from, when opened from a missing one. */
  initial: { countryCode: string; employmentType: string } | null;
  choices: OnboardingEmailTemplateChoices;
  templates: OnboardingEmailTemplateListItem[];
  onClose: () => void;
}

export default function NewTemplateDialog({ open, initial, choices, templates, onClose }: NewTemplateDialogProps) {
  const navigate = useNavigate();
  const [country, setCountry] = useState(initial?.countryCode ?? "");
  const [type, setType] = useState(initial?.employmentType ?? "");
  const [source, setSource] = useState<"paste" | "copy">("paste");
  const [copyFrom, setCopyFrom] = useState<number | "">("");

  const existing = templates.find((t) => t.countryCode === country && t.employmentType === type);
  const ready = country !== "" && type !== "" && !existing && (source === "paste" || copyFrom !== "");

  const onContinue = () => {
    const params = new URLSearchParams({
      country,
      type,
      from: source === "copy" ? String(copyFrom) : "paste",
    });
    onClose();
    navigate(`${ONBOARDING_EMAILS_PATH}/new?${params.toString()}`);
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>New onboarding email</DialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          <TextField select size="small" label="Country" value={country} onChange={(e) => setCountry(e.target.value)}>
            {choices.countries.map((c) => (
              <MenuItem key={c.code} value={c.code}>
                {countryLabel(c.code, choices.countries)}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Employment type"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {choices.employmentTypes.map((t) => (
              <MenuItem key={t} value={t}>
                {t}
              </MenuItem>
            ))}
          </TextField>
          {existing && (
            <Alert severity="warning">
              {countryLabel(country, choices.countries)} · {type} already has an onboarding email.{" "}
              <RouterLink to={`${ONBOARDING_EMAILS_PATH}/${existing.id}`} onClick={onClose}>
                Open it
              </RouterLink>{" "}
              to change it.
            </Alert>
          )}
          <FormControl>
            <FormLabel id="new-template-source">Start from</FormLabel>
            <RadioGroup
              aria-labelledby="new-template-source"
              value={source}
              onChange={(e) => setSource(e.target.value as "paste" | "copy")}
            >
              <FormControlLabel value="paste" control={<Radio />} label="Paste HTML" />
              {templates.length > 0 && <FormControlLabel value="copy" control={<Radio />} label="Copy from…" />}
            </RadioGroup>
          </FormControl>
          {source === "copy" && (
            <TextField
              select
              size="small"
              label="Template to copy"
              value={copyFrom}
              onChange={(e) => setCopyFrom(Number(e.target.value))}
            >
              {templates.map((t) => (
                <MenuItem key={t.id} value={t.id}>
                  {countryLabel(t.countryCode, choices.countries)} · {t.employmentType}
                </MenuItem>
              ))}
            </TextField>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!ready} onClick={onContinue}>
          Continue
        </Button>
      </DialogActions>
    </Dialog>
  );
}
