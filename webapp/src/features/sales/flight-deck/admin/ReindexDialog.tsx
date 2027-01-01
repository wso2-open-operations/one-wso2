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
import { Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { isSmartSearchOff, useReindexEstimate, useStartReindex } from "../api/useSmartSearchAdmin";
import { serverReason } from "./serverReason";
import { durationText, type ReindexStartAnswer } from "./smartSearchAdmin";

/**
 * The question asked before everything already indexed is indexed again: it costs money and takes time, so it says how much
 * and asks for it to be done only when it is really needed. Mounted only while it is open, so it asks nothing until then.
 */
export default function ReindexDialog({ onClose, onStarted }: { onClose: () => void; onStarted: (answer: ReindexStartAnswer) => void }) {
  const estimate = useReindexEstimate(true);
  const start = useStartReindex();
  const [problem, setProblem] = useState<string | null>(null);

  const data = estimate.data;
  const off = isSmartSearchOff(estimate.error);
  const nothingToDo = data !== undefined && data.itemsToReindex === 0;
  const alreadyRunning = data?.running === true;
  const canStart = data !== undefined && !nothingToDo && !alreadyRunning && !start.isPending;

  const begin = async () => {
    setProblem(null);
    try {
      const answer = await start.mutateAsync();
      if (answer.started) onStarted(answer);
      else setProblem(answer.reason ?? "It could not be started right now. Please try again in a moment.");
    } catch (error) {
      setProblem(serverReason(error, "Couldn't start it right now. Please try again in a moment."));
    }
  };

  return (
    <Dialog open onClose={start.isPending ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby="reindex-title">
      <DialogTitle id="reindex-title">Index everything again?</DialogTitle>
      <DialogContent>
        <Stack sx={{ gap: 2, pt: 0.5 }}>
          <Typography variant="body2" color="text.secondary">
            This indexes everything that can be indexed from scratch: what is indexed now, what is not indexed yet and what failed. It costs money and takes time, so only do it if it is really needed, for example after many titles or documents changed at once.
          </Typography>

          {estimate.isPending && !off && <Box aria-busy="true" aria-label="Working out what this involves"><Skeleton variant="rectangular" height={48} sx={{ borderRadius: "14px" }} /></Box>}
          {off && <Alert severity="info">Smart Search is switched off, so there is nothing to index.</Alert>}
          {estimate.isError && !off && (
            <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void estimate.refetch()}>Retry</Button>}>
              Couldn&apos;t work out what this involves right now, so it can&apos;t be started yet.
            </Alert>
          )}

          {data && data.itemsToReindex > 0 && (
            <Stack sx={{ gap: 0.5 }} aria-label="What this involves">
              <Typography sx={{ fontWeight: 700 }}>{data.itemsToReindex} item{data.itemsToReindex === 1 ? "" : "s"} will be indexed.</Typography>
              <Typography variant="body2" color="text.secondary">
                {data.estimatedMinutes !== null ? `It will take at least about ${durationText(data.estimatedMinutes)}, and longer if Google is slow.` : "It can take several hours."} Search keeps working meanwhile, and you can stop it at any time. An item that fails is taken out of search and listed under Unindexed Content with the reason.
              </Typography>
            </Stack>
          )}
          {nothingToDo && <Alert severity="info">There is nothing that can be indexed.</Alert>}
          {alreadyRunning && <Alert severity="warning">An indexing run is already going. Wait for it to finish.</Alert>}
          {problem && <Alert severity="error">{problem}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={start.isPending}>Cancel</Button>
        <Button variant="contained" color="warning" onClick={() => void begin()} disabled={!canStart} startIcon={start.isPending ? <CircularProgress size={16} color="inherit" /> : undefined}>
          Index everything again
        </Button>
      </DialogActions>
    </Dialog>
  );
}
