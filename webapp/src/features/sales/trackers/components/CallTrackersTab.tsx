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


import { useEffect, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router";
import {
  alpha,
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  Link,
  Paper,
  Skeleton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { ExternalLinkIcon, EyeIcon, FileTextIcon, PlayIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import { HttpError } from "@api/http";
import { describeError } from "@features/sales/util/salesError";
import { TRACKERS_PATH } from "@features/sales/util/salesPaths";
import { formatOffset } from "@features/sales/api/salesTypes";
import { libraryPath, smartSearchSourceName } from "@features/sales/smartSearch/smartSearchPaths";
import { isSmartSearchBackendConfigured } from "@config/apiConfig";
import { useSmartSearchSourcesFor } from "@features/sales/smartSearch/api/useSmartSearch";
import PreviewPanel from "@features/sales/smartSearch/components/PreviewPanel";
import CheckingChip from "./CheckingChip";
import MarkedText from "./MarkedText";
import type { CallTracker, CallTrackers, TrackerMention, TrackerType } from "../types";
import { useTrackerOpened } from "../api/useTrackers";
import { mergeMaterials, topMaterials, type RelatedMaterial } from "../util/relatedMaterials";
import { countBySide, filterByKeyword, filterBySide, ROLE_LABEL, type SideFilter } from "../util/trackerText";

/** Said on a private tracker's chip: what "Private" means to the person reading it. */
const PRIVATE_HINT = "Only you can see this tracker";

/** The most keywords searched for one tracker's materials, so a tracker with many keywords stays a few searches. */
const MAX_MATERIAL_KEYWORDS = 4;

/** The rows shown under "From Flight Deck". */
const MATERIAL_LIMIT = 4;

/**
 * The answer of one keyword's search that may be shown. A failed refetch keeps the earlier answer, which is
 * still good for a passing failure (network, server error, rate limit), but not once Flight Deck has refused
 * the user (401 or 403): then nothing of it is shown, as the Library shows no results either.
 */
function usableData<T>(search: { data?: T; error: unknown }): T | undefined {
  const refused = search.error instanceof HttpError && (search.error.status === 401 || search.error.status === 403);
  return refused ? undefined : search.data;
}

/** Chip groups on the tab, in this order; a type with no tracker in the call is not shown. */
const TYPE_GROUPS: readonly { type: TrackerType; label: string }[] = [
  { type: "COMPETITOR", label: "Competitors" },
  { type: "PRODUCT", label: "Products" },
  { type: "TOPIC", label: "Topics" },
  { type: "OBJECTION", label: "Objections" },
];

/** A dot colour per tracker so a chip and its place on the page read together; they repeat after eight. */
const DOT_COLORS = ["#FF3900", "#7C5CFF", "#2BB3A3", "#F5A524", "#2F5BD3", "#D6336C", "#5C940D", "#868E96"];

/**
 * The call page's Trackers tab. A chip per tracker whose keywords came up in this call (grouped by
 * type, with its mention count) picks one; its card lists every mention (when, who said it, the
 * line with the keyword marked) with a way to play the recording from that moment, and a link to
 * every call the tracker found in Trackers. Beside it, the Flight Deck items that come up for the
 * picked tracker's keywords, found through the Ask Sales search for the tracker on show only (one
 * search per keyword that came up, a few at most), so opening a call does not search for every
 * tracker on it.
 *
 * Matching is by words, not meaning, so the tab says so where nothing came up; a call's mentions
 * arrive soon after its transcript is stored; and a tracker still being checked against past calls
 * carries a chip, as its mentions may be out of date.
 */
export default function CallTrackersTab({
  data,
  isLoading,
  error,
  onRetry,
  onSeek,
}: {
  data: CallTrackers | undefined;
  isLoading: boolean;
  error: unknown;
  onRetry?: () => void;
  /** Plays the recording from a mention's moment. */
  onSeek: (mention: TrackerMention) => void;
}) {
  const [pickedId, setPickedId] = useState<number | null>(null);
  // A link from the Trackers page names the tracker to open on (?tracker=).
  const [params] = useSearchParams();
  const linkedParam = params.get("tracker") ?? "";
  const linkedId = Number(linkedParam);
  // Empty or not a number counts as no tracker named.
  const linkNamed = linkedParam.trim() !== "" && Number.isInteger(linkedId);
  const [side, setSide] = useState<SideFilter>("ALL");

  if (isLoading) {
    return (
      <Stack spacing={1}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} variant="text" />
        ))}
      </Stack>
    );
  }
  if (error) {
    return (
      <Alert
        severity="error"
        action={
          onRetry ? (
            <Button color="inherit" size="small" onClick={onRetry}>
              Retry
            </Button>
          ) : undefined
        }
      >
        {describeError(error)}
      </Alert>
    );
  }
  const trackers = data?.trackers ?? [];
  if (trackers.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        None of the tracked keywords came up in this call. Trackers match the words that are listed,
        not what was meant, and a new call shows its mentions soon after its transcript is stored.
      </Typography>
    );
  }

  // The one picked here, else the linked one if the call has it, else the first.
  const picked =
    trackers.find((t) => t.tracker.id === pickedId) ?? trackers.find((t) => t.tracker.id === linkedId) ?? trackers[0];
  // The link names a tracker this call does not list: it has no mentions here, or the viewer cannot see it.
  const linkMissing = linkNamed && !trackers.some((t) => t.tracker.id === linkedId);
  const colorOf = (entry: CallTracker) => DOT_COLORS[trackers.indexOf(entry) % DOT_COLORS.length];
  const mentionTotal = trackers.reduce((n, t) => n + t.count, 0);
  const byCustomer = trackers.reduce((n, t) => n + t.mentions.filter((m) => m.authorRole === "CUSTOMER").length, 0);

  return (
    <Stack spacing={2.5}>
      {linkMissing && (
        <Alert severity="info">
          The tracker in the link has no mentions in this call, or it is not available to you. Showing{" "}
          {picked.tracker.name} instead.
        </Alert>
      )}
      <Typography variant="body2" color="text.secondary">
        <b>{trackers.length}</b> {trackers.length === 1 ? "tracker" : "trackers"} · <b>{mentionTotal}</b>{" "}
        {mentionTotal === 1 ? "mention" : "mentions"} · <b>{byCustomer}</b> by the {ROLE_LABEL.CUSTOMER.toLowerCase()}
      </Typography>

      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 2.5 }}>
        {TYPE_GROUPS.map(({ type, label }) => {
          const group = trackers.filter((t) => t.tracker.type === type);
          if (group.length === 0) return null;
          return (
            <Stack key={type} spacing={0.75}>
              <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.5 }}>
                {label}
              </Typography>
              <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                {group.map((entry) => (
                  <Chip
                    key={entry.tracker.id}
                    label={`${entry.tracker.name} · ${entry.count}`}
                    icon={
                      <Box
                        component="span"
                        sx={{
                          width: 8,
                          height: 8,
                          borderRadius: "2px",
                          bgcolor: entry === picked ? "common.white" : colorOf(entry),
                          ml: "10px !important",
                        }}
                      />
                    }
                    color={entry === picked ? "primary" : "default"}
                    variant={entry === picked ? "filled" : "outlined"}
                    onClick={() => setPickedId(entry.tracker.id)}
                    aria-pressed={entry === picked}
                    aria-label={`${entry.tracker.name} tracker, ${entry.count} ${
                      entry.count === 1 ? "mention" : "mentions"
                    }`}
                  />
                ))}
              </Stack>
            </Stack>
          );
        })}
      </Stack>

      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 2.5, alignItems: "flex-start" }}>
        <Box sx={{ flex: "1 1 460px", minWidth: 0 }}>
          {/* Keyed so the keyword filter starts over for each tracker, and for each call. */}
          <TrackerCard
            key={`${data?.meetingId}-${picked.tracker.id}`}
            entry={picked}
            side={side}
            onSide={setSide}
            onSeek={onSeek}
          />
        </Box>
        <Box sx={{ flex: "1 1 320px", maxWidth: 480, minWidth: 0 }}>
          <RelatedMaterials key={picked.tracker.id} entry={picked} />
        </Box>
      </Stack>
    </Stack>
  );
}

/** One tracker's mentions in the call, with who said it and, when it has several, a keyword filter. */
function TrackerCard({
  entry,
  side,
  onSide,
  onSeek,
}: {
  entry: CallTracker;
  side: SideFilter;
  onSide: (side: SideFilter) => void;
  onSeek: (mention: TrackerMention) => void;
}) {
  const { tracker, keywords, mentions } = entry;
  const [picked, setKeyword] = useState<string | null>(null);
  // A refresh can drop the picked keyword from the list, so the filter only applies while it is listed.
  const keyword = picked !== null && keywords.some((k) => k.keyword === picked) ? picked : null;
  const byKeyword = filterByKeyword(mentions, keyword);
  // The counts follow the keyword filter, so Everyone is always the sum of the sides shown.
  const counts = countBySide(byKeyword);
  // Unknown is offered only when the call has a mention from a speaker whose side could not be told.
  const hasUnknown = mentions.some((m) => m.authorRole === "UNKNOWN");
  // After a refresh the Unknown mentions may be gone; the filter then starts over rather than show nothing.
  const activeSide: SideFilter = side === "UNKNOWN" && !hasUnknown ? "ALL" : side;
  const shown = filterBySide(byKeyword, activeSide);
  // The stored choice is reset too, so Unknown mentions coming back later are not selected unasked.
  useEffect(() => {
    if (side === "UNKNOWN" && !hasUnknown) onSide("ALL");
  }, [side, hasUnknown, onSide]);

  return (
    <Paper variant="outlined" component="section" aria-label={`${tracker.name} tracker`} sx={{ overflow: "hidden" }}>
      <Stack direction="row" sx={{ flexWrap: "wrap", alignItems: "center", gap: 1.5, px: 2.5, py: 1.75 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          {tracker.name}{" "}
          <Typography component="span" variant="body2" color="text.secondary">
            · {entry.count} {entry.count === 1 ? "mention" : "mentions"} in this call
          </Typography>
        </Typography>
        {tracker.scanPending && <CheckingChip />}
        {tracker.scope === "PRIVATE" && (
          <Tooltip title={PRIVATE_HINT}>
            <Chip size="small" variant="outlined" label="Private" aria-label={`Private tracker. ${PRIVATE_HINT}`} />
          </Tooltip>
        )}
        <Link
          component={RouterLink}
          to={`${TRACKERS_PATH}?tracker=${tracker.id}`}
          variant="caption"
          underline="hover"
          sx={{ fontWeight: 700 }}
        >
          All {tracker.name} calls in Trackers →
        </Link>
        <Stack direction="row" spacing={1} sx={{ ml: "auto", alignItems: "center" }}>
          <Typography variant="overline" color="text.secondary">
            Said by
          </Typography>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={activeSide}
            onChange={(_, next: SideFilter | null) => {
              if (next !== null) onSide(next);
            }}
            aria-label="Who said it"
            sx={{ "& .MuiToggleButton-root": { textTransform: "none", px: 1.5 } }}
          >
            <ToggleButton value="ALL">Everyone {counts.ALL}</ToggleButton>
            <ToggleButton value="CUSTOMER">
              {ROLE_LABEL.CUSTOMER} {counts.CUSTOMER}
            </ToggleButton>
            <ToggleButton value="WSO2">
              {ROLE_LABEL.WSO2} {counts.WSO2}
            </ToggleButton>
            {hasUnknown && (
              <ToggleButton value="UNKNOWN">
                {ROLE_LABEL.UNKNOWN} {counts.UNKNOWN}
              </ToggleButton>
            )}
          </ToggleButtonGroup>
        </Stack>
      </Stack>

      {keywords.length > 1 && (
        <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5, px: 2.5, pb: 1.5 }}>
          {keywords.map((k) => (
            <Chip
              key={k.keyword}
              size="small"
              label={`${k.keyword} · ${k.count}`}
              color={keyword === k.keyword ? "primary" : "default"}
              variant={keyword === k.keyword ? "filled" : "outlined"}
              onClick={() => setKeyword(keyword === k.keyword ? null : k.keyword)}
              aria-pressed={keyword === k.keyword}
            />
          ))}
        </Stack>
      )}

      {shown.length === 0 ? (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ px: 2.5, py: 2, borderTop: 1, borderColor: "divider" }}
        >
          No mention matches this filter.
        </Typography>
      ) : (
        shown.map((mention) => (
          <MentionRow
            key={`${mention.transcriptName}:${mention.line}`}
            mention={mention}
            exclusions={tracker.exclusions ?? []}
            onSeek={onSeek}
          />
        ))
      )}
    </Paper>
  );
}

function MentionRow({
  mention,
  exclusions,
  onSeek,
}: {
  mention: TrackerMention;
  exclusions: readonly string[];
  onSeek: (mention: TrackerMention) => void;
}) {
  const customer = mention.authorRole === "CUSTOMER";
  const role = mention.authorRole !== "UNKNOWN" ? ROLE_LABEL[mention.authorRole] : null;
  return (
    <Stack
      direction="row"
      spacing={2}
      sx={{ alignItems: "flex-start", px: 2.5, py: 2, borderTop: 1, borderColor: "divider" }}
    >
      <Button
        variant="outlined"
        color="inherit"
        size="small"
        onClick={() => onSeek(mention)}
        aria-label={`Play from ${formatOffset(mention.offsetSeconds)}, ${mention.speaker}`}
        startIcon={<PlayIcon size={10} />}
        sx={{ flexShrink: 0, fontFamily: "monospace", fontWeight: 600, minWidth: 0 }}
      >
        {formatOffset(mention.offsetSeconds)}
      </Button>
      <Stack spacing={1} sx={{ minWidth: 0, flex: 1, alignItems: "flex-start" }}>
        <Chip
          size="small"
          color={customer ? "warning" : role ? "info" : "default"}
          variant="outlined"
          label={role ? `${role} · ${mention.speaker}` : mention.speaker}
          sx={{ height: 22, fontSize: "0.68rem", fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase" }}
        />
        <Typography variant="body1" sx={{ overflowWrap: "anywhere", lineHeight: 1.55 }}>
          <MarkedText text={mention.text} keywords={mention.keywords} exclusions={exclusions} />
        </Typography>
      </Stack>
    </Stack>
  );
}

/**
 * "From Flight Deck": the top items of the Ask Sales search for the tracker's keywords, each to
 * preview without leaving the call or to open, and a way on to the full search. Every keyword that
 * came up in the call is searched (the first few, see MAX_MATERIAL_KEYWORDS), as no one of them is
 * more telling than another, and the results are taken in turn, the best of each keyword first.
 * A tracker with no keyword listed is searched by its name.
 *
 * Opening a preview counts as opening the item. The preview is a dialog over the page, so the
 * recording and the tab on show are left as they are.
 */
function RelatedMaterials({ entry }: { entry: CallTracker }) {
  const sourceName = smartSearchSourceName();
  // One search per keyword however it is spelled ("API Manager" and "API manager"), the first spelling kept.
  const distinct = new Map<string, string>();
  for (const { keyword } of entry.keywords) {
    const key = keyword.trim().toLowerCase();
    if (key !== "" && !distinct.has(key)) distinct.set(key, keyword);
  }
  const searched = [...distinct.values()].slice(0, MAX_MATERIAL_KEYWORDS);
  const keywords = searched.length > 0 ? searched : [entry.tracker.name];
  const searches = useSmartSearchSourcesFor(keywords);
  const [previewing, setPreviewing] = useState<RelatedMaterial | null>(null);
  const reportOpened = useTrackerOpened();
  const materials = mergeMaterials(
    searches.map((search, i) => topMaterials(usableData(search), keywords[i], MATERIAL_LIMIT)),
    MATERIAL_LIMIT,
  );
  const named = keywords.join(", ");
  // Rows already found are shown while another keyword is still being searched.
  const isLoading = materials.length === 0 && searches.some((s) => s.isLoading);
  // A failure only counts when no search answered.
  const failed = materials.length === 0 && searches.every((s) => s.error && !usableData(s));
  // A keyword whose search failed was not looked up, so it is not reported as having nothing.
  const unsearched = keywords.filter((_, i) => searches[i].error && !usableData(searches[i]));
  const answered = keywords.filter((_, i) => !(searches[i].error && !usableData(searches[i])));
  const quoted = (list: readonly string[]) => list.map((k) => `“${k}”`).join(", ");

  const preview = (material: RelatedMaterial) => {
    setPreviewing(material);
    // Counted once per opening, and not waited for.
    reportOpened(entry.tracker.id);
  };

  return (
    <Paper variant="outlined" component="aside" aria-label={`From ${sourceName}`} sx={{ p: 2.5 }}>
      <Stack spacing={2}>
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
          <Box
            sx={{
              width: 28,
              height: 28,
              borderRadius: 1,
              bgcolor: "#121E3B",
              color: "#FF5800",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: 13,
            }}
          >
            {sourceName.charAt(0)}
          </Box>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.3 }}>
              From {sourceName}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Matched to <b>{named}</b>
              {materials.length > 0
                ? ` · ${materials.length} ${materials.length === 1 ? "resource" : "resources"}`
                : ""}
            </Typography>
          </Box>
        </Stack>

        {!isSmartSearchBackendConfigured() ? (
          <Typography variant="body2" color="text.secondary">
            {sourceName} search isn&apos;t connected yet. Set <code>ONE_WSO2_SMART_SEARCH_BACKEND_URL</code> in{" "}
            <code>public/config.js</code> and reload.
          </Typography>
        ) : isLoading ? (
          <Stack spacing={1}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} variant="rounded" height={56} />
            ))}
          </Stack>
        ) : failed ? (
          <Typography variant="body2" color="text.secondary">
            {sourceName} search is not available right now.
          </Typography>
        ) : materials.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Nothing found for {quoted(answered)} in {sourceName}.
            {unsearched.length > 0 && ` Couldn't search ${quoted(unsearched)}.`}
          </Typography>
        ) : (
          <Stack spacing={1}>
            {materials.map((m, i) => (
              <Stack
                key={m.group.key}
                direction="row"
                spacing={1.5}
                sx={(theme) => ({
                  alignItems: "center",
                  minWidth: 0,
                  p: 1.25,
                  borderRadius: 1.5,
                  border: i === 0 ? 1.5 : 1,
                  borderColor: i === 0 ? "primary.main" : "divider",
                  bgcolor: i === 0 ? alpha(theme.palette.primary.main, 0.06) : "transparent",
                })}
              >
                <Box
                  sx={{
                    flex: "0 0 36px",
                    height: 36,
                    borderRadius: 1,
                    bgcolor: "action.hover",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <FileTextIcon size={16} />
                </Box>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>
                    {m.title}
                  </Typography>
                  {m.kind && (
                    <Typography variant="caption" color="text.secondary">
                      {m.kind}
                    </Typography>
                  )}
                </Box>
                <Tooltip title="Quick preview">
                  <IconButton size="small" onClick={() => preview(m)} aria-label={`Preview ${m.title}`}>
                    <EyeIcon size={16} />
                  </IconButton>
                </Tooltip>
                <Tooltip title={`Open in ${sourceName}`}>
                  <IconButton
                    size="small"
                    component="a"
                    href={m.link}
                    onClick={() => reportOpened(entry.tracker.id)}
                    // A middle-click opens the link in a new tab without a click event.
                    onAuxClick={(e) => e.button === 1 && reportOpened(entry.tracker.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open ${m.title} in ${sourceName}`}
                  >
                    <ExternalLinkIcon size={16} />
                  </IconButton>
                </Tooltip>
              </Stack>
            ))}
          </Stack>
        )}
        {materials.length > 0 && unsearched.length > 0 && (
          <Typography variant="caption" color="text.secondary">
            Couldn&apos;t search {quoted(unsearched)}.
          </Typography>
        )}

        <Typography variant="caption" color="text.secondary">
          Not the right match? Search {sourceName} for{" "}
          {keywords.map((k, i) => (
            <span key={k}>
              {i > 0 && ", "}
              <Link component={RouterLink} to={libraryPath(k)} underline="hover">
                “{k}”
              </Link>
            </span>
          ))}
        </Typography>
      </Stack>
      {previewing && (
        <Dialog
          open
          onClose={() => setPreviewing(null)}
          fullWidth
          maxWidth="md"
          aria-labelledby="flight-deck-preview-title"
        >
          <DialogTitle id="flight-deck-preview-title" sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <Box component="span" sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
              {previewing.title}
            </Box>
            <IconButton size="small" onClick={() => setPreviewing(null)} aria-label="Close preview">
              <XIcon size={18} />
            </IconButton>
          </DialogTitle>
          <DialogContent>
            <PreviewPanel group={previewing.group} passage={previewing.passage} />
          </DialogContent>
        </Dialog>
      )}
    </Paper>
  );
}
