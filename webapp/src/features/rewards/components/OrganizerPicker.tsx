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

import { useState, type JSX, type ReactNode } from "react";
import { Autocomplete, Box, TextField, Typography } from "@wso2/oxygen-ui";
import { EMPLOYEE_SEARCH_MIN_LENGTH, useEmployeeSearch } from "../api/useEmployeeSearch";
import type { RewardsEmployee } from "../api/rewardsTypes";
import { messageFor, messageForCode } from "../util/rewardsError";
import FieldHelp from "./FieldHelp";

const HELP =
  "Optional. They approve your claim. Not a WSO2 person? Leave it blank and People Operations will review it.";
const TOO_SHORT = `Type at least ${EMPLOYEE_SEARCH_MIN_LENGTH} letters to search.`;
const NOT_FOUND = messageForCode("organizer_not_found") ?? "We couldn't find that person.";

const nameOf = (person: RewardsEmployee): string => `${person.firstName} ${person.lastName}`.trim();
const same = (a: RewardsEmployee, b: RewardsEmployee): boolean => a.email === b.email;

interface OrganizerPickerProps {
  /** The organizer picked, or null for none: a claim may leave it blank. */
  readonly value: RewardsEmployee | null;
  readonly onChange: (person: RewardsEmployee | null) => void;
  readonly onBlur?: () => void;
  /** The broken rule, such as the organizer being the caller or not being found. */
  readonly error?: ReactNode;
}

/**
 * Names the person who organized the activity, who then approves the claim. It searches the active employees as
 * the claimant types (three letters at least, once typing pauses) and keeps the last list on show while the next
 * one loads. It is optional: left blank, People Operations reviews the claim.
 */
export default function OrganizerPicker({ value, onChange, onBlur, error }: OrganizerPickerProps): JSX.Element {
  // What was typed, which is not always what the box shows: choosing a person fills the box with their name,
  // and that is not a new search.
  const [typed, setTyped] = useState("");
  const search = useEmployeeSearch(typed);
  const found = search.data ?? [];
  // The chosen person must be among the options or the box warns; add them when other people are listed.
  const options = value && found.length > 0 && !found.some((p) => same(p, value)) ? [value, ...found] : found;

  const long = typed.trim().length >= EMPLOYEE_SEARCH_MIN_LENGTH;
  const searching = long && !search.isError && (search.isFetching || search.data === undefined);
  let noOptions = NOT_FOUND;
  if (!long) noOptions = TOO_SHORT;
  else if (search.isError) noOptions = messageFor(search.error);

  return (
    <Autocomplete<RewardsEmployee>
      options={options}
      value={value}
      onChange={(_event, person) => onChange(person)}
      onInputChange={(_event, text, reason) => {
        if (reason === "input" || text === "") setTyped(text);
      }}
      // The backend has already filtered by name or email; a second filter on the name would hide email matches.
      filterOptions={(all) => all}
      getOptionLabel={nameOf}
      // Two people can share a name; by default the label keys the rows, so the email does.
      getOptionKey={(person) => person.email}
      isOptionEqualToValue={same}
      loading={searching}
      loadingText="Searching…"
      noOptionsText={noOptions}
      renderOption={(props, person) => {
        const { key, ...rest } = props;
        return (
          <Box component="li" key={key} {...rest}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2">{nameOf(person)}</Typography>
              <Typography variant="caption" color="text.secondary">
                {person.email}
              </Typography>
            </Box>
          </Box>
        );
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label="Organizer"
          placeholder="Search WSO2 people by name"
          onBlur={onBlur}
          error={Boolean(error)}
          helperText={<FieldHelp help={HELP} error={error} />}
        />
      )}
    />
  );
}
