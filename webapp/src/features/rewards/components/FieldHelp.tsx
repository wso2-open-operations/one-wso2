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
import { Box } from "@wso2/oxygen-ui";

interface FieldHelpProps {
  /** What the field wants, which stays while a rule is broken. */
  readonly help?: ReactNode;
  /** The broken rule, announced when it appears. */
  readonly error?: ReactNode;
}

/**
 * The helper text of a form field: its help in the quiet colour and, below it, the message of a broken rule in
 * the error colour. Both sit in the one helper element, so the input's description reads help and error together.
 */
export default function FieldHelp({ help, error }: FieldHelpProps): JSX.Element {
  return (
    <>
      {help ? (
        <Box component="span" sx={{ display: "block", color: "text.secondary" }}>
          {help}
        </Box>
      ) : null}
      {error ? (
        <Box component="span" role="alert" sx={{ display: "block", color: "error.main" }}>
          {error}
        </Box>
      ) : null}
    </>
  );
}
