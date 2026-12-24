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

import { Chip, Tooltip } from "@wso2/oxygen-ui";
import { EyeOffIcon } from "@wso2/oxygen-ui-icons-react";

/** Tells admins that sellers cannot see a content: it is switched off itself, or the page it is on (or a page above) is hidden. */
export default function HiddenMarks({ contentHidden, pageHidden }: { contentHidden: boolean; pageHidden: boolean }) {
  return (
    <>
      {contentHidden && (
        <Tooltip title="This content is hidden, so sellers do not see it">
          <Chip size="small" variant="outlined" color="warning" icon={<EyeOffIcon size={13} aria-hidden />} label="Hidden" />
        </Tooltip>
      )}
      {pageHidden && (
        <Tooltip title="The page this content is on (or a page above it) is hidden, so sellers do not see it">
          <Chip size="small" variant="outlined" color="warning" icon={<EyeOffIcon size={13} aria-hidden />} label="Page hidden" />
        </Tooltip>
      )}
    </>
  );
}
