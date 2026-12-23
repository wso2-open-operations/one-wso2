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

import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route } from "react-router";
import { Skeleton } from "@wso2/oxygen-ui";
import RewardsShell from "./components/RewardsShell";
import RewardsAdminLanding from "./admin/components/RewardsAdminLanding";
import RewardsAdminRequires from "./admin/components/RewardsAdminRequires";
import RewardsAdminShell from "./admin/components/RewardsAdminShell";
import { APPROVALS_TABS, REWARDS_ADMIN_PATH, rewardsAdminPaths } from "./admin/rewardsAdminItems";

// Every page loads on first use, so none of Rewards is downloaded until it is opened.
const ActivitiesPage = lazy(() => import("./pages/ActivitiesPage"));
const NewClaimPage = lazy(() => import("./pages/NewClaimPage"));
const MyClaimsPage = lazy(() => import("./pages/MyClaimsPage"));
// The claim drawer is not a page: it opens over My Claims, so it has no skeleton of its own while it loads.
const ClaimDrawerRoute = lazy(() => import("./components/ClaimDrawerRoute"));
const ApprovalsPage = lazy(() => import("./admin/pages/ApprovalsPage"));
// The approval drawer is not a page either: it opens over an Approvals tab, with no skeleton of its own.
const ApprovalDrawerRoute = lazy(() => import("./admin/components/ApprovalDrawerRoute"));
const PaymentsPage = lazy(() => import("./admin/pages/PaymentsPage"));
const CatalogPage = lazy(() => import("./admin/pages/CatalogPage"));
const CatalogHistoryPage = lazy(() => import("./admin/pages/CatalogHistoryPage"));

const deferred = (page: ReactNode) => (
  <Suspense fallback={<Skeleton variant="rectangular" height={260} sx={{ borderRadius: 1.5 }} />}>{page}</Suspense>
);

/**
 * Every Rewards route, as one fragment for App.tsx. All of them render inside
 * RewardsShell, which resolves access before any page asks for data. App.tsx
 * mounts this only while the `rewards` preview flag is on.
 *
 * `claims/new` is a static segment, so it wins over `claims/:claimNo`. A claim
 * number opens that claim over My Claims through the page's outlet: the list is
 * one route, so it stays mounted (and keeps its filter and scroll) while claims
 * open and close. The `:claimNo` route is the claim drawer.
 */
export const rewardsRoutes = (
  <Route path="rewards" element={<RewardsShell />}>
    <Route index element={<Navigate to="activities" replace />} />
    <Route path="activities" element={deferred(<ActivitiesPage />)} />
    <Route path="claims/new" element={deferred(<NewClaimPage />)} />
    <Route path="claims" element={deferred(<MyClaimsPage />)}>
      <Route
        path=":claimNo"
        element={
          <Suspense fallback={null}>
            <ClaimDrawerRoute />
          </Suspense>
        }
      />
    </Route>
  </Route>
);

/** An admin address as the route beneath `people-ops/rewards` spells it: `approvals/waiting`, not the full path. */
const withinAdmin = (path: string): string => path.slice(`${REWARDS_ADMIN_PATH}/`.length);

/**
 * The approvers' screens under People Ops, as one fragment for App.tsx.
 * RewardsShell resolves access first, as it does for the employee screens;
 * inside it RewardsAdminShell turns away anyone with no admin screen, and each
 * leaf checks its own need (RewardsAdminRequires). App.tsx mounts this only
 * while the `rewards` preview flag is on.
 *
 * Each Approvals tab is a route. My Approvals is the Approvals address itself. A claim number after a tab opens
 * that claim over the tab's list through the page's outlet, so the list stays mounted (with its filters and
 * scroll) while claims open and close. The claim route is a child of the tab route, so it sits behind the same
 * role check, and the backend's email link (`approvals/{claimNo}`) opens the claim over My Approvals. A tab's name
 * is a static segment, so it wins over `:claimNo` at the Approvals address.
 *
 * Payments is for People Operations alone: it is where the coins owed to approved claims are chased, and the address
 * the backend's digest email links to.
 *
 * The catalog's Activities tab, where it is edited, is for catalog managers. Its History is a route of its own beneath
 * it, so the tab has an address, and People Ops may read it too: the Activities address sends them on to it.
 */
export const rewardsAdminRoutes = (
  <Route element={<RewardsShell />}>
    <Route path="people-ops/rewards" element={<RewardsAdminShell />}>
      <Route index element={<RewardsAdminLanding />} />
      {APPROVALS_TABS.map((t) => (
        <Route
          key={t.tab}
          path={withinAdmin(rewardsAdminPaths.approvalsTab(t.tab))}
          element={<RewardsAdminRequires need={t.need}>{deferred(<ApprovalsPage tab={t.tab} />)}</RewardsAdminRequires>}
        >
          <Route
            path=":claimNo"
            element={
              <Suspense fallback={null}>
                <ApprovalDrawerRoute tab={t.tab} />
              </Suspense>
            }
          />
        </Route>
      ))}
      <Route
        path={withinAdmin(rewardsAdminPaths.payments)}
        element={<RewardsAdminRequires need="PEOPLE_OPS">{deferred(<PaymentsPage />)}</RewardsAdminRequires>}
      />
      <Route
        path={withinAdmin(rewardsAdminPaths.catalog)}
        element={
          <RewardsAdminRequires need="CATALOG_MANAGER" otherwise={rewardsAdminPaths.catalogHistory()}>
            {deferred(<CatalogPage />)}
          </RewardsAdminRequires>
        }
      />
      <Route
        path={withinAdmin(rewardsAdminPaths.catalogHistory())}
        element={
          <RewardsAdminRequires need="CATALOG_HISTORY_READER">{deferred(<CatalogHistoryPage />)}</RewardsAdminRequires>
        }
      />
    </Route>
  </Route>
);
