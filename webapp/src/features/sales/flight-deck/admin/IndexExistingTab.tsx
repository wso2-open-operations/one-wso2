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
import { HttpError } from "@api/http";
import { Alert, Box, Button, Card, Chip, CircularProgress, Divider, IconButton, MenuItem, Skeleton, Stack, TextField, Tooltip, Typography } from "@wso2/oxygen-ui";
import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon, CloudIcon, FileSpreadsheetIcon, FileTextIcon, GraduationCapIcon, LinkIcon, PresentationIcon, RefreshCwIcon, UploadIcon, type LucideIcon } from "@wso2/oxygen-ui-icons-react";
import { isSmartSearchOff, useIndexStatus, useRetryIndex, useStartIndexAll } from "../api/useSmartSearchAdmin";
import { flightDeckPagePath, pagePathFrom } from "../flightDeckPaths";
import { openTargetOf } from "../util/contentLook";
import { CONTENT_TYPES, LINK_KINDS } from "./contentForm";
import HiddenMarks from "./HiddenMarks";
import ReindexDialog from "./ReindexDialog";
import ReindexProgressAlert from "./ReindexProgressAlert";
import { serverReason } from "./serverReason";
import { dayStartSeconds, indexedAtText, indexEverythingMessage, localDateText, positiveCount, previewWindow, reindexFinishedMessage, reindexStartedMessage, STATUS_META, STATUS_ORDER, STATUS_PAGE_SIZE, type IndexStatus, type IndexStatusItem, type ReindexProgress, type ReindexStartAnswer } from "./smartSearchAdmin";

const TYPE_ICON: Record<string, LucideIcon> = { slides: PresentationIcon, external: LinkIcon, lms: GraduationCapIcon, salesforce: CloudIcon, gsheet: FileSpreadsheetIcon };
const typeLabel = (type: string): string => CONTENT_TYPES.find((t) => t.value === type)?.label ?? type;
// YouTube content is never indexed (Smart Search can't read it), so it is not offered as a filter.
const FILTER_TYPES = CONTENT_TYPES.filter((t) => t.value !== "youtube");
// What is never indexed, so there is nothing to index again: videos on YouTube and the tiles that only link to a page.
const NEVER_INDEXED_TYPES = ["youtube", "route_content"];

export default function IndexExistingTab() {
  const [contentType, setContentType] = useState("");
  const [contentSubtype, setContentSubtype] = useState("");
  const [status, setStatus] = useState<IndexStatus | "">("");
  // Narrows the list only: hidden means switched off or on a hidden page, published means neither.
  const [visibility, setVisibility] = useState<"" | "hidden" | "published">("");
  // When it was last indexed: from a day on, or before it (including what was never indexed). For checking that everything is up to date.
  const [indexedMode, setIndexedMode] = useState<"" | "after" | "before">("");
  const [indexedDate, setIndexedDate] = useState("");
  const [pageSizeText, setPageSizeText] = useState("");
  const [limitText, setLimitText] = useState("");
  const [page, setPage] = useState(1);
  const [pageText, setPageText] = useState("1");
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reindexOpen, setReindexOpen] = useState(false);
  // After starting, a run is shown as going until a list read after that says otherwise.
  const [startedAfter, setStartedAfter] = useState<number | null>(null);
  const start = useStartIndexAll();
  const retry = useRetryIndex();
  // The item being indexed again right now, so its button shows it and cannot be pressed twice.
  const [retryingId, setRetryingId] = useState<number | null>(null);

  // Looking at failed content means the button retries it; otherwise it only acts on content never tried.
  const retryingFailed = status === "failed";
  const alreadyIndexedView = status === "indexed";
  const previewing = limitText !== "";
  const pageSize = pageSizeText ? Number(pageSizeText) : STATUS_PAGE_SIZE;
  // The list of what is being indexed, or waiting to be, and the preview of a run, are not about when something was indexed.
  const dateFilterBlocked = previewing || status === "in_progress" || status === "queued";
  const dayStart = indexedMode !== "" && !dateFilterBlocked ? dayStartSeconds(indexedDate) : null;
  const query = useIndexStatus({
    contentType, contentSubtype, status: previewing && !retryingFailed ? "not_started" : status, visibility, sort: previewing ? "oldest" : "newest", page, count: pageSize,
    indexedFrom: dayStart !== null && indexedMode === "after" ? dayStart : undefined,
    indexedBefore: dayStart !== null && indexedMode === "before" ? dayStart : undefined,
  });
  // The rows kept from the last request while a new one loads are in another order, so they are never shown as the batch.
  const previewLoading = previewing && (query.isPlaceholderData || query.isPending);
  const raw = previewLoading ? undefined : query.data;
  const data = raw ? (previewing ? previewWindow(raw, Number(limitText), pageSize) : raw) : undefined;
  // A list that has not loaded at all (dataUpdatedAt is 0) says nothing either way, so it cannot keep a run shown as going.
  const running = Boolean(data?.running) || (startedAfter !== null && query.dataUpdatedAt > 0 && query.dataUpdatedAt <= startedAfter);
  const off = isSmartSearchOff(query.error);

  // When indexing everything again ends, say so: the progress bar just disappears, and what it reached would otherwise be lost. Only an
  // answer fetched AFTER the run was seen can say it is over: an older saved answer (from a filter looked at before the run started) and
  // the one kept while a new one loads show no progress either.
  const lastReindex = useRef<{ progress: ReindexProgress; seenAt: number } | null>(null);
  useEffect(() => {
    const now = data?.reindex ?? null;
    if (now) {
      lastReindex.current = { progress: now, seenAt: query.dataUpdatedAt };
      return;
    }
    const seen = lastReindex.current;
    if (seen && data && !data.running && !query.isFetching && !query.isPlaceholderData && query.dataUpdatedAt > seen.seenAt) {
      setMessage(reindexFinishedMessage(seen.progress));
      lastReindex.current = null;
    }
  }, [data, query.dataUpdatedAt, query.isFetching, query.isPlaceholderData]);

  const filtered = (change: () => void) => {
    change();
    setPage(1);
    setPageText("1");
  };
  const goTo = (target: number) => {
    const clamped = Math.min(Math.max(1, Math.floor(target) || 1), data?.totalPages ?? 1);
    setPage(clamped);
    setPageText(String(clamped));
  };

  const indexEverything = async () => {
    setProblem(null);
    setMessage(null);
    try {
      const started = await start.mutateAsync({ contentType, contentSubtype, maxCount: limitText ? Number(limitText) : undefined, retryFailed: retryingFailed, visibility });
      setMessage(indexEverythingMessage(started, retryingFailed, limitText));
      // From previewing what is about to be indexed to watching what is happening: otherwise the list stays on "not started" and what was just sent drops out of it.
      const alreadyWatching = limitText === "" && status === "in_progress" && page === 1;
      setStartedAfter(Date.now());
      setLimitText("");
      setStatus("in_progress");
      setPage(1);
      setPageText("1");
      if (alreadyWatching) void query.refetch();
    } catch (error) {
      setProblem(serverReason(error, "Couldn't start indexing right now. Please try again in a moment."));
    }
  };

  // Indexes one item again: its old entry is removed and a new one is made from what the item is now. The same retry the Unindexed Content tab has.
  const indexOne = async (item: IndexStatusItem) => {
    setRetryingId(item.contentId);
    setProblem(null);
    try {
      await retry.mutateAsync(item.contentId);
      setMessage(`Started indexing "${item.description || "this item"}" again. It can take a minute, and it is not searchable until it is done. Click Refresh to see the result.`);
      void query.refetch();
    } catch (error) {
      setMessage(null);
      setProblem(error instanceof HttpError && error.status === 429 ? "Too many tries in a row. Please try again in a minute." : serverReason(error, "Couldn't index this item again right now. Please try again in a moment."));
    } finally {
      setRetryingId(null);
    }
  };

  const reindexStarted = (answer: ReindexStartAnswer) => {
    setReindexOpen(false);
    setProblem(null);
    setMessage(reindexStartedMessage(answer.items));
    // Shown as going until a list read after this says otherwise, as for any other run.
    setStartedAfter(Date.now());
    void query.refetch();
  };

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 680, mb: 3 }}>
        Index everything matching these filters at once. It runs in small batches in the background, so there&apos;s nothing to click repeatedly.
      </Typography>

      <Card variant="outlined" sx={{ mb: 3, overflow: "hidden" }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1, px: 2.5, py: 1.25, borderBottom: 1, borderColor: "divider", bgcolor: "action.hover" }}>
          <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 700 }}>Filters</Typography>
        </Stack>
        <Stack direction="row" sx={{ p: 2.5, gap: 2, flexWrap: "wrap", alignItems: "center" }}>
          <TextField select size="small" label="Content type" value={contentType} onChange={(e) => filtered(() => { setContentType(e.target.value); if (e.target.value !== "external") setContentSubtype(""); })} sx={{ minWidth: 180 }}>
            <MenuItem value="">All types</MenuItem>
            {FILTER_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
          </TextField>
          {contentType === "external" && (
            <TextField select size="small" label="Content subtype" value={contentSubtype} onChange={(e) => filtered(() => setContentSubtype(e.target.value))} sx={{ minWidth: 180 }}>
              <MenuItem value="">All kinds</MenuItem>
              {LINK_KINDS.map((k) => <MenuItem key={k.value} value={k.value}>{k.label}</MenuItem>)}
            </TextField>
          )}
          <TextField select size="small" label="Status" value={status} onChange={(e) => filtered(() => setStatus(e.target.value as IndexStatus | ""))} sx={{ minWidth: 160 }}>
            <MenuItem value="">All statuses</MenuItem>
            {STATUS_ORDER.map((s) => <MenuItem key={s} value={s}>{STATUS_META[s].label}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Visibility" value={visibility} onChange={(e) => filtered(() => setVisibility(e.target.value as "" | "hidden" | "published"))} sx={{ minWidth: 160 }}>
            <MenuItem value="">All</MenuItem>
            <MenuItem value="hidden">Hidden</MenuItem>
            <MenuItem value="published">Published</MenuItem>
          </TextField>
          <TextField
            select
            size="small"
            label="Last indexed"
            value={indexedMode}
            disabled={dateFilterBlocked}
            onChange={(e) => filtered(() => { const mode = e.target.value as "" | "after" | "before"; setIndexedMode(mode); if (mode !== "" && indexedDate === "") setIndexedDate(localDateText(0)); })}
            sx={{ minWidth: 190 }}
          >
            <MenuItem value="">Any time</MenuItem>
            <MenuItem value="after">On or after</MenuItem>
            <MenuItem value="before">Before (or never)</MenuItem>
          </TextField>
          {indexedMode !== "" && (
            <>
              <TextField size="small" type="date" label="Date" error={!dateFilterBlocked && dayStartSeconds(indexedDate) === null} helperText={!dateFilterBlocked && dayStartSeconds(indexedDate) === null ? "Pick a date" : undefined} value={indexedDate} disabled={dateFilterBlocked} onChange={(e) => filtered(() => setIndexedDate(e.target.value))} slotProps={{ inputLabel: { shrink: true } }} sx={{ width: 170 }} />
              <Chip size="small" variant="outlined" clickable label="Today" disabled={dateFilterBlocked} onClick={() => filtered(() => setIndexedDate(localDateText(0)))} />
              <Chip size="small" variant="outlined" clickable label="Yesterday" disabled={dateFilterBlocked} onClick={() => filtered(() => setIndexedDate(localDateText(1)))} />
            </>
          )}
          <TextField size="small" type="number" label="Items per page" placeholder={String(STATUS_PAGE_SIZE)} value={pageSizeText} onChange={(e) => filtered(() => setPageSizeText(positiveCount(e.target.value)))} sx={{ width: 140 }} slotProps={{ htmlInput: { min: 1 } }} />
          <TextField size="small" type="number" label="Max to index (optional)" placeholder="All" value={limitText} onChange={(e) => filtered(() => setLimitText(positiveCount(e.target.value)))} sx={{ width: 190 }} slotProps={{ htmlInput: { min: 1 } }} />
          <Box sx={{ flex: 1 }} />
          <Button variant="outlined" startIcon={query.isFetching ? <CircularProgress size={16} color="inherit" /> : <RefreshCwIcon size={16} />} onClick={() => void query.refetch()} disabled={query.isFetching}>Refresh</Button>
          {/* This button indexes what is not indexed yet. Looking at what is already indexed, it has nothing to do with what is shown. */}
          <Tooltip title={alreadyIndexedView ? "Everything shown here is already indexed. To index it again, use the Index again box below." : ""}>
            <span>
              <Button variant="contained" startIcon={start.isPending ? <CircularProgress size={16} color="inherit" /> : <UploadIcon size={16} />} onClick={() => void indexEverything()} disabled={start.isPending || running || off || previewLoading || alreadyIndexedView}>{running ? "Indexing..." : "Index everything"}</Button>
            </span>
          </Tooltip>
        </Stack>
      </Card>

      <Card variant="outlined" sx={{ mb: 3, p: 2.5 }}>
        <Stack direction={{ xs: "column", sm: "row" }} sx={{ gap: 2, alignItems: { sm: "center" } }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Index again</Typography>
            <Typography variant="body2" color="text.secondary">
              Index everything that can be indexed from scratch, so changed titles and documents are picked up. Search keeps working meanwhile. Use it only when many things changed at once.
            </Typography>
          </Box>
          <Button variant="outlined" color="warning" onClick={() => setReindexOpen(true)} disabled={running || off}>Index everything again…</Button>
        </Stack>
      </Card>
      {reindexOpen && <ReindexDialog onClose={() => setReindexOpen(false)} onStarted={reindexStarted} />}

      {off && <Alert severity="info" sx={{ mb: 2 }}>Smart Search is switched off, so there is nothing to index.</Alert>}
      {problem && <Alert severity="error" sx={{ mb: 2 }}>{problem}</Alert>}
      {query.isError && !off && <Alert severity="error" sx={{ mb: 2 }}>Couldn&apos;t load the list right now. Please try again in a moment.</Alert>}
      {message && <Alert severity="info" sx={{ mb: 2 }} onClose={() => setMessage(null)}>{message}</Alert>}
      {data?.reindex && <ReindexProgressAlert progress={data.reindex} onStopAsked={() => void query.refetch()} />}
      {running && !data?.reindex && <Alert severity="info" icon={<CircularProgress size={18} />} sx={{ mb: 2 }}>Still indexing - click Refresh to check progress.</Alert>}
      {previewing && !previewLoading && !alreadyIndexedView && <Alert severity="info" sx={{ mb: 2 }}>{retryingFailed ? `Showing the first ${limitText} failed items - this is what "Index everything" will retry if you click it now.` : `Showing the next ${limitText} items that haven't been indexed yet - this is what "Index everything" will index if you click it now.`}</Alert>}
      {dayStart !== null && <Alert severity="info" sx={{ mb: 2 }}>{indexedMode === "after" ? `Showing what was indexed on or after ${indexedDate}.` : `Showing what was indexed before ${indexedDate}, and what is not indexed at all: these are the ones that may not be up to date.`} The top "Index everything" button does not use this date filter.</Alert>}
      {indexedMode !== "" && dateFilterBlocked && <Alert severity="info" sx={{ mb: 2 }}>The indexed date filter is not used while you look at what is being indexed or waiting, or preview a run with a maximum.</Alert>}
      {visibility !== "" && <Alert severity="info" sx={{ mb: 2 }}>Hidden means the content is switched off, or the page it is on (or a page above it) is hidden. Published means neither. &quot;Index everything&quot; only acts on items with this visibility.</Alert>}
      {retryingFailed && !previewing && <Alert severity="info" sx={{ mb: 2 }}>&quot;Index everything&quot; will retry every failed item matching the type, subtype and visibility filters. Anything that still can&apos;t be indexed fails again with its reason.</Alert>}

      {(query.isPending || previewLoading) && !off ? (
        <Box aria-busy="true" aria-label="Loading the list">{[0, 1, 2, 3].map((k) => <Skeleton key={k} variant="rectangular" height={64} sx={{ mb: 1, borderRadius: "14px" }} />)}</Box>
      ) : data && data.items.length === 0 && !query.isError && !off ? (
        <Stack sx={{ alignItems: "center", textAlign: "center", py: 6, gap: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>Nothing matches these filters</Typography>
          <Typography variant="body2" color="text.secondary">No content matches this combination of filters.</Typography>
        </Stack>
      ) : data && data.items.length > 0 ? (
        <>
          <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.25, fontWeight: 700 }}>
            {data.totalCount}{data.countIsApproximate ? "+" : ""} {previewing ? "in this batch" : "total"}
          </Typography>
          <Card variant="outlined" sx={{ mb: 3, overflow: "hidden", opacity: query.isPlaceholderData ? 0.6 : 1 }}>
            {data.items.map((item, i) => {
              const Icon = TYPE_ICON[item.contentType] ?? FileTextIcon;
              const meta = STATUS_META[item.status];
              const open = openTargetOf({ contentLink: item.contentLink });
              const path = pagePathFrom(item.routePath);
              return (
                <Box key={item.contentId}>
                  {i > 0 && <Divider />}
                  <Stack direction={{ xs: "column", sm: "row" }} sx={{ p: 2, gap: 2, alignItems: { sm: "center" } }}>
                    <Box sx={{ width: 36, height: 36, borderRadius: "14px", display: "grid", placeItems: "center", bgcolor: "action.hover", flexShrink: 0 }}><Icon size={18} aria-hidden /></Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{item.description || "(No title)"}</Typography>
                      <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap", mt: 0.5 }}>
                        <Chip size="small" variant="outlined" label={typeLabel(item.contentType)} />
                        {item.contentSubtype && <Chip size="small" variant="outlined" label={item.contentSubtype} />}
                        <HiddenMarks contentHidden={item.contentHidden} pageHidden={item.pageHidden} />
                      </Stack>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>{item.indexedAt !== null ? `Indexed ${indexedAtText(item.indexedAt)}` : "Not indexed yet"}</Typography>
                      {item.status === "failed" && item.failureReason && <Typography variant="caption" color="error" sx={{ display: "block", mt: 0.5, overflowWrap: "anywhere" }}>{item.failureReason}</Typography>}
                    </Box>
                    <Chip size="small" color={meta.color} label={meta.label} />
                    {open && <Chip size="small" variant="outlined" label="Open" component="a" href={open} target="_blank" rel="noopener noreferrer" clickable />}
                    {path && <Chip size="small" variant="outlined" label="Go to page" component={Link} to={flightDeckPagePath(path)} clickable />}
                    {!NEVER_INDEXED_TYPES.includes(item.contentType) && (
                      <Button
                        size="small"
                        variant="outlined"
                        aria-label={`${item.status === "failed" ? "Retry" : "Index again"}: ${item.description || "this item"}`}
                        startIcon={retryingId === item.contentId ? <CircularProgress size={14} color="inherit" /> : <RefreshCwIcon size={14} />}
                        disabled={running || off || retryingId !== null || item.status === "in_progress" || item.status === "queued"}
                        onClick={() => void indexOne(item)}
                        sx={{ flexShrink: 0 }}
                      >
                        {item.status === "failed" ? "Retry" : "Index again"}
                      </Button>
                    )}
                  </Stack>
                </Box>
              );
            })}
          </Card>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center", gap: 0.5 }}>
            <Tooltip title="First page"><span><IconButton size="small" aria-label="First page" disabled={query.isFetching || data.page <= 1} onClick={() => goTo(1)}><ChevronsLeftIcon size={18} /></IconButton></span></Tooltip>
            <Tooltip title="Previous page"><span><IconButton size="small" aria-label="Previous page" disabled={query.isFetching || data.page <= 1} onClick={() => goTo(data.page - 1)}><ChevronLeftIcon size={18} /></IconButton></span></Tooltip>
            <Typography variant="body2" color="text.secondary" sx={{ px: 0.5 }}>Page</Typography>
            <TextField
              size="small"
              type="number"
              value={pageText}
              onChange={(e) => setPageText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") goTo(Number(pageText)); }}
              onBlur={() => goTo(Number(pageText))}
              disabled={query.isFetching}
              sx={{ width: 76 }}
              slotProps={{ htmlInput: { min: 1, max: data.totalPages, style: { textAlign: "center" }, "aria-label": "Page number" } }}
            />
            <Typography variant="body2" color="text.secondary" sx={{ px: 0.5 }}>of {data.totalPages}{data.countIsApproximate ? "+" : ""}</Typography>
            <Tooltip title="Next page"><span><IconButton size="small" aria-label="Next page" disabled={query.isFetching || data.page >= data.totalPages} onClick={() => goTo(data.page + 1)}><ChevronRightIcon size={18} /></IconButton></span></Tooltip>
            <Tooltip title="Last page"><span><IconButton size="small" aria-label="Last page" disabled={query.isFetching || data.page >= data.totalPages} onClick={() => goTo(data.totalPages)}><ChevronsRightIcon size={18} /></IconButton></span></Tooltip>
          </Stack>
        </>
      ) : null}
    </Box>
  );
}
