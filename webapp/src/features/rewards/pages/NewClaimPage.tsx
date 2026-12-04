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
import { Link as RouterLink, useSearchParams } from "react-router";
import { Alert, Box, Button, Typography } from "@wso2/oxygen-ui";
import { ChevronLeftIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { useCatalog } from "../api/useCatalog";
import { useRewardsUserInfo } from "../api/useRewardsUserInfo";
import ClaimForm from "../components/ClaimForm";
import ClaimFormLoading from "../components/ClaimFormLoading";
import { rewardsPaths } from "../rewardsPaths";
import { messageFor } from "../util/rewardsError";

/**
 * `/rewards/claims/new`: sends a claim for an activity, in the five sections of the wireframe. `?activity=` picks
 * the activity to start on. The form waits for the catalog, so a link to an activity never opens on the first one.
 */
export default function NewClaimPage(): JSX.Element {
  useDocumentTitle("New claim · Rewards");
  const me = useRewardsUserInfo();
  const catalog = useCatalog();
  const [params] = useSearchParams();

  let content: JSX.Element;
  if (me.data?.canClaim === false) {
    content = (
      <Alert severity="info" role="status">
        Only current employees can claim coins.
      </Alert>
    );
  } else if (!me.data && me.isError) {
    content = (
      <ErrorNotice onRetry={() => void me.refetch()} retrying={me.isFetching}>
        Couldn&apos;t check your employee record. {messageFor(me.error)}
      </ErrorNotice>
    );
  } else if (!catalog.data && catalog.isError) {
    content = (
      <ErrorNotice onRetry={() => void catalog.refetch()} retrying={catalog.isFetching}>
        Couldn&apos;t load the activities. {messageFor(catalog.error)}
      </ErrorNotice>
    );
  } else if (!me.data || !catalog.data) {
    content = <ClaimFormLoading />;
  } else {
    content = <ClaimForm me={me.data} catalog={catalog.data} prefill={params.get("activity")} />;
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5, maxWidth: 760 }}>
      <Box>
        <Button
          component={RouterLink}
          to={rewardsPaths.activities}
          variant="text"
          size="small"
          startIcon={<ChevronLeftIcon size={14} aria-hidden="true" />}
          sx={{ mb: 1, ml: -1 }}
        >
          Activities
        </Button>
        <Typography component="h1" variant="h5" sx={{ mb: 0.5, mt: 0 }}>
          New claim
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "64ch", mb: 0 }}>
          Tell us what you did and show the evidence. Your claim goes to the approver shown below.
        </Typography>
      </Box>
      {content}
    </Box>
  );
}
