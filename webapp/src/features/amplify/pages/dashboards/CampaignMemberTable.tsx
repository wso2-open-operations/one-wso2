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
import {
  Box,
  Button,
  Link,
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { CheckIcon, ExternalLinkIcon, SearchIcon } from "@wso2/oxygen-ui-icons-react";
import type { DashboardCampaignMember } from "../../api/amplifyTypes";
import { useAmplifyGrant } from "../../api/useAmplifyEditorAccess";
import { usePersonLookup, type PersonRef } from "../../api/usePersonLookup";
import { SectionLabel } from "../../components/DashboardParts";
import PersonLink from "../../components/PersonLink";
import { num } from "../../util/dashboardFormat";
import { campaignMembersCsv, campaignMembersCsvName } from "../../util/campaignMembersCsv";
import { saveFile } from "../../util/saveFile";

const MEMBERS_PAGE_SIZE = 10;

/** The group headings over the columns: what happened on the company post, and on the person's own repost. */
const GROUP_SX = {
  borderBottom: 0,
  pb: 0,
  color: "text.secondary",
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: 0.4,
  textTransform: "uppercase",
  whiteSpace: "nowrap",
} as const;

/** The LinkedIn columns, in table order. */
const POST_KEYS = ["reactions", "comments", "reshares", "membersReached"] as const;

type SortKey = "name" | "withComments" | "reacted" | "commented" | PostKey;

/** The columns read from LinkedIn's counts on the person's repost (`post`). */
type PostKey = "reactions" | "comments" | "reshares" | "membersReached";

/** A person's count for a LinkedIn column, or -1 when it wasn't measured (the sort keeps those last). */
function postCount(m: DashboardCampaignMember, key: PostKey): number {
  const v = m.shareMetrics?.[key];
  return typeof v === "number" ? v : -1;
}

function Tick({ on, label }: { on: boolean; label: string }) {
  return on ? <CheckIcon size={16} aria-label={label} /> : <span aria-label={`Not ${label.toLowerCase()}`}>-</span>;
}

/**
 * Everyone on a post (Post detail): name, whether the repost has their own comment and whether they reacted to and
 * commented on the post. Sortable by any column (by name to start), a search by name or email, ten rows a page. A
 * name hands off to the person popup. For people who turned Reach on, the likes, comments, reshares and reach of their
 * repost from LinkedIn's latest reading; "–" for everyone else.
 */
export default function CampaignMemberTable({
  members,
  title = "post",
  truncated = false,
  onPerson,
}: {
  members: DashboardCampaignMember[];
  /** The post's title, for the CSV's file name. */
  title?: string;
  /** The API cut the list at 2,000 people. */
  truncated?: boolean;
  onPerson: (p: PersonRef) => void;
}) {
  const lookup = usePersonLookup();
  // The file carries names and emails: the export grant, as the influence board's CSV.
  const canExport = useAmplifyGrant("CAN_EXPORT");
  const exporter = canExport.hasAccess && !canExport.isResolving;
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "name", desc: false });
  const [page, setPage] = useState(0);

  const rows = useMemo(() => {
    const named = members.map((m) => ({ m, name: lookup(m).name }));
    const q = query.trim().toLowerCase();
    const hits = q ? named.filter(({ m, name }) => name.toLowerCase().includes(q) || (m.email ?? "").toLowerCase().includes(q)) : named;
    // Names by locale (so "Émile" sorts with the Es), yes/no columns as 1/0; ties fall back to the name.
    const byName = (a: (typeof named)[number], b: (typeof named)[number]) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    return [...hits].sort((a, b) => {
      const k = sort.key;
      const c =
        k === "name"
          ? byName(a, b)
          : k === "reactions" || k === "comments" || k === "reshares" || k === "membersReached"
            ? postCount(a.m, k) - postCount(b.m, k)
            : Number(a.m[k]) - Number(b.m[k]);
      // People without a LinkedIn reading stay last in both directions.
      if (k === "reactions" || k === "comments" || k === "reshares" || k === "membersReached") {
        const unmeasured = Number(a.m.shareMetrics == null) - Number(b.m.shareMetrics == null);
        if (unmeasured !== 0) return unmeasured;
      }
      return (sort.desc ? -c : c) || byName(a, b);
    });
  }, [members, lookup, query, sort]);

  const lastPage = Math.max(0, Math.ceil(rows.length / MEMBERS_PAGE_SIZE) - 1);
  const shown = rows.slice(Math.min(page, lastPage) * MEMBERS_PAGE_SIZE, (Math.min(page, lastPage) + 1) * MEMBERS_PAGE_SIZE);
  const reposted = members.filter((m) => m.action).length;
  const withComments = members.filter((m) => m.withComments).length;
  // The totals row covers everyone the search leaves, not just this page.
  const totals = {
    withComments: rows.filter(({ m }) => m.action && m.withComments).length,
    reacted: rows.filter(({ m }) => m.reacted).length,
    commented: rows.filter(({ m }) => m.commented).length,
    measured: rows.filter(({ m }) => m.shareMetrics != null).length,
    post: Object.fromEntries(
      POST_KEYS.map((key) => [key, rows.reduce((sum, { m }) => sum + Math.max(0, postCount(m, key)), 0)]),
    ) as Record<PostKey, number>,
  };
  const download = () =>
    saveFile(
      new Blob([campaignMembersCsv(rows.map(({ m, name }) => ({ member: m, name })))], { type: "text/csv;charset=utf-8" }),
      campaignMembersCsvName(title, new Date()),
    );

  const header = (key: SortKey, label: string, align: "left" | "right" | "center" = "left") => (
    <TableCell
      align={align}
      sortDirection={sort.key === key ? (sort.desc ? "desc" : "asc") : false}
      sx={{ whiteSpace: "nowrap" }}
    >
      <TableSortLabel
        active={sort.key === key}
        direction={sort.key === key && !sort.desc ? "asc" : "desc"}
        onClick={() => {
          setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "name" }));
          setPage(0);
        }}
      >
        {label}
      </TableSortLabel>
    </TableCell>
  );

  return (
    <Box component="section" aria-label="People on this post" sx={{ minWidth: 0 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5, justifyContent: "space-between" }}>
        <Box>
          <SectionLabel>People ({members.length})</SectionLabel>
          <Typography variant="body2" color="text.secondary">
            {num(reposted)} reposted, {num(withComments)} with comments
          </Typography>
        </Box>
        {members.length > 0 && (
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, width: { xs: "100%", sm: "auto" } }}>
          <TextField
            size="small"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Search by name or email"
            inputProps={{ "aria-label": "Search people on this post" }}
            InputProps={{ startAdornment: <SearchIcon size={16} style={{ marginRight: 6 }} aria-hidden="true" /> }}
            sx={{ minWidth: { xs: "100%", sm: 240 } }}
          />
          {exporter && (
            <Button size="small" variant="outlined" onClick={download}>
              Download CSV
            </Button>
          )}
          </Box>
        )}
      </Box>
      {members.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Nobody yet.
        </Typography>
      ) : (
        <>
          <Box sx={{ overflowX: "auto", mt: 1 }}>
            <Table size="small" aria-label="People on this post">
              <TableHead>
                <TableRow data-group-header="">
                  <TableCell sx={{ borderBottom: 0, pb: 0 }} />
                  <TableCell colSpan={2} align="center" sx={GROUP_SX}>
                    On the company post
                  </TableCell>
                  <TableCell colSpan={5} align="center" sx={GROUP_SX}>
                    Their own repost
                  </TableCell>
                </TableRow>
                <TableRow>
                  {header("name", "Name")}
                  {header("reacted", "Reacted", "center")}
                  {header("commented", "Commented", "center")}
                  {header("withComments", "With comments", "center")}
                  {header("reactions", "Likes", "right")}
                  {header("comments", "Comments", "right")}
                  {header("reshares", "Reshares", "right")}
                  {header("membersReached", "Reach", "right")}
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8}>
                      <Typography variant="body2" color="text.secondary">
                        No one matches “{query.trim()}”.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  shown.map(({ m, name }) => (
                    <TableRow key={m.employeeId}>
                      <TableCell>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
                          <PersonLink person={m} onSelect={onPerson}>
                            {name}
                          </PersonLink>
                          {m.linkedinUrl?.startsWith("https://www.linkedin.com/") && (
                            <Link href={m.linkedinUrl} target="_blank" rel="noopener noreferrer" aria-label={`${name}'s repost on LinkedIn`} sx={{ display: "inline-flex" }}>
                              <ExternalLinkIcon size={14} />
                            </Link>
                          )}
                        </Box>
                        {!m.action && (
                          <Typography variant="caption" color="text.secondary" component="div">
                            Did not repost
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="center">
                        <Tick on={m.reacted} label="Reacted" />
                      </TableCell>
                      <TableCell align="center">
                        <Tick on={m.commented} label="Commented" />
                      </TableCell>
                      <TableCell align="center">{m.action ? <Tick on={m.withComments} label="With comments" /> : null}</TableCell>
                      {POST_KEYS.map((key) => (
                        <TableCell key={key} align="right">
                          {postCount(m, key) >= 0 ? num(postCount(m, key)) : <span aria-label="Not measured">–</span>}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                )}
              </TableBody>
              {rows.length > 1 && (
                <TableFooter>
                  <TableRow sx={{ "& td": { fontWeight: 700, color: "text.primary", borderBottom: 0 } }}>
                    <TableCell>Total ({num(rows.length)})</TableCell>
                    <TableCell align="center">{num(totals.reacted)}</TableCell>
                    <TableCell align="center">{num(totals.commented)}</TableCell>
                    <TableCell align="center">{num(totals.withComments)}</TableCell>
                    {POST_KEYS.map((key) => (
                      <TableCell key={key} align="right">
                        {totals.measured > 0 ? num(totals.post[key]) : "–"}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableFooter>
              )}
            </Table>
          </Box>
          {rows.length > MEMBERS_PAGE_SIZE && (
            <TablePagination
              component="div"
              count={rows.length}
              page={Math.min(page, lastPage)}
              rowsPerPage={MEMBERS_PAGE_SIZE}
              rowsPerPageOptions={[MEMBERS_PAGE_SIZE]}
              onPageChange={(_, p) => setPage(p)}
            />
          )}
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
            Own-repost counts come from LinkedIn for people who turned on Reach; “–” means not measured.
            {truncated && " Showing the first 2,000 people; everyone who reposted is listed first."}
          </Typography>
        </>
      )}
    </Box>
  );
}
