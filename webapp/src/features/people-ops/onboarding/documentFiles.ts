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

// Opening and saving one of a new joiner's uploaded files. Previews are the
// finance receipt viewer's: only PDF, JPEG and PNG show inline, and anything
// else is downloaded.

import { fetchWithReauth, HttpError } from "@api/http";
import { saveBlob } from "@utils/saveFile";

export { fetchReceiptObjectUrl as fetchDocumentPreview, isPreviewable } from "@features/finance/util/financeReceipts";

// Saves the file under its own name. Through fetchWithReauth, so an expired
// token is renewed first; saveBlob hands any type it doesn't know to the
// browser as bare bytes.
export async function downloadDocumentFile(url: string, accessToken: string, name: string): Promise<void> {
  const res = await fetchWithReauth(url, {}, accessToken);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new HttpError(url, res.status, body);
  }
  saveBlob(await res.blob(), name);
}
