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

import type { JSX, ReactNode } from "react";
import { Box } from "@wso2/oxygen-ui";
import { Navigate } from "react-router";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import {
  useAmplifyAdminAccess,
  useAmplifyCanAdminAccess,
  useAmplifyPointsAccess,
  useAmplifyReviewAccess,
  type AmplifyAccess,
} from "@features/amplify/api/useAmplifyEditorAccess";
import { AMPLIFY_CELEBRATE_PATH } from "@constants/perspectives";

/**
 * Opens `children` only when `access` allows it, at the route. Same rules as AmplifyDashboardRoute: render nothing
 * while /me loads, explain a failed check with Retry, and send everyone else to Celebrate.
 */
export function AmplifyGrantGate({
  access,
  children,
}: {
  access: AmplifyAccess;
  children: ReactNode;
}): JSX.Element | null {
  const { hasAccess, isResolving, error, retry } = access;

  if (isResolving) return null;

  if (error) {
    return (
      <Box sx={{ p: 2 }}>
        <ErrorNotice onRetry={retry}>Couldn&apos;t check your access.</ErrorNotice>
      </Box>
    );
  }

  if (!hasAccess) return <Navigate to={AMPLIFY_CELEBRATE_PATH} replace />;

  return <>{children}</>;
}

/** Closes Review own posts to everyone amplify-api doesn't grant `CAN_REVIEW_SHARES`. */
export function AmplifyReviewRoute({ children }: { children: ReactNode }): JSX.Element | null {
  return <AmplifyGrantGate access={useAmplifyReviewAccess()}>{children}</AmplifyGrantGate>;
}

/** Closes Points & corrections to everyone amplify-api doesn't grant `CAN_ADJUST_POINTS`. */
export function AmplifyPointsRoute({ children }: { children: ReactNode }): JSX.Element | null {
  return <AmplifyGrantGate access={useAmplifyPointsAccess()}>{children}</AmplifyGrantGate>;
}

/** Closes Amplify Admin to everyone `useAmplifyAdminAccess` refuses. */
export function AmplifyAdminRoute({ children }: { children: ReactNode }): JSX.Element | null {
  return <AmplifyGrantGate access={useAmplifyAdminAccess()}>{children}</AmplifyGrantGate>;
}

/** Closes Past Leaderboards to everyone amplify-api doesn't grant `CAN_ADMIN`. */
export function AmplifyCanAdminRoute({ children }: { children: ReactNode }): JSX.Element | null {
  return <AmplifyGrantGate access={useAmplifyCanAdminAccess()}>{children}</AmplifyGrantGate>;
}
