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
import { Alert, Box, Button, LinearProgress, Typography } from "@wso2/oxygen-ui";
import { useStopReindex } from "../api/useSmartSearchAdmin";
import { serverReason } from "./serverReason";
import type { ReindexProgress } from "./smartSearchAdmin";

/** How far indexing everything again has got, with a way to stop it. Shown only while it runs. `onStopAsked` is called once the backend took the request, so the list shows it at once. */
export default function ReindexProgressAlert({ progress, onStopAsked }: { progress: ReindexProgress; onStopAsked?: () => void }) {
  const stop = useStopReindex();
  const [problem, setProblem] = useState<string | null>(null);
  // Once asked, the button stays off and says so, until the list itself says the run is stopping.
  const [asked, setAsked] = useState(false);
  const finished = progress.done + progress.failed;
  const percent = progress.total > 0 ? Math.min(100, (finished / progress.total) * 100) : 0;

  const stopIt = async () => {
    setProblem(null);
    try {
      if (await stop.mutateAsync()) {
        setAsked(true);
        onStopAsked?.();
      } else {
        setProblem("No run is going any more.");
        onStopAsked?.();
      }
    } catch (error) {
      setProblem(serverReason(error, "Couldn't ask it to stop right now. Please try again."));
    }
  };

  return (
    <Alert
      severity="info"
      sx={{ mb: 2 }}
      action={<Button color="inherit" size="small" onClick={() => void stopIt()} disabled={progress.stopping || asked || stop.isPending}>{progress.stopping || asked ? "Stopping…" : "Stop"}</Button>}
    >
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        Indexing everything again: {finished} of {progress.total} done{progress.failed > 0 ? `, ${progress.failed} could not be finished` : ""}.
      </Typography>
      <Typography variant="body2">
        {progress.stopping || asked ? "Stopping: what is already being indexed will finish first." : "Search keeps working meanwhile. Click Refresh to see how far it has got."}
      </Typography>
      <Box sx={{ mt: 1 }}>
        <LinearProgress variant="determinate" value={percent} aria-label="Indexing everything again" />
      </Box>
      {problem && <Typography variant="body2" color="error" sx={{ mt: 0.5 }}>{problem}</Typography>}
    </Alert>
  );
}
