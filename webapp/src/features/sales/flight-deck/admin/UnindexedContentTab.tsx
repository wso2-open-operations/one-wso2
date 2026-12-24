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

import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Alert, Box, Button, Card, Chip, CircularProgress, Pagination, Skeleton, Stack, Tooltip, Typography } from "@wso2/oxygen-ui";
import { RefreshCwIcon, RotateCcwIcon, SearchCheckIcon } from "@wso2/oxygen-ui-icons-react";
import { HttpError } from "@api/http";
import { isSmartSearchOff, useIndexFailures, useRetryIndex } from "../api/useSmartSearchAdmin";
import { flightDeckPagePath, pagePathFrom } from "../flightDeckPaths";
import { openTargetOf, parseFlightDeckTime, timeAgo } from "../util/contentLook";
import HiddenMarks from "./HiddenMarks";
import { describeRetryOutcome, FAILURES_PER_PAGE, RETRY_CHECK_AFTER_MS } from "./smartSearchAdmin";

function checkedAt(value: string): { relative: string; exact: string } {
  const ms = parseFlightDeckTime(value);
  if (ms === null) return { relative: "Unknown", exact: "Unknown" };
  return { relative: timeAgo(value) || "Unknown", exact: new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) };
}

export default function UnindexedContentTab() {
  const failures = useIndexFailures();
  const retry = useRetryIndex();
  const [retrying, setRetrying] = useState<ReadonlySet<number>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  // Result checks waiting to run after a retry: cleared when the screen goes, so nothing is set on a gone screen.
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const waiting = timers.current;
    return () => {
      mounted.current = false;
      waiting.forEach(clearTimeout);
    };
  }, []);

  const entries = [...(failures.data ?? [])].sort((a, b) => b.updatedOn.localeCompare(a.updatedOn));
  const pageCount = Math.max(1, Math.ceil(entries.length / FAILURES_PER_PAGE));
  const shownPage = Math.min(page, pageCount);
  const shown = entries.slice((shownPage - 1) * FAILURES_PER_PAGE, shownPage * FAILURES_PER_PAGE);
  const off = isSmartSearchOff(failures.error);

  const stop = (id: number) => setRetrying((s) => { const n = new Set(s); n.delete(id); return n; });

  const handleRetry = async (contentId: number) => {
    const before = entries.find((e) => e.contentId === contentId)?.updatedOn;
    setRetrying((s) => new Set(s).add(contentId));
    setNotice(null);
    setProblem(null);
    try {
      await retry.mutateAsync(contentId);
      if (!mounted.current) return;
      const first = await failures.refetch();
      // A refresh that failed keeps the old list, which says nothing about this retry.
      const fresh = first.isError ? null : (first.data ?? null);
      // The tab was left while waiting: nothing more is scheduled for a screen that has gone.
      if (!mounted.current) return;
      // Missing from the list only means the job hasn't finished: just a failure is an answer this early.
      const outcome = fresh && fresh.some((e) => e.contentId === contentId) ? describeRetryOutcome(fresh, contentId, before) : null;
      if (outcome?.resolved) {
        setNotice(outcome.message);
        stop(contentId);
      } else {
        setNotice("Retry started - the result will show up here in about a minute.");
        timers.current.push(
          setTimeout(() => {
            void (async () => {
              const second = await failures.refetch();
              const again = second.isError ? null : (second.data ?? null);
              if (again) {
                const result = describeRetryOutcome(again, contentId, before);
                setNotice(result.resolved ? result.message : "Still checking - this is taking longer than usual. Refresh in a bit to see the result.");
              } else if (mounted.current) {
                setNotice("Couldn't check the result just now. Use Refresh in a bit to see it.");
              }
              stop(contentId);
            })();
          }, RETRY_CHECK_AFTER_MS),
        );
      }
    } catch (error) {
      setProblem(error instanceof HttpError && error.status === 429 ? "Too many retries. Please try again in a minute." : "Couldn't retry this content. Please try again in a moment.");
      stop(contentId);
    }
  };

  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: "flex-start", justifyContent: "space-between", gap: 2, mb: 3, flexWrap: "wrap" }}>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 640 }}>
          Content Smart Search has confirmed it failed to index. Indexed content, and content still indexing normally, never shows up here.
        </Typography>
        <Button variant="outlined" startIcon={failures.isFetching ? <CircularProgress size={16} /> : <RefreshCwIcon size={16} />} onClick={() => void failures.refetch()} disabled={failures.isFetching}>Refresh</Button>
      </Stack>

      {off && <Alert severity="info">Smart Search is switched off, so there is nothing to show here.</Alert>}
      {problem && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setProblem(null)}>{problem}</Alert>}
      {failures.isError && !off && <Alert severity="error" sx={{ mb: 2 }}>Couldn&apos;t load the list right now. Please try again in a moment.</Alert>}
      {notice && <Alert severity="info" sx={{ mb: 2 }} onClose={() => setNotice(null)}>{notice}</Alert>}

      {failures.isPending && !off ? (
        <Box aria-busy="true" aria-label="Loading the list">{[0, 1, 2].map((k) => <Skeleton key={k} variant="rectangular" height={88} sx={{ mb: 1.5, borderRadius: "14px" }} />)}</Box>
      ) : !off && !failures.isError && entries.length === 0 ? (
        <Stack sx={{ alignItems: "center", textAlign: "center", py: 6, gap: 1 }}>
          <SearchCheckIcon size={36} aria-hidden />
          <Typography variant="h6" sx={{ fontWeight: 600 }}>Nothing is unindexed</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 380 }}>Everything Smart Search has been asked to index is either indexed or still working on it.</Typography>
        </Stack>
      ) : (
        <>
          {shown.map((entry) => {
            const busy = retrying.has(entry.contentId);
            const when = checkedAt(entry.updatedOn);
            const open = openTargetOf({ contentLink: entry.contentLink });
            const path = pagePathFrom(entry.routePath);
            return (
              <Card key={entry.contentId} variant="outlined" sx={{ p: 2, mb: 1.5 }}>
                <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2, alignItems: { sm: "center" } }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" sx={{ alignItems: "center", gap: 1, flexWrap: "wrap", mb: 0.5 }}>
                      <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{entry.description || "(No title)"}</Typography>
                      <HiddenMarks contentHidden={entry.contentHidden} pageHidden={entry.pageHidden} />
                      {open && <Chip size="small" variant="outlined" label="Open content" component="a" href={open} target="_blank" rel="noopener noreferrer" clickable />}
                      {path && <Chip size="small" variant="outlined" label="Go to page" component={Link} to={flightDeckPagePath(path)} clickable />}
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5, overflowWrap: "anywhere" }}>{entry.errorMessage}</Typography>
                    <Tooltip title={when.exact}><Typography variant="caption" color="text.disabled">Last checked {when.relative}</Typography></Tooltip>
                  </Box>
                  <Button variant="outlined" size="small" startIcon={busy ? <CircularProgress size={14} /> : <RotateCcwIcon size={14} />} disabled={busy} onClick={() => void handleRetry(entry.contentId)} aria-label={`Retry ${entry.description || "this content"}`}>{busy ? "Retrying..." : "Retry"}</Button>
                </Stack>
              </Card>
            );
          })}
          {pageCount > 1 && <Stack sx={{ alignItems: "center", mt: 2 }}><Pagination count={pageCount} page={shownPage} onChange={(_, v) => setPage(v)} /></Stack>}
        </>
      )}
    </Box>
  );
}
