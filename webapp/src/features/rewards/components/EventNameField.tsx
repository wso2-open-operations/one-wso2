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

import type { JSX, ReactNode } from "react";
import { TextField } from "@wso2/oxygen-ui";
import FieldHelp from "./FieldHelp";

const HELP = "One claim per hackathon. Use the event's official name. If you won, claim Win a hackathon only.";

interface EventNameFieldProps {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onBlur?: () => void;
  /** The broken rule, or the server's message naming the earlier claim. */
  readonly error?: ReactNode;
}

/**
 * The hackathon's name, asked for by both hackathon activities. It is required, three to 120 characters;
 * the form's rules say so, this shows what it says.
 */
export default function EventNameField({ value, onChange, onBlur, error }: EventNameFieldProps): JSX.Element {
  return (
    <TextField
      label="Hackathon name"
      required
      fullWidth
      placeholder="e.g. WSO2 Hackathon 2027"
      autoComplete="off"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      error={Boolean(error)}
      helperText={<FieldHelp help={HELP} error={error} />}
    />
  );
}
