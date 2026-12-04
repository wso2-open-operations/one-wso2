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
import { Alert, Box, Button, Skeleton, Typography } from "@wso2/oxygen-ui";
import { InfoIcon, PlusIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { useUrlViewState } from "@hooks/useUrlViewState";
import { useCatalog } from "../api/useCatalog";
import type { RewardsCatalog, RewardsCatalogCategory } from "../api/rewardsTypes";
import ActivityCard from "../components/ActivityCard";
import CategoryPicker from "../components/CategoryPicker";
import SubcategoryChips from "../components/SubcategoryChips";
import { rewardsPaths } from "../rewardsPaths";
import { activitiesViewCodec, resolveSelection } from "../util/catalogView";
import { formatDate } from "../util/civilDate";
import { messageFor } from "../util/rewardsError";

const LIST_HEADING_ID = "rewards-activities-heading";

/** True when the system adds everything in the category, so there is nothing in it to claim. */
const isAutomatic = (category: RewardsCatalogCategory): boolean =>
  category.subcategories.some((s) => s.activities.length > 0) &&
  category.subcategories.every((s) => s.activities.every((a) => a.automatic));

/** ", and within the last N days" for a claim window, and nothing when the catalog sets none (0). */
const windowClause = (days: number): string =>
  days > 0 ? `, and within the last ${days} ${days === 1 ? "day" : "days"}` : "";

/**
 * `/rewards/activities`: what earns coins, by category and sub-category. The selection lives in the address
 * (`?category=learning&sub=hackathons`), so a link to "Learning › Hackathons" works.
 */
export default function ActivitiesPage(): JSX.Element {
  useDocumentTitle("Activities · Rewards");
  const catalog = useCatalog();

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
        <Box sx={{ flex: "1 1 360px", minWidth: 0 }}>
          <Typography component="h1" variant="h5" sx={{ mb: 0.5, mt: 0 }}>
            Activities
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "64ch", mb: 0 }}>
            What earns coins, and how many. Pick a category, then a sub-category. Coins arrive when your claim is
            approved.
          </Typography>
        </Box>
        <Button
          component={RouterLink}
          to={rewardsPaths.newClaim()}
          variant="contained"
          startIcon={<PlusIcon size={16} aria-hidden="true" />}
        >
          New claim
        </Button>
      </Box>
      {catalog.isPending ? (
        <Loading />
      ) : catalog.isError ? (
        <ErrorNotice onRetry={() => void catalog.refetch()} retrying={catalog.isFetching}>
          Couldn&apos;t load the activities. {messageFor(catalog.error)}
        </ErrorNotice>
      ) : (
        <Shelf catalog={catalog.data} />
      )}
    </Box>
  );
}

/** Placeholders shaped like the category cards, the chips and two activities. */
function Loading(): JSX.Element {
  return (
    <Box
      role="status"
      aria-busy="true"
      aria-label="Loading activities"
      sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} variant="rounded" width={160} height={56} />
        ))}
      </Box>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} variant="rounded" width={120} height={32} />
        ))}
      </Box>
      {Array.from({ length: 2 }, (_, i) => (
        <Skeleton key={i} variant="rounded" height={104} />
      ))}
    </Box>
  );
}

/** The categories, the sub-categories of the selected one, and its activities. */
function Shelf({ catalog }: { catalog: RewardsCatalog }): JSX.Element {
  const { view, setView } = useUrlViewState(activitiesViewCodec);
  const { category, subcategory } = resolveSelection(catalog.categories, view);

  if (!category) {
    return (
      <Alert severity="info" role="status">
        No activities yet.
      </Alert>
    );
  }

  const shown = subcategory ? [subcategory] : category.subcategories;
  const activities = shown.flatMap((s) =>
    s.activities.map((activity) => ({ activity, path: `${category.name} › ${s.name}` })),
  );

  return (
    <>
      <CategoryPicker
        categories={catalog.categories}
        selectedId={category.id}
        onSelect={(id) => setView({ category: id, sub: "" })}
      />
      <SubcategoryChips
        category={category}
        selectedId={subcategory?.id ?? ""}
        onSelect={(sub) => setView({ category: category.id, sub })}
      />
      {isAutomatic(category) ? (
        <Alert severity="info" role="note">
          <strong>Added automatically.</strong> You don&apos;t claim tenure coins. They are listed so you know what
          to expect.
        </Alert>
      ) : null}
      <Box
        component="section"
        aria-labelledby={LIST_HEADING_ID}
        sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}
      >
        <Box
          sx={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: 1 }}
        >
          <Typography id={LIST_HEADING_ID} component="h2" variant="h6" sx={{ m: 0 }}>
            {subcategory ? `${category.name} › ${subcategory.name}` : `${category.name}: all activities`}
          </Typography>
          <Typography variant="body2" color="text.secondary" role="status">
            {activities.length === 1 ? "1 activity" : `${activities.length} activities`}
          </Typography>
        </Box>
        {activities.map(({ activity, path }) => (
          <ActivityCard key={activity.id} activity={activity} path={path} />
        ))}
      </Box>
      <Box
        role="note"
        sx={{
          display: "flex",
          alignItems: "flex-start",
          gap: 1.5,
          p: 1.75,
          borderRadius: 1.25,
          border: "1px dashed",
          borderColor: "divider",
        }}
      >
        <InfoIcon size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
        <Typography variant="body2">
          You can claim activities completed on or after <strong>{formatDate(catalog.launchDate)}</strong>, when
          Rewards launched{windowClause(catalog.claimWindowDays)}. You need a WSO2 wallet to claim.
        </Typography>
      </Box>
    </>
  );
}
