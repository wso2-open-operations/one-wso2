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

// What a template's files may be, checked before anything is sent so a wrong
// pick fails at once. The People App checks the same limits again.

import type { TemplateFile } from "../api/peopleOpsTypes";

export const TEMPLATE_FILE_ACCEPT = ".pdf,.jpg,.jpeg,.png,.docx,.xlsx";
export const MAX_TEMPLATE_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TEMPLATE_FILES_BYTES = 20 * 1024 * 1024;

const ALLOWED = /\.(pdf|jpe?g|png|docx|xlsx)$/i;

// Why a file can't be attached, or null. A file with the name of one already
// attached replaces it, so that one doesn't count towards the total.
export function templateFileProblem(file: { name: string; size: number }, files: TemplateFile[]): string | null {
  if (!ALLOWED.test(file.name)) return "Upload a PDF, JPG, PNG, DOCX or XLSX file";
  if (file.size > MAX_TEMPLATE_FILE_BYTES) return "Each file can be up to 10 MB";
  const others = files.filter((f) => f.name !== file.name).reduce((sum, f) => sum + f.size, 0);
  if (others + file.size > MAX_TEMPLATE_FILES_BYTES) return "A template's files can add up to 20 MB.";
  return null;
}
