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
import { Link } from "react-router";
import { Alert, Box, Button, Card, Chip, CircularProgress, Divider, IconButton, MenuItem, Skeleton, Stack, TextField, Tooltip, Typography } from "@wso2/oxygen-ui";
import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon, CloudIcon, FileSpreadsheetIcon, FileTextIcon, GraduationCapIcon, LinkIcon, PresentationIcon, RefreshCwIcon, UploadIcon, type LucideIcon } from "@wso2/oxygen-ui-icons-react";
import { isSmartSearchOff, useIndexStatus, useStartIndexAll } from "../api/useSmartSearchAdmin";
import { flightDeckPagePath, pagePathFrom } from "../flightDeckPaths";
import { openTargetOf } from "../util/contentLook";
import { CONTENT_TYPES, LINK_KINDS } from "./contentForm";
import HiddenMarks from "./HiddenMarks";
import { serverReason } from "./serverReason";
import { indexEverythingMessage, positiveCount, previewWindow, STATUS_META, STATUS_ORDER, STATUS_PAGE_SIZE, type IndexStatus } from "./smartSearchAdmin";

const TYPE_ICON: Record<string, LucideIcon> = { slides: PresentationIcon, external: LinkIcon, lms: GraduationCapIcon, salesforce: CloudIcon, gsheet: FileSpreadsheetIcon };
const typeLabel = (type: string): string => CONTENT_TYPES.find((t) => t.value === type)?.label ?? type;
// YouTube content is never indexed (Smart Search can't read it), so it is not offered as a filter.
const FILTER_TYPES = CONTENT_TYPES.filter((t) => t.value !== "youtube");

export default function IndexExistingTab() {
  const [contentType, setContentType] = useState("");
  const [contentSubtype, setContentSubtype] = useState("");
  const [status, setStatus] = useState<IndexStatus | "">("");
  // Narrows the list only: hidden means switched off or on a hidden page, published means neither.
  const [visibility, setVisibility] = useState<"" | "hidden" | "published">("");
  const [pageSizeText, setPageSizeText] = useState("");
  const [limitText, setLimitText] = useState("");
  const [page, setPage] = useState(1);
  const [pageText, setPageText] = useState("1");
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // After starting, a run is shown as going until a list read after that says otherwise.
  const [startedAfter, setStartedAfter] = useState<number | null>(null);
  const start = useStartIndexAll();

  // Looking at failed content means the button retries it; otherwise it only acts on content never tried.
  const retryingFailed = status === "failed";
  const previewing = limitText !== "";
  const pageSize = pageSizeText ? Number(pageSizeText) : STATUS_PAGE_SIZE;
  const query = useIndexStatus({ contentType, contentSubtype, status: previewing && !retryingFailed ? "not_started" : status, visibility, sort: previewing ? "oldest" : "newest", page, count: pageSize });
  // The rows kept from the last request while a new one loads are in another order, so they are never shown as the batch.
  const previewLoading = previewing && (query.isPlaceholderData || query.isPending);
  const raw = previewLoading ? undefined : query.data;
  const data = raw ? (previewing ? previewWindow(raw, Number(limitText), pageSize) : raw) : undefined;
  const running = Boolean(data?.running) || (startedAfter !== null && query.dataUpdatedAt <= startedAfter);
  const off = isSmartSearchOff(query.error);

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
          <TextField size="small" type="number" label="Items per page" placeholder={String(STATUS_PAGE_SIZE)} value={pageSizeText} onChange={(e) => filtered(() => setPageSizeText(positiveCount(e.target.value)))} sx={{ width: 140 }} slotProps={{ htmlInput: { min: 1 } }} />
          <TextField size="small" type="number" label="Max to index (optional)" placeholder="All" value={limitText} onChange={(e) => filtered(() => setLimitText(positiveCount(e.target.value)))} sx={{ width: 190 }} slotProps={{ htmlInput: { min: 1 } }} />
          <Box sx={{ flex: 1 }} />
          <Button variant="outlined" startIcon={query.isFetching ? <CircularProgress size={16} color="inherit" /> : <RefreshCwIcon size={16} />} onClick={() => void query.refetch()} disabled={query.isFetching}>Refresh</Button>
          <Button variant="contained" startIcon={start.isPending ? <CircularProgress size={16} color="inherit" /> : <UploadIcon size={16} />} onClick={() => void indexEverything()} disabled={start.isPending || running || off || previewLoading}>{running ? "Indexing..." : "Index everything"}</Button>
        </Stack>
      </Card>

      {off && <Alert severity="info" sx={{ mb: 2 }}>Smart Search is switched off, so there is nothing to index.</Alert>}
      {problem && <Alert severity="error" sx={{ mb: 2 }}>{problem}</Alert>}
      {query.isError && !off && <Alert severity="error" sx={{ mb: 2 }}>Couldn&apos;t load the list right now. Please try again in a moment.</Alert>}
      {message && <Alert severity="info" sx={{ mb: 2 }} onClose={() => setMessage(null)}>{message}</Alert>}
      {running && <Alert severity="info" icon={<CircularProgress size={18} />} sx={{ mb: 2 }}>Still indexing - click Refresh to check progress.</Alert>}
      {previewing && !previewLoading && <Alert severity="info" sx={{ mb: 2 }}>{retryingFailed ? `Showing the first ${limitText} failed items - this is what "Index everything" will retry if you click it now.` : `Showing the next ${limitText} items that haven't been indexed yet - this is what "Index everything" will index if you click it now.`}</Alert>}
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
                      {item.status === "failed" && item.failureReason && <Typography variant="caption" color="error" sx={{ display: "block", mt: 0.5, overflowWrap: "anywhere" }}>{item.failureReason}</Typography>}
                    </Box>
                    <Chip size="small" color={meta.color} label={meta.label} />
                    {open && <Chip size="small" variant="outlined" label="Open" component="a" href={open} target="_blank" rel="noopener noreferrer" clickable />}
                    {path && <Chip size="small" variant="outlined" label="Go to page" component={Link} to={flightDeckPagePath(path)} clickable />}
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
