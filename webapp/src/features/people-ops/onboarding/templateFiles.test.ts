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

import { describe, expect, it } from "vitest";
import { MAX_TEMPLATE_FILE_BYTES, MAX_TEMPLATE_FILES_BYTES, templateFileProblem } from "./templateFiles";

const MB = 1024 * 1024;
const file = (name: string, size: number) => ({ name, size, uploadedOn: "2026-12-01 10:00:00" });

describe("templateFileProblem", () => {
  it("accepts each allowed type, in any case", () => {
    for (const name of ["a.pdf", "a.JPG", "a.jpeg", "a.png", "a.docx", "a.XLSX"]) {
      expect(templateFileProblem({ name, size: 100 }, [])).toBeNull();
    }
  });

  it("refuses another type", () => {
    expect(templateFileProblem({ name: "a.exe", size: 100 }, [])).toBe("Upload a PDF, JPG, PNG, DOCX or XLSX file");
    expect(templateFileProblem({ name: "pdf", size: 100 }, [])).toBe("Upload a PDF, JPG, PNG, DOCX or XLSX file");
  });

  it("refuses a file over 10 MB but takes exactly 10 MB", () => {
    expect(templateFileProblem({ name: "a.pdf", size: MAX_TEMPLATE_FILE_BYTES + 1 }, [])).toBe(
      "Each file can be up to 10 MB",
    );
    expect(templateFileProblem({ name: "a.pdf", size: MAX_TEMPLATE_FILE_BYTES }, [])).toBeNull();
  });

  it("refuses a total over 20 MB", () => {
    const files = [file("one.pdf", 10 * MB), file("two.pdf", 9 * MB)];
    expect(templateFileProblem({ name: "c.pdf", size: 2 * MB }, files)).toBe(
      "A template's files can add up to 20 MB.",
    );
    expect(templateFileProblem({ name: "c.pdf", size: MB }, files)).toBeNull();
  });

  it("leaves out the file a same-name upload replaces", () => {
    const files = [file("one.pdf", 10 * MB), file("two.pdf", 9 * MB)];
    expect(templateFileProblem({ name: "one.pdf", size: 10 * MB }, files)).toBeNull();
    expect(templateFileProblem({ name: "two.pdf", size: 10 * MB }, files)).toBeNull();
    expect(MAX_TEMPLATE_FILES_BYTES).toBe(20 * MB);
  });
});
