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

import { useState } from "react";
import { Box, Button, Typography } from "@wso2/oxygen-ui";
import { describeAmplifyError } from "../util/amplifyError";
import { saveFile } from "../util/saveFile";

/**
 * "Download CSV" for a dashboard export: fetches the file, saves it as `fileName`, shows "Preparing…" while it runs and
 * the problem in words when it fails. The boards render it only with `CAN_EXPORT` (the files name people); amplify-api
 * checks the grant again.
 *
 * @param fetchCsv - Gets the file (an export hook bound to the board's period)
 * @param fileName - What the browser saves it as
 */
export default function CsvDownloadButton({ fetchCsv, fileName }: { fetchCsv: () => Promise<Blob>; fileName: string }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const download = async () => {
    setBusy(true);
    setProblem(null);
    try {
      saveFile(await fetchCsv(), fileName);
    } catch (err) {
      setProblem(describeAmplifyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
      {problem && (
        <Typography variant="body2" color="error" role="alert">
          {problem}
        </Typography>
      )}
      <Button size="small" variant="outlined" onClick={() => void download()} disabled={busy}>
        {busy ? "Preparing…" : "Download CSV"}
      </Button>
    </Box>
  );
}
