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

import type { JSX } from "react";
import { Link as RouterLink } from "react-router";
import { Box, Button, Link, TableBody, TableCell, TableHead, TableRow, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { useUrlViewState } from "@hooks/useUrlViewState";
import type { RewardsAuditEntry } from "@features/rewards/api/rewardsTypes";
import { useRewardsUserInfo } from "@features/rewards/api/useRewardsUserInfo";
import ClaimsTableCard from "@features/rewards/components/ClaimsTableCard";
import ListLoading from "@features/rewards/components/ListLoading";
import { formatInstant } from "@features/rewards/util/civilDate";
import { messageFor } from "@features/rewards/util/rewardsError";
import { rewardsAdminAccess } from "../api/rewardsAdminAccess";
import { useAdminCatalog, useCatalogAudit } from "../api/useAdminCatalog";
import { rewardsAdminAllows } from "../api/useRewardsAdminGate";
import CatalogTabs from "../components/CatalogTabs";
import { rewardsAdminPaths } from "../rewardsAdminItems";
import { actionLabel, auditChanges, auditFilterCodec, auditItemName } from "../util/auditView";
import { itemNameOf, kindLabel } from "../util/catalogTree";

const COLUMNS = ["When", "Who", "Item", "Change", "Details"] as const;

/** One change as a row. Its item is named as the change left it, and its details are the fields it altered. */
function ChangeRow({ entry }: { readonly entry: RewardsAuditEntry }): JSX.Element {
  const changes = auditChanges(entry);
  return (
    <TableRow sx={{ "& > td": { verticalAlign: "top" } }}>
      <TableCell sx={{ whiteSpace: "nowrap" }}>{formatInstant(entry.at)}</TableCell>
      <TableCell sx={{ maxWidth: 240, wordBreak: "break-word" }}>
        {entry.actorName?.trim() || entry.actorEmail}
      </TableCell>
      <TableCell sx={{ maxWidth: 280 }}>
        <Typography variant="caption" color="text.secondary" component="div">
          {kindLabel(entry.entityType)}
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 500, wordBreak: "break-word" }}>
          {auditItemName(entry)}
        </Typography>
      </TableCell>
      <TableCell sx={{ whiteSpace: "nowrap" }}>{actionLabel(entry.action)}</TableCell>
      <TableCell sx={{ maxWidth: 360, wordBreak: "break-word" }}>
        {changes.length > 0 ? (
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
            {changes.map(({ field, before, after }) => (
              <Typography key={field} variant="body2" component="li">
                {`${field}: ${before} → ${after}`}
              </Typography>
            ))}
          </Box>
        ) : null}
      </TableCell>
    </TableRow>
  );
}

/**
 * `/people-ops/rewards/catalog/history`: every change to the catalog, newest first, for Catalog Managers and for
 * People Ops, who read it to review their changes: when, who, which item, what was done, and the fields it altered.
 * `?entityType=ACTIVITY&entityId=fire-marshal` narrows it to one item (an item's menu links there), and "Show all
 * changes" leaves the filter. Fifty are listed at a time; Load more asks for the next fifty. It reads and changes
 * nothing else: People Ops see no Activities tab, and the tree, which is the managers' alone, is never asked for them.
 */
export default function CatalogHistoryPage(): JSX.Element {
  useDocumentTitle("Catalog History · Rewards");
  const access = rewardsAdminAccess(useRewardsUserInfo().data);
  // The filter is checked here, by the codec, before the backend is asked: a bad address reads as none.
  const { view: filter } = useUrlViewState(auditFilterCodec);
  const audit = useCatalogAudit(filter);
  const data = audit.data;
  const newest = data?.items[0];
  // A seeded item has no change until it is first edited, so its name comes from the tree, which is cached when the
  // manager came from it, and is read from the item's id when they came by a link. A deleted one is not in it. The
  // tree is asked for only while an item is named and no change names it, and only for a manager: the backend refuses
  // it to anyone else, so People Ops read such an item by its id. A query that is off still returns a cached tree (from
  // when the same person managed the catalog), so it is read only for a manager.
  const managesCatalog = rewardsAdminAllows("CATALOG_MANAGER", access);
  const cachedTree = useAdminCatalog({ enabled: managesCatalog && Boolean(filter.entityId) && !newest }).data;
  const tree = managesCatalog ? cachedTree : undefined;
  // What the heading calls the item: the newest change's name (its latest), else the tree's, else its id.
  const itemName =
    filter.entityId &&
    (newest
      ? auditItemName(newest)
      : (filter.entityType && tree && itemNameOf(tree.categories, filter.entityType, filter.entityId)) ||
        filter.entityId);

  let body: JSX.Element;
  if (audit.isPending) {
    body = <ListLoading label="Loading the history" />;
  } else if (!data) {
    body = (
      <ErrorNotice onRetry={() => void audit.refetch()} retrying={audit.isFetching}>
        Couldn&apos;t load the history. {messageFor(audit.error)}
      </ErrorNotice>
    );
  } else {
    // A failed refresh or next page keeps what was loaded, and says so above it.
    const retryLoadMore = audit.hasNextPage && audit.isFetchNextPageError;
    body = (
      <>
        {audit.isError ? (
          <ErrorNotice
            onRetry={() => void (retryLoadMore ? audit.fetchNextPage() : audit.refetch())}
            retrying={audit.isFetching}
          >
            {retryLoadMore ? "Couldn't load more changes." : "Couldn't refresh the history."} {messageFor(audit.error)}
          </ErrorNotice>
        ) : null}
        {data.items.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
            No changes yet.
          </Typography>
        ) : (
          <ClaimsTableCard label="Catalog changes" minWidth={900} busy={false}>
            <TableHead>
              <TableRow>
                {COLUMNS.map((column) => (
                  <TableCell key={column}>{column}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {data.items.map((entry) => (
                <ChangeRow key={entry.id} entry={entry} />
              ))}
            </TableBody>
          </ClaimsTableCard>
        )}
        {audit.hasNextPage ? (
          <Button
            variant="outlined"
            onClick={() => void audit.fetchNextPage()}
            // Held for a read of the pages already loaded too: a next page asked for meanwhile would cancel it and
            // join pages that are about to be replaced, and a change newer than them would never be shown.
            disabled={audit.isFetching}
            sx={{ alignSelf: "center" }}
          >
            {audit.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
      <Box>
        <Typography variant="overline" color="text.secondary" component="p" sx={{ lineHeight: 1.5, m: 0 }}>
          Rewards
        </Typography>
        <Typography component="h1" variant="h5" sx={{ mb: 0.5, mt: 0 }}>
          Catalog
        </Typography>
      </Box>
      <CatalogTabs current="history" access={access} />
      {filter.entityId ? (
        <Box
          sx={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 2 }}
        >
          <Typography component="h2" variant="h6" sx={{ m: 0, wordBreak: "break-word" }}>
            Changes to {itemName}
          </Typography>
          <Link component={RouterLink} to={rewardsAdminPaths.catalogHistory()}>
            Show all changes
          </Link>
        </Box>
      ) : null}
      {body}
    </Box>
  );
}
