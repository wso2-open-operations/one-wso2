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
  Link,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { SearchIcon } from "@wso2/oxygen-ui-icons-react";
import type { DashboardOwnPost, DashboardOwnPosts } from "../../api/amplifyTypes";
import { useDashboardOwnPosts, useOwnPostsExport } from "../../api/useAmplifyDashboards";
import { useAmplifyGrant } from "../../api/useAmplifyEditorAccess";
import AmplifyShell from "../../components/AmplifyShell";
import CsvDownloadButton from "../../components/CsvDownloadButton";
import { Block, BoardState, Empty, StatCard } from "../../components/DashboardParts";
import FilterChips from "../../components/FilterChips";
import { localShortDate, num, updatedStamp } from "../../util/dashboardFormat";
import { isAllowedLink } from "../../util/linkedinPost";

/** The periods the board offers, in days. */
export const OWN_POSTS_WINDOWS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "12 months" },
] as const;

type WindowValue = (typeof OWN_POSTS_WINDOWS)[number]["value"];

const PAGE_SIZE = 20;

type MetricKey = "reactions" | "comments" | "reshares" | "impressions" | "membersReached";
type SortKey = "name" | "publishedAt" | "category" | "points" | MetricKey;

const METRIC_COLUMNS: readonly { key: MetricKey; label: string }[] = [
  { key: "reactions", label: "Reactions" },
  { key: "comments", label: "Comments" },
  { key: "reshares", label: "Reshares" },
  { key: "impressions", label: "Impressions" },
  { key: "membersReached", label: "Reached" },
];

/** A post's LinkedIn count, or -1 when it wasn't measured (the sort keeps those last). */
const metric = (p: DashboardOwnPost, key: MetricKey) => (p.metrics ? p.metrics[key] : -1);

/** The CSV's file name: the period and the board's day (UTC). */
export function ownPostsFileName(windowDays: number, asOf: string): string {
  return `amplify-own-posts-${windowDays}d-${asOf.slice(0, 10)}.csv`;
}

/**
 * The Own Posts board for `data.windowDays` days: totals, then every employee's own post with its points and
 * LinkedIn's counts (for authors who turned Reach on; "–" otherwise), searchable and sortable.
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
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "publishedAt", desc: true });
  const [page, setPage] = useState(0);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = q
      ? data.items.filter((p) => p.name.toLowerCase().includes(q) || (p.categoryLabel ?? "").toLowerCase().includes(q))
      : data.items;
    const byName = (a: DashboardOwnPost, b: DashboardOwnPost) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    return [...hits].sort((a, b) => {
      const k = sort.key;
      if (k !== "name" && k !== "publishedAt" && k !== "category" && k !== "points") {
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
              : k === "points"
                ? a.points - b.points
                : metric(a, k) - metric(b, k);
      return (sort.desc ? -c : c) || byName(a, b);
    });
  }, [data.items, query, sort]);

  const lastPage = Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1);
  const at = Math.min(page, lastPage);
  const shown = rows.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);

  const header = (key: SortKey, label: string, align: "left" | "right" = "left") => (
    <TableCell key={key} align={align} sortDirection={sort.key === key ? (sort.desc ? "desc" : "asc") : false} sx={{ whiteSpace: "nowrap" }}>
      <TableSortLabel
        active={sort.key === key}
        direction={sort.key === key && !sort.desc ? "asc" : "desc"}
        onClick={() => {
          setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "name" && key !== "category" }));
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
      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 2 }}>
        <StatCard label="Own posts" value={num(t.ownPosts)} detail={`by ${num(t.authors)} ${t.authors === 1 ? "person" : "people"}`} />
        <StatCard label="Points" value={num(t.points)} />
        <StatCard label="Reactions" value={num(t.reactions)} detail={`on ${num(t.measured)} measured ${t.measured === 1 ? "post" : "posts"}`} />
        <StatCard label="Comments" value={num(t.comments)} />
        <StatCard label="Reshares" value={num(t.reshares)} />
        <StatCard label="Impressions" value={num(t.impressions)} />
        <StatCard label="Members reached" value={num(t.membersReached)} detail="Approximate" />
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
                placeholder="Search by name or category"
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
            <Box sx={{ overflowX: "auto" }}>
              <Table size="small" aria-label="Own posts" stickyHeader>
                <TableHead>
                  <TableRow>
                    {header("name", "Author")}
                    {header("publishedAt", "Posted")}
                    {header("category", "Category")}
                    <TableCell sx={{ whiteSpace: "nowrap" }}>Post</TableCell>
                    {header("points", "Points", "right")}
                    {METRIC_COLUMNS.map((c) => header(c.key, c.label, "right"))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {shown.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10}>
                        <Typography variant="body2" color="text.secondary">
                          Nothing matches “{query.trim()}”.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    shown.map((p) => (
                      <TableRow key={p.reference}>
                        <TableCell>
                          {p.name}
                          {p.status === "REMOVED" && (
                            <Typography variant="caption" color="text.secondary" component="div">
                              Removed
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap", color: "text.secondary" }}>{localShortDate(p.publishedAt)}</TableCell>
                        <TableCell>{p.categoryLabel ?? "–"}</TableCell>
                        <TableCell>
                          {p.linkedinUrl && isAllowedLink(p.linkedinUrl) ? (
                            <Link href={p.linkedinUrl} target="_blank" rel="noopener noreferrer" aria-label={`${p.name}'s post on LinkedIn`}>
                              Open
                            </Link>
                          ) : (
                            "–"
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                          {num(p.points)}
                        </TableCell>
                        {METRIC_COLUMNS.map((c) => (
                          <TableCell key={c.key} align="right">
                            {p.metrics ? num(p.metrics[c.key]) : <span aria-label="Not measured">–</span>}
                          </TableCell>
                        ))}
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
              LinkedIn&apos;s latest counts, for authors who turned on Reach; “–” means not measured.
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

/** The Own Posts page: the period switch, GET /dashboards/own-posts, and the board or its loading and error states. */
export default function OwnPostsPage() {
  const [days, setDays] = useState<WindowValue>("30");
  const q = useDashboardOwnPosts(Number(days));
  const canExport = useAmplifyGrant("CAN_EXPORT");
  const exporter = canExport.hasAccess && !canExport.isResolving;
  return (
    <AmplifyShell title="Own Posts" subtitle="Employees' own posts about WSO2: how many, by whom, and how they did on LinkedIn.">
      {/* Outside BoardState: after a failed period the switch stays, so a working period is one click away. */}
      <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 1.5 }}>
        <FilterChips options={OWN_POSTS_WINDOWS} value={days} onChange={setDays} ariaLabel="Period" />
      </Box>
      <BoardState queries={[q]}>
        {q.data && (
          <OwnPostsBoard
            data={q.data}
            download={exporter ? <OwnPostsDownload windowDays={q.data.windowDays} asOf={q.data.asOf} /> : undefined}
          />
        )}
      </BoardState>
    </AmplifyShell>
  );
}
