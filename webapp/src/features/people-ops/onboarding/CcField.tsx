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

// The cc addresses as chips. Typing a comma, a semicolon or a space, pressing
// Enter, or leaving the box adds what was typed. An address the People App
// wouldn't accept shows in red, and the field says which. Duplicates are
// dropped, in any case.

import { useState } from "react";
import { Autocomplete, Chip, TextField } from "@wso2/oxygen-ui";
import { splitAddresses } from "./onboardingEmail";
import { invalidAddresses, isEmailAddress } from "./templateBody";

const withoutDuplicates = (addresses: string[]) =>
  addresses.filter((address, i) => addresses.findIndex((a) => a.toLowerCase() === address.toLowerCase()) === i);

export default function CcField({
  value,
  disabled,
  onChange,
}: {
  value: string[];
  disabled: boolean;
  onChange: (cc: string[]) => void;
}) {
  const [typed, setTyped] = useState("");
  const add = (text: string) => {
    const more = withoutDuplicates(splitAddresses(text)).filter(
      (address) => !value.some((a) => a.toLowerCase() === address.toLowerCase()),
    );
    if (more.length > 0) onChange([...value, ...more]);
    setTyped("");
  };
  const bad = invalidAddresses(value);
  return (
    <Autocomplete<string, true, false, true>
      multiple
      freeSolo
      size="small"
      options={[]}
      value={value}
      disabled={disabled}
      inputValue={typed}
      onInputChange={(_, text, reason) => {
        if (reason === "reset") setTyped("");
        else if (/[\s,;]/.test(text)) add(text);
        else setTyped(text);
      }}
      onChange={(_, next) => onChange(withoutDuplicates(next.flatMap(splitAddresses)))}
      onBlur={() => {
        if (typed.trim() !== "") add(typed);
      }}
      renderTags={(tags, getTagProps) =>
        tags.map((address, index) => {
          const { key, ...props } = getTagProps({ index });
          return (
            <Chip
              key={key}
              {...props}
              label={address}
              size="small"
              color={isEmailAddress(address) ? "default" : "error"}
            />
          );
        })
      }
      renderInput={(params) => (
        <TextField
          {...params}
          label="Cc"
          placeholder={value.length === 0 ? "Add an address" : undefined}
          error={bad.length > 0}
          helperText={bad.length > 0 ? bad.map((address) => `"${address}" isn't an email address.`).join(" ") : undefined}
        />
      )}
    />
  );
}
