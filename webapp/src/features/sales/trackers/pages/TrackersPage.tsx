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


import { useMemo, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router";
import {
  alpha,
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  Link,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { PlayIcon, PlusIcon } from "@wso2/oxygen-ui-icons-react";
import SalesShell from "../../components/SalesShell";
import { isSalesBackendConfigured } from "../../api/useSalesData";
import { formatOffset, meetingCustomer } from "../../api/salesTypes";
import { useCallFilterOptions } from "../../echoCalls/api/useEchoCalls";
import { describeError, isForbidden } from "../../util/salesError";
import { formatDateTime, parseUtc } from "../../util/salesTime";
import { meetingPath } from "../../util/salesPaths";
import { useDeleteTracker, useTrackerCalls, useTrackerList, useUpdateTracker } from "../api/useTrackers";
import TrackerFormDialog from "../components/TrackerFormDialog";
import type { Tracker, TrackerCall } from "../types";
import { TRACKER_TYPES } from "../util/trackerForm";
import { markKeywords, ROLE_LABEL } from "../util/trackerText";

const PAGE_SIZE = 10;
/** The date part of `dd/MM/yyyy, HH:mm`. */
const formatDate = (value: string): string => formatDateTime(value).split(",")[0];
const typeLabel = (t: Tracker): string => TRACKER_TYPES.find((x) => x.value === t.type)?.label ?? t.type;

/**
 * Echo → Trackers. On the left the trackers Sales Enablement keeps; pick one and the right side
 * lists the past calls where its keywords came up, newest first, with the moments, each opening
 * the call at that point. Region and AM narrow the calls. Every sales user sees the same list.
 *
 * Making and changing is for a tracker admin only, and what may be changed is decided by the
 * backend (`canManage`, `canEdit`), not guessed here.
 */
export default function TrackersPage() {
  const [params, setParams] = useSearchParams();
  const list = useTrackerList();
  const forbidden = isForbidden(list.error);
  const all = useMemo(() => list.data?.trackers ?? [], [list.data]);
  const requested = Number(params.get("tracker"));
  const selected = all.find((t) => t.id === requested) ?? all[0] ?? null;
  const [form, setForm] = useState<{ tracker?: Tracker } | null>(null);

  const select = (id: number) => setParams({ tracker: String(id) }, { replace: true });

  return (
    <SalesShell
      title="Trackers"
      subtitle="Where the keywords Sales Enablement chose came up in calls."
      configured={isSalesBackendConfigured()}
      configKey="ONE_WSO2_REVOPS_BACKEND_URL"
      forbidden={forbidden}
    >
      {list.isLoading ? (
        <Skeleton variant="rectangular" sx={{ width: "100%", height: 320, borderRadius: 1 }} />
      ) : list.error && !forbidden ? (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void list.refetch()}>
              Retry
            </Button>
          }
        >
          {describeError(list.error)}
        </Alert>
      ) : (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", lg: "minmax(260px, 340px) minmax(0, 1fr)" },
            gap: 3,
            alignItems: "start",
          }}
        >
          <Paper variant="outlined" sx={{ p: 2 }}>
            <TrackerGroup
              title="Trackers"
              trackers={all}
              selectedId={selected?.id ?? null}
              onSelect={select}
              empty="Sales Enablement has not added any yet."
              onNew={list.data?.canManage ? () => setForm({}) : undefined}
            />
          </Paper>

          {selected ? (
            <TrackerResults
              key={selected.id}
              tracker={selected}
              onEdit={() => setForm({ tracker: selected })}
              onGone={() => setParams({}, { replace: true })}
            />
          ) : (
            <Paper variant="outlined" sx={{ p: 3 }}>
              <Typography variant="body2" color="text.secondary">
                No tracker to show yet.
              </Typography>
            </Paper>
          )}
        </Box>
      )}

      {form && (
        <TrackerFormDialog
          tracker={form.tracker}
          onClose={() => setForm(null)}
          onSaved={(saved) => {
            setForm(null);
            select(saved.id);
          }}
        />
      )}
    </SalesShell>
  );
}

function TrackerGroup({
  title,
  trackers,
  selectedId,
  onSelect,
  empty,
  onNew,
}: {
  title: string;
  trackers: Tracker[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  empty: string;
  onNew?: () => void;
}) {
  return (
    <Box component="section" aria-label={title}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
        <Typography variant="subtitle2">{title}</Typography>
        {onNew && (
          <Button size="small" startIcon={<PlusIcon size={14} />} onClick={onNew}>
            New
          </Button>
        )}
      </Stack>
      {trackers.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {empty}
        </Typography>
      ) : (
        <Stack spacing={0.5}>
          {trackers.map((t) => (
            <Box
              key={t.id}
              component="button"
              type="button"
              onClick={() => onSelect(t.id)}
              aria-pressed={t.id === selectedId}
              sx={{
                all: "unset",
                boxSizing: "border-box",
                cursor: "pointer",
                width: "100%",
                px: 1.25,
                py: 0.75,
                borderRadius: 1,
                border: 1,
                borderColor: t.id === selectedId ? "primary.main" : "divider",
                bgcolor: t.id === selectedId ? "action.selected" : "transparent",
                "&:hover": { bgcolor: "action.hover" },
                "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" },
              }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Typography variant="body2" sx={{ fontWeight: 600, flex: 1, minWidth: 0 }} noWrap>
                  {t.name}
                </Typography>
                {!t.active && <Chip size="small" label="Off" />}
                <Chip size="small" variant="outlined" label={typeLabel(t)} />
              </Stack>
              <Typography variant="caption" color="text.secondary" noWrap display="block">
                {t.keywords.join(", ")}
              </Typography>
            </Box>
          ))}
        </Stack>
      )}
    </Box>
  );
}

function TrackerResults({ tracker, onEdit, onGone }: { tracker: Tracker; onEdit: () => void; onGone: () => void }) {
  const [page, setPage] = useState(0);
  const [region, setRegion] = useState("");
  const [owner, setOwner] = useState("");
  const options = useCallFilterOptions("", true);
  const owners = useMemo(() => (owner ? [owner] : []), [owner]);
  const regions = useMemo(() => (region ? [region] : []), [region]);
  const results = useTrackerCalls(tracker.id, { page, pageSize: PAGE_SIZE, owners, regions });
  const update = useUpdateTracker();
  const remove = useDeleteTracker();
  const [failure, setFailure] = useState<string | null>(null);
  const count = results.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  const act = async (run: () => Promise<unknown>, after?: () => void) => {
    setFailure(null);
    try {
      await run();
      after?.();
    } catch (error: unknown) {
      setFailure(describeError(error));
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
        <Typography variant="h6" sx={{ mr: 0.5 }}>
          {tracker.name}
        </Typography>
        {!tracker.active && <Chip size="small" label="Switched off" />}
        <Box sx={{ flex: 1 }} />
        {tracker.canEdit && (
          <>
            <Button size="small" onClick={onEdit}>
              Edit
            </Button>
            <Button
              size="small"
              disabled={update.isPending}
              onClick={() => void act(() => update.mutateAsync({ id: tracker.id, change: { active: !tracker.active } }))}
            >
              {tracker.active ? "Switch off" : "Switch on"}
            </Button>
            <Button
              size="small"
              color="error"
              disabled={remove.isPending}
              onClick={() => {
                if (window.confirm(`Delete the tracker "${tracker.name}"? Its results go with it.`)) {
                  void act(() => remove.mutateAsync(tracker.id), onGone);
                }
              }}
            >
              Delete
            </Button>
          </>
        )}
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
        {typeLabel(tracker)} · Matches {tracker.keywords.map((k) => `“${k}”`).join(", ")}
        {tracker.exclusions.length > 0 ? ` · Ignored when part of ${tracker.exclusions.map((k) => `“${k}”`).join(", ")}` : ""}
      </Typography>
      {results.data?.coveredSince && (
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
          Covers calls since {formatDate(results.data.coveredSince)}
        </Typography>
      )}
      {failure && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {failure}
        </Alert>
      )}

      <Stack direction="row" spacing={1.5} sx={{ mt: 2, mb: 2, flexWrap: "wrap", rowGap: 1 }}>
        <TextField
          select
          size="small"
          label="Region"
          value={region}
          onChange={(e) => {
            setRegion(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 150 }}
        >
          <MenuItem value="">All regions</MenuItem>
          {(options.data?.regions ?? []).map((r) => (
            <MenuItem key={r.region} value={r.region}>
              {r.region}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="AM"
          value={owner}
          onChange={(e) => {
            setOwner(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 200 }}
        >
          <MenuItem value="">All AMs</MenuItem>
          {(options.data?.owners ?? []).map((o) => (
            <MenuItem key={o.email} value={o.email}>
              {o.name ?? o.email}
            </MenuItem>
          ))}
        </TextField>
        <Typography variant="body2" color="text.secondary" sx={{ alignSelf: "center" }}>
          {results.isLoading ? "" : `${count} ${count === 1 ? "call" : "calls"}`}
        </Typography>
      </Stack>

      {results.isLoading ? (
        <Skeleton variant="rectangular" sx={{ width: "100%", height: 200, borderRadius: 1 }} />
      ) : results.error ? (
        <Alert severity="error">{describeError(results.error)}</Alert>
      ) : (results.data?.calls ?? []).length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          None of the calls so far mention these keywords. A new tracker, or new keywords, take a few minutes to be
          looked for in past calls.
        </Typography>
      ) : (
        <Stack spacing={1.5} divider={<Divider />}>
          {results.data?.calls.map((call) => (
            <CallRow key={call.meeting.meetingId} call={call} keywords={tracker.keywords} exclusions={tracker.exclusions} />
          ))}
        </Stack>
      )}

      {pages > 1 && (
        <Stack direction="row" spacing={1} sx={{ mt: 2, alignItems: "center", justifyContent: "flex-end" }}>
          <Button size="small" disabled={page === 0} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <Typography variant="caption">
            Page {page + 1} of {pages}
          </Typography>
          <Button size="small" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </Stack>
      )}
    </Paper>
  );
}

/** The call's subject without its customer's name, which the row names on its own. */
function subjectOf(title: string, customer: string | null): string {
  if (customer && title.toLowerCase().startsWith(customer.toLowerCase())) {
    const rest = title.slice(customer.length).replace(/^[\s:\-–—·]+/, "").trim();
    if (rest) return rest;
  }
  return title;
}

const initialsOf = (name: string): string =>
  name
    .split(/[\s.@]+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

/** How long the call ran, in seconds; null when its times cannot be read. */
function durationOf(start: string, end: string): number | null {
  const a = parseUtc(start);
  const b = parseUtc(end);
  return a && b && b > a ? (b.getTime() - a.getTime()) / 1000 : null;
}

/**
 * One call of a tracker: a thumbnail that opens it at the first mention, the account and what the
 * call was about, who owns it, where and when, how many times the keywords came up, and the first
 * moments. The thumbnail is a stand-in: Echo keeps no picture of a recording.
 */
function CallRow({ call, keywords, exclusions }: { call: TrackerCall; keywords: string[]; exclusions: string[] }) {
  const { meeting, context } = call;
  const who = context.opportunity?.ownerName ?? context.ownerEmail ?? meeting.host;
  const customer = meetingCustomer(meeting);
  const first = call.mentions[0];
  const duration = durationOf(meeting.startTime, meeting.endTime);
  const opens = meetingPath(meeting.meetingId, { tab: "trackers", at: first?.offsetSeconds });
  return (
    <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "flex-start" }}>
      <Box
        component={RouterLink}
        to={opens}
        aria-label={`Open ${meeting.title}${first ? ` at ${formatOffset(first.offsetSeconds)}` : ""}`}
        sx={{
          position: "relative",
          flexShrink: 0,
          width: { xs: "100%", sm: 176 },
          aspectRatio: "16 / 9",
          borderRadius: 1.5,
          overflow: "hidden",
          background: "linear-gradient(135deg, #1b2a4a 0%, #0d1530 100%)",
          color: "common.white",
          textDecoration: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          "&:hover .play": { transform: "scale(1.08)" },
        }}
      >
        <Box
          className="play"
          sx={{
            width: 38,
            height: 38,
            borderRadius: "50%",
            bgcolor: "rgba(255,255,255,0.18)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "transform 120ms ease",
          }}
        >
          <PlayIcon size={18} />
        </Box>
        {first && (
          <Typography
            variant="caption"
            sx={{ position: "absolute", left: 8, bottom: 6, px: 0.75, borderRadius: 0.5, bgcolor: "rgba(0,0,0,0.6)" }}
          >
            ▶ {formatOffset(first.offsetSeconds)}
          </Typography>
        )}
        {duration !== null && (
          <Typography
            variant="caption"
            sx={{ position: "absolute", right: 8, bottom: 6, px: 0.75, borderRadius: 0.5, bgcolor: "rgba(0,0,0,0.6)" }}
          >
            {formatOffset(duration)}
          </Typography>
        )}
      </Box>

      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Link component={RouterLink} to={opens} underline="hover" color="inherit" variant="subtitle2">
          {customer ? `${customer} · ${subjectOf(meeting.title, customer)}` : meeting.title}
        </Link>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 0.5, mt: 0.5 }}>
          <Avatar sx={{ width: 22, height: 22, fontSize: "0.65rem", fontWeight: 700 }}>{initialsOf(who) || "?"}</Avatar>
          <Typography variant="caption" color="text.secondary">
            {who}
            {context.region ? ` · ${context.region}` : ""} · {formatDateTime(meeting.startTime)}
          </Typography>
          <Chip size="small" label={`${call.mentionCount} ${call.mentionCount === 1 ? "mention" : "mentions"}`} />
        </Stack>
        <Stack spacing={0.5} sx={{ mt: 1 }}>
          {call.mentions.map((m) => (
            <Stack key={`${m.transcriptName}:${m.line}`} direction="row" spacing={1} sx={{ alignItems: "baseline" }}>
              <Link
                component={RouterLink}
                to={meetingPath(meeting.meetingId, { tab: "trackers", at: m.offsetSeconds })}
                variant="caption"
                underline="hover"
                aria-label={`Open the call at ${formatOffset(m.offsetSeconds)}`}
                sx={{ flexShrink: 0 }}
              >
                {formatOffset(m.offsetSeconds)}
              </Link>
              <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
                <Typography component="span" variant="caption" color="text.secondary">
                  {m.speaker}
                  {m.authorRole !== "UNKNOWN" ? ` (${ROLE_LABEL[m.authorRole]})` : ""}:{" "}
                </Typography>
                {markKeywords(m.text, m.keywords.length > 0 ? m.keywords : keywords, exclusions).map((part, i) =>
                  part.match ? (
                    <Box
                      key={i}
                      component="mark"
                      sx={(theme) => ({
                        bgcolor: alpha(theme.palette.warning.main, 0.35),
                        color: "inherit",
                        borderRadius: 0.5,
                        px: 0.25,
                      })}
                    >
                      {part.text}
                    </Box>
                  ) : (
                    <span key={i}>{part.text}</span>
                  ),
                )}
              </Typography>
            </Stack>
          ))}
          {call.mentionCount > call.mentions.length && (
            <Link component={RouterLink} to={meetingPath(meeting.meetingId, { tab: "trackers" })} variant="caption" underline="hover">
              All {call.mentionCount} mentions
            </Link>
          )}
        </Stack>
      </Box>
    </Stack>
  );
}
