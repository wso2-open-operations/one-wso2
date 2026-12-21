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

import { Box } from "@wso2/oxygen-ui";
import type { CustomStylingInfo } from "../api/flightDeckTypes";
import { richTextSx } from "../util/richStyles";
import { canonicalRich, richHtmlOf } from "../util/richText";

/** Rich text, shown through the allow-list of tags, styles and classes the editor can write. It takes the width left in a row, so centred or right-aligned text has room to move. */
export default function RichHtml({ html, noLinks = false }: { html: string; /** Inside something that is itself a link: the words stay, and the links in them are not links. */ noLinks?: boolean }) {
  const clean = noLinks ? canonicalRich(html).replace(/<a\b[^>]*>/gi, "").replace(/<\/a>/gi, "") : canonicalRich(html);
  if (!clean) return null;
  return (
    <Box
      component="span"
      data-testid="rich-html"
      // The text is cleaned by DOMPurify to a short allow-list of tags, styles, classes and links just above.
      dangerouslySetInnerHTML={{ __html: clean }}
      sx={{ display: "block", flex: 1, minWidth: 0, ...richTextSx }}
    />
  );
}

/** A title or description: its rich text when it has any, else the plain words. */
export function RichOrPlain({ info, text, noLinks = false }: { info: CustomStylingInfo | null | undefined; text: string; noLinks?: boolean }) {
  const html = richHtmlOf(info);
  return html ? <RichHtml html={html} noLinks={noLinks} /> : <>{text}</>;
}
