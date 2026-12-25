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

// How far each picked file is while a template's files upload, as rows in its
// Files list. The same states as the Careers app's document uploads.

import type { TemplateFile } from "../api/peopleOpsTypes";

// Waiting its turn, being sent to the People App, or sent and being saved in
// Google Drive.
export type UploadState = { kind: "waiting" } | { kind: "sending"; percent: number } | { kind: "saving" };

// A picked file not saved yet.
export interface UploadRow {
  name: string;
  // Bytes.
  size: number;
  // Whether it replaces an attached file of the same name.
  replace: boolean;
  state: UploadState;
}

// From the share of the file sent: a whole percent while it is sent, then
// saving while the People App puts it in Drive.
export const sendingState = (share: number): UploadState =>
  share >= 1 ? { kind: "saving" } : { kind: "sending", percent: Math.floor(share * 100) };

// One line of the Files list: an attached file, a picked file on its way, or
// an attached file being replaced.
export interface FileListItem {
  key: string;
  name: string;
  // Bytes.
  size: number;
  // The attached file, or null for a picked file not saved yet.
  file: TemplateFile | null;
  // Null for an attached file with nothing on its way.
  upload: UploadState | null;
}

// The attached files, then the picked files on their way. A replacement shows
// on the file it replaces, which keeps its size until the new one is saved.
export function fileListItems(files: TemplateFile[], rows: UploadRow[]): FileListItem[] {
  const replacing = new Map(rows.filter((r) => r.replace).map((r) => [r.name, r.state]));
  return [
    ...files.map((file) => ({
      key: `file:${file.name}`,
      name: file.name,
      size: file.size,
      file,
      upload: replacing.get(file.name) ?? null,
    })),
    ...rows
      .filter((r) => !(r.replace && files.some((f) => f.name === r.name)))
      .map((r) => ({ key: `upload:${r.name}`, name: r.name, size: r.size, file: null, upload: r.state })),
  ];
}

// The Upload files button while files upload: which one of how many.
export const uploadingLabel = (position: number, total: number): string =>
  total > 1 ? `Uploading ${position} of ${total}…` : "Uploading…";
