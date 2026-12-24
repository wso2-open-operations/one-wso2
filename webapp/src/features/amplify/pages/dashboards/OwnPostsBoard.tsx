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

import { useMemo, useState, type ReactNode } from "react";
import {
  Box,
  Chip,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { SearchIcon } from "@wso2/oxygen-ui-icons-react";
import { LinkedinIcon } from "@components/icons/LinkedinIcon";
import type { DashboardOwnPost, DashboardOwnPosts } from "../../api/amplifyTypes";
import { useDashboardOwnPosts, useOwnPostsExport } from "../../api/useAmplifyDashboards";
import { useAmplifyGrant } from "../../api/useAmplifyEditorAccess";
import CsvDownloadButton from "../../components/CsvDownloadButton";
import { Block, BoardState, Empty, StatCard } from "../../components/DashboardParts";
import FilterChips from "../../components/FilterChips";
import PersonLink from "@features/amplify/components/PersonLink";
import { compactNum, localShortDate, num, updatedStamp } from "../../util/dashboardFormat";
import { isAllowedLink } from "../../util/linkedinPost";

/** The periods the view offers, in days. */
export const OWN_POSTS_WINDOWS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "12 months" },
] as const;

export type OwnPostsWindow = (typeof OWN_POSTS_WINDOWS)[number]["value"];

/** A period from the address (`?days=`), or 30 days when it is missing or not one the view offers. */
export function ownPostsWindowOf(raw: string | null): OwnPostsWindow {
  return OWN_POSTS_WINDOWS.find((w) => w.value === raw)?.value ?? "30";
}

const PAGE_SIZE = 20;

type MetricKey = "reactions" | "comments" | "reshares" | "impressions" | "membersReached";
type SortKey = "name" | "publishedAt" | "category" | "status" | "points" | MetricKey;
type StatusFilter = "all" | "ACTIVE" | "REMOVED";

const METRIC_COLUMNS: readonly { key: MetricKey; label: string }[] = [
  { key: "reactions", label: "Reactions" },
  { key: "comments", label: "Comments" },
  { key: "reshares", label: "Reshares" },
  { key: "impressions", label: "Impressions" },
  { key: "membersReached", label: "Reached" },
];

/** Why a post shows Removed: the API says only that it is, not which of the two happened. */
export const REMOVED_HINT = "Taken off by the PO team, or deleted on LinkedIn. Its points were taken back.";

/** A post's LinkedIn count, or -1 when it wasn't measured (the sort keeps those last). */
const metric = (p: DashboardOwnPost, key: MetricKey) => (p.metrics ? p.metrics[key] : -1);

/** The CSV's file name: the period and the board's day (UTC). */
export function ownPostsFileName(windowDays: number, asOf: string): string {
  return `amplify-own-posts-${windowDays}d-${asOf.slice(0, 10)}.csv`;
}

/** Live or Removed, as a chip; Removed explains itself on hover and focus. */
function StatusChip({ status }: { status: DashboardOwnPost["status"] }) {
  if (status === "ACTIVE") return <Chip size="small" color="success" variant="outlined" label="Live" />;
  return (
    <Tooltip title={REMOVED_HINT} describeChild>
      <Chip size="small" variant="outlined" label="Removed" tabIndex={0} />
    </Tooltip>
  );
}

/**
 * Employees' own posts for `data.windowDays` days: four totals, then every post with its status, points and LinkedIn's
 * counts. Columns nobody has (category, LinkedIn's counts) are left out; a post without a reading shows one "No
 * reading yet" cell instead of five dashes (the API doesn't say whether the author has Reach on, only that there is
 * no reading). Searchable, sortable, and filterable by status when anything was removed.
 */
export function OwnPostsBoard({
  data,
  download,
}: {
  data: DashboardOwnPosts;
  download?: ReactNode;
}) {
  const t = data.totals;
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "publishedAt", desc: true });
  const [page, setPage] = useState(0);

  const showCategory = data.items.some((p) => p.categoryLabel);
  const showMetrics = data.items.some((p) => p.metrics);
  const removed = data.items.filter((p) => p.status === "REMOVED").length;
  // The status chips show only when something was removed; without them a kept "Removed" filter (from another
  // period) would hide every row with nothing on screen to undo it, so it counts as "All".
  const shownStatus: StatusFilter = removed ? status : "all";

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = data.items.filter(
      (p) =>
        (shownStatus === "all" || p.status === shownStatus) &&
        (!q || p.name.toLowerCase().includes(q) || (p.categoryLabel ?? "").toLowerCase().includes(q)),
    );
    const byName = (a: DashboardOwnPost, b: DashboardOwnPost) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    return [...hits].sort((a, b) => {
      const k = sort.key;
      if (k !== "name" && k !== "publishedAt" && k !== "category" && k !== "status" && k !== "points") {
        const unmeasured = Number(a.metrics == null) - Number(b.metrics == null);
        if (unmeasured !== 0) return unmeasured;
      }
      const c =
        k === "name"
          ? byName(a, b)
          : k === "publishedAt"
            ? (Date.parse(a.publishedAt) || 0) - (Date.parse(b.publishedAt) || 0)
            : k === "category"
              ? (a.categoryLabel ?? "").localeCompare(b.categoryLabel ?? "")
              : k === "status"
                ? a.status.localeCompare(b.status)
                : k === "points"
                  ? a.points - b.points
                  : metric(a, k) - metric(b, k);
      return (sort.desc ? -c : c) || byName(a, b);
    });
  }, [data.items, query, shownStatus, sort]);

  const lastPage = Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1);
  const at = Math.min(page, lastPage);
  const shown = rows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  const columns = 5 + (showCategory ? 1 : 0) + (showMetrics ? METRIC_COLUMNS.length : 0);

  const header = (key: SortKey, label: string, align: "left" | "right" = "left") => (
    <TableCell key={key} align={align} sortDirection={sort.key === key ? (sort.desc ? "desc" : "asc") : false} sx={{ whiteSpace: "nowrap" }}>
      <TableSortLabel
        active={sort.key === key}
        direction={sort.key === key && !sort.desc ? "asc" : "desc"}
        onClick={() => {
          setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "name" && key !== "category" && key !== "status" }));
          setPage(0);
        }}
      >
        {label}
      </TableSortLabel>
    </TableCell>
  );

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Typography variant="caption" color="text.secondary">
        {updatedStamp(data.asOf)} · last {data.windowDays} days
      </Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(4, 1fr)" }, gap: 2 }}>
        <StatCard label="Own posts" value={num(t.ownPosts)} detail={`by ${num(t.authors)} ${t.authors === 1 ? "person" : "people"}`} />
        <StatCard label="Points" value={num(t.points)} detail={removed ? `after ${num(removed)} removed` : "Earned by these posts"} />
        <StatCard
          label="Engagement"
          value={t.measured ? `${num(t.reactions)} reactions` : "–"}
          detail={
            t.measured
              ? `${num(t.comments)} comments · ${num(t.reshares)} reshares, on ${num(t.measured)} measured ${t.measured === 1 ? "post" : "posts"}`
              : "No LinkedIn readings in this period yet"
          }
        />
        <StatCard
          label="Reach"
          value={t.measured ? compactNum(t.impressions) : "–"}
          detail={t.measured ? `impressions · about ${num(t.membersReached)} members reached` : "Counted for Reach-connected authors"}
        />
      </Box>
      <Block
        title="Every own post"
        action={
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            {data.items.length > 0 && (
              <TextField
                size="small"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                placeholder={showCategory ? "Search by author or category" : "Search by author"}
                inputProps={{ "aria-label": "Search own posts" }}
                InputProps={{ startAdornment: <SearchIcon size={16} style={{ marginRight: 6 }} aria-hidden="true" /> }}
                sx={{ minWidth: { xs: "100%", sm: 240 } }}
              />
            )}
            {download}
          </Box>
        }
      >
        {data.items.length === 0 ? (
          <Empty>No own posts in this period yet.</Empty>
        ) : (
          <>
            {removed > 0 && (
              <Box sx={{ mb: 1.5 }}>
                <FilterChips
                  ariaLabel="Filter by status"
                  value={shownStatus}
                  onChange={(v) => {
                    setStatus(v);
                    setPage(0);
                  }}
                  options={[
                    { value: "all", label: "All", count: data.items.length },
                    { value: "ACTIVE", label: "Live", count: data.items.length - removed },
                    { value: "REMOVED", label: "Removed", count: removed },
                  ]}
                />
              </Box>
            )}
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small" aria-label="Own posts" stickyHeader>
                <TableHead>
                  <TableRow>
                    {header("name", "Author")}
                    {header("publishedAt", "Posted")}
                    {showCategory && header("category", "Category")}
                    {header("status", "Status")}
                    {header("points", "Points", "right")}
                    {showMetrics && METRIC_COLUMNS.map((c) => header(c.key, c.label, "right"))}
                    <TableCell>
                      <Box component="span" sx={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
                        Post
                      </Box>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {shown.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={columns}>
                        <Typography variant="body2" color="text.secondary">
                          {query.trim() ? `Nothing matches “${query.trim()}”.` : "No posts with this status."}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    shown.map((p) => (
                      <TableRow key={p.reference} hover sx={p.status === "REMOVED" ? { "& td": { color: "text.secondary" } } : undefined}>
                        <TableCell sx={{ fontWeight: 600 }}>
                          <PersonLink person={{ employeeId: p.employeeId, displayName: p.name }}>{p.name}</PersonLink>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap", color: "text.secondary" }}>{localShortDate(p.publishedAt)}</TableCell>
                        {showCategory && <TableCell>{p.categoryLabel ?? ""}</TableCell>}
                        <TableCell>
                          <StatusChip status={p.status} />
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                          {num(p.points)}
                        </TableCell>
                        {showMetrics &&
                          (p.metrics ? (
                            METRIC_COLUMNS.map((c) => (
                              <TableCell key={c.key} align="right">
                                {num(p.metrics![c.key])}
                              </TableCell>
                            ))
                          ) : (
                            <TableCell colSpan={METRIC_COLUMNS.length} align="center" aria-label="Not measured" sx={{ color: "text.disabled", fontStyle: "italic" }}>
                              No reading yet
                            </TableCell>
                          ))}
                        <TableCell align="right" sx={{ width: 48 }}>
                          {p.linkedinUrl && isAllowedLink(p.linkedinUrl) && (
                            <Tooltip title="Open on LinkedIn">
                              <IconButton
                                size="small"
                                component="a"
                                href={p.linkedinUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`${p.name}'s post on LinkedIn`}
                              >
                                <LinkedinIcon size={16} />
                              </IconButton>
                            </Tooltip>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Box>
            {rows.length > PAGE_SIZE && (
              <TablePagination
                component="div"
                count={rows.length}
                page={at}
                rowsPerPage={PAGE_SIZE}
                rowsPerPageOptions={[PAGE_SIZE]}
                onPageChange={(_, n) => setPage(n)}
              />
            )}
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
              {showMetrics
                ? "LinkedIn's latest counts, for authors who turned on Reach. “No reading yet”: Amplify has no LinkedIn reading for that post (the author hasn't turned on Reach, it was a submitted link, or it hasn't been read yet)."
                : "LinkedIn's counts appear here once a post of a Reach-connected author has been read."}
            </Typography>
          </>
        )}
      </Block>
    </Box>
  );
}

/** Download CSV of the whole board (GET /dashboards/own-posts/export), for `CAN_EXPORT` only: the file names people. */
function OwnPostsDownload({ windowDays, asOf }: { windowDays: number; asOf: string }) {
  const exportCsv = useOwnPostsExport();
  return <CsvDownloadButton fetchCsv={() => exportCsv(windowDays)} fileName={ownPostsFileName(windowDays, asOf)} />;
}

/**
 * Post Performance's "Employees' own posts" view: GET /dashboards/own-posts for `days`, and the board or its loading
 * and error states. The period switch belongs to the page, so it stays when a period fails to load.
 */
export function OwnPostsView({ days }: { days: OwnPostsWindow }) {
  const q = useDashboardOwnPosts(Number(days));
  const canExport = useAmplifyGrant("CAN_EXPORT");
  const exporter = canExport.hasAccess && !canExport.isResolving;
  return (
    <BoardState queries={[q]}>
      {q.data && (
        <OwnPostsBoard
          data={q.data}
          download={exporter ? <OwnPostsDownload windowDays={q.data.windowDays} asOf={q.data.asOf} /> : undefined}
        />
      )}
    </BoardState>
  );
}
