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
import { fileListItems, sendingState, uploadingLabel, type UploadRow } from "./templateUploadProgress";

const file = (name: string, size: number) => ({ name, size, uploadedOn: "2026-12-01 10:00:00" });
const row = (name: string, state: UploadRow["state"], replace = false): UploadRow => ({ name, size: 5, replace, state });

describe("sendingState", () => {
  it("gives the whole percent sent while the file is on its way", () => {
    expect(sendingState(0)).toEqual({ kind: "sending", percent: 0 });
    expect(sendingState(0.416)).toEqual({ kind: "sending", percent: 41 });
    expect(sendingState(0.999)).toEqual({ kind: "sending", percent: 99 });
  });

  it("is saving once the whole file has reached the People App", () => {
    expect(sendingState(1)).toEqual({ kind: "saving" });
  });
});

describe("fileListItems", () => {
  it("lists the attached files, then the picked files on their way", () => {
    const items = fileListItems([file("a.pdf", 10)], [row("b.pdf", { kind: "sending", percent: 20 }), row("c.pdf", { kind: "waiting" })]);
    expect(items.map(({ key, name, size, upload }) => ({ key, name, size, upload }))).toEqual([
      { key: "file:a.pdf", name: "a.pdf", size: 10, upload: null },
      { key: "upload:b.pdf", name: "b.pdf", size: 5, upload: { kind: "sending", percent: 20 } },
      { key: "upload:c.pdf", name: "c.pdf", size: 5, upload: { kind: "waiting" } },
    ]);
    expect(items[0].file).toEqual(file("a.pdf", 10));
    expect(items[1].file).toBeNull();
  });

  it("shows a replacement on the file it replaces, which keeps its size until the new one is saved", () => {
    const items = fileListItems([file("a.pdf", 10)], [row("a.pdf", { kind: "saving" }, true)]);
    expect(items).toEqual([{ key: "file:a.pdf", name: "a.pdf", size: 10, file: file("a.pdf", 10), upload: { kind: "saving" } }]);
  });
});

describe("uploadingLabel", () => {
  it("says only Uploading for a single file", () => {
    expect(uploadingLabel(1, 1)).toBe("Uploading…");
  });

  it("counts the files when there are several", () => {
    expect(uploadingLabel(2, 3)).toBe("Uploading 2 of 3…");
  });
});
