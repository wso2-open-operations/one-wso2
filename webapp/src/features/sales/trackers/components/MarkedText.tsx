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

import { alpha, Box } from "@wso2/oxygen-ui";
import { markKeywords } from "../util/trackerText";

/**
 * A line of a call with the tracker's keywords marked, except where one sits inside an exclusion.
 * Shared by the Trackers page and the call's Trackers tab so a mention reads the same in both.
 */
export default function MarkedText({
  text,
  keywords,
  exclusions,
}: {
  text: string;
  keywords: readonly string[];
  exclusions: readonly string[];
}) {
  return (
    <>
      {markKeywords(text, keywords, exclusions).map((part, i) =>
        part.match ? (
          <Box
            key={i}
            component="mark"
            sx={(theme) => ({
              bgcolor: alpha(theme.palette.warning.main, 0.35),
              color: "inherit",
              borderRadius: 0.5,
              px: 0.5,
              boxShadow: `inset 0 -2px 0 ${theme.palette.warning.main}`,
            })}
          >
            {part.text}
          </Box>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}
