/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { getSalesPreviewMembership, isSalesPreviewFeature, type SalesPreviewMembership } from "./salesPreview";

/**
 * Features that are built and merged but not yet released.
 *
 * The same bundle ships everywhere and `public/config.js` differs per
 * deployment, so a feature can be live in stage and hidden in prod without
 * branching the build or holding work out of `main`.
 *
 * ```js
 * ONE_WSO2_PREVIEW_FEATURES: { quickquote: true },
 * ```
 *
 * ## Absent means off
 *
 * A feature nobody has listed is hidden. Prod is safe because nobody touched
 * its config, not because someone remembered to write `false` — the failure
 * mode of the opposite default is a half-finished screen appearing in
 * production on the day it merges.
 *
 * ## `"preview"`: the Sales preview group only
 *
 * A Sales feature can be shown to a named group before everyone sees it:
 *
 * ```js
 * ONE_WSO2_PREVIEW_FEATURES: { flightDeck: true, salesDashboard: "preview" },
 * ```
 *
 * `"preview"` opens the feature to signed-in people to whom Flight Deck's
 * backend gives the Sales preview privilege (GET /employee-privileges), and to nobody
 * else. The audience is the backend's to decide; no config key names it. It
 * is honoured only for the features in `SALES_PREVIEW_FEATURES`
 * (`@config/salesPreview`); on any other feature it reads as off. Until the
 * signed-in person's privileges are known it reads as off too, and sign-in waits
 * for them only in a deployment that uses `"preview"` (see SalesPreviewGate).
 * Like every client-side gate, this is presentation only: the feature's
 * backend must refuse whoever it should refuse on its own.
 *
 * ## This is not the `is*Configured()` contract
 *
 * `apiConfig.ts` hides things when a backend URL is empty, which means *"not
 * wired up"*. This means *"wired up, but not for you yet"*. The two look alike
 * and answer different questions: if a preview feature's backend is also
 * missing, both apply and either one hiding it is correct.
 *
 * ## Delete the gate when the feature ships
 *
 * Every entry names the release it is waiting on. A set that only grows stops
 * describing anything — it becomes the list of things nobody cleaned up, and
 * then no one can say what production actually has. Removing a flag is part of
 * shipping the feature, not a follow-up.
 */

/**
 * Every gated feature. A union, not a string, so a typo is a compile error
 * rather than a feature that is silently never enabled anywhere.
 */
export type PreviewFeature =
  /**
   * Sales → QuickQuote (code name CadO2), the whole quote tool: its rail
   * group (My Quotes, My Approvals, Admin), every route under
   * `/sales/quickquote`, and its backend
   * calls. Held back as a whole until every screen is in place. CadO2's own
   * `/me` roles still decide who sees which item once this is on. See
   * docs/ported-apps/cado2.md.
   */
  | "quickquote"
  /**
   * Legal → NDA, the PDF generator — its rail entry and the `/legal/nda`
   * route. Held back until it is ready for production. Due Diligence, the
   * rest of the Legal perspective, is unaffected.
   */
  | "nda"
  /**
   * Marketing Ops → Marketing Calendar, the month view of events, content, social
   * posts and emails planned in GitHub: its rail group, the
   * `/marketing-ops/marketing-calendar` route, and its backend calls. Held back
   * while the business owners settle which GitHub items it shows
   * (digiops-marketing#1596).
   */
  | "marketingCalendar"
  /**
   * Marketing Ops → ISAC, the intent signal and lead enrichment app, hosted here
   * instead of linked to: its rail group, every route under
   * `/marketing-ops/isac`, and its backend calls. Held back while its screens
   * are ported one by one (Leads first). While this is off, the rail keeps the
   * outbound ISAC link (ONE_WSO2_MARKETINGOPS_ISAC_URL).
   */
  | "isac"
  /**
   * Amplify, the whole app: its launcher tile, its rail group (Celebrate,
   * New Post, Current Posts) and every route under `/amplify`. Held back until
   * the Amplify API proxy is live for the phase 1 pilot. Who sees New Post and
   * Current Posts is still decided by amplify-api's `CAN_CAMPAIGN` grant
   * (GET /me) once this is on.
   */
  | "amplify"
  /**
   * Amplify phases 2-4, held back until their go-live on 17 Dec 2026: My
   * points & Coins, Points & corrections and the Amplify settings
   * (rail rows, routes and badges), Celebrate's points tiles, post grid, own
   * posts and Repost on LinkedIn, the Reach row in My Connections, and the
   * dashboards' reach, reactions, comments and location. Off, Amplify is phase
   * 1 as it runs today; amplify-api refuses the same routes until its own
   * switch is on. Needs `amplify` on as well. Delete it, with the phase 1
   * copies it picks (CelebratePagePhase1, ShareDialogPhase1), at the go-live.
   */
  | "amplifyPhase3"
  /**
   * Amplify's "How did you hear about Amplify?" question (asked once, after a
   * share is queued) and the Dashboarding → Influence board (#2576), ahead of
   * the rest of phases 2-4. amplify-api answers their routes only with its
   * `referralEnabled` (or `phase3Enabled`) switch on. `amplifyPhase3` shows
   * them as well. Needs `amplify` on. Delete it with `amplifyPhase3` at the
   * phase 2-4 go-live.
   */
  | "amplifyReferral"
  /**
   * Marketing Ops → Campaign Tracker → Pacing tab. The BudgetSyncPacingPanel
   * is still being built out; this flag hides the tab until it is ready.
   */
  | "campaignTrackerPacing"
  /**
   * Swag Store, where employees spend O2C coins on WSO2 swag: its top-bar
   * button, its launcher tile and rail, every route under `/store`, and its
   * backend calls. Held back until the store's first release is ready for
   * the pilot.
   */
  | "swagStore"
  /**
   * Rewards, where employees browse the activities that earn coins, send claims
   * with evidence and follow them: its launcher tile and rail, every route
   * under `/rewards`, and its backend calls. Held back until its first
   * milestone, the employee side (Activities, New Claim, My Claims), is
   * complete.
   */
  | "rewards"
  /**
   * Sales → Flight Deck, the sales content hub that replaces Sales Pitstop: its Home, Library and
   * Admin Panel (editor, search index, insights), with Ask Sales under it. With the flag off the
   * Sales rail keeps the Sales Pitstop group with Ask Sales on its old address, and none of the
   * Flight Deck routes exist. Held back while Flight Deck is tested in staging.
   */
  | "flightDeck"
  /**
   * Sales → Overview, the landing page of Sales, and the Operations group of the Sales rail
   * (Opportunities, Calls and Echo stats) that comes with it. With the flag off the Sales rail
   * keeps Opportunities and the Echo group as they are, and no dashboard route exists. Held back
   * while the dashboard is being built.
   */
  | "salesDashboard"
  /**
   * Sales → Flight Deck → Sales journeys: each product's journey page, the "Sales journeys" row in
   * the Library, and the Sales Admin's tools for building a journey in place. Needs `flightDeck` on
   * as well. With the flag off none of it shows and the journey addresses don't exist. Held back
   * while journeys are built and tested.
   */
  | "salesJourney"
  /**
   * Sales → Flight Deck → the AI-written Sales Journey: the journeys list and each product's journey page (admins add sections, have the
   * AI write them from linked contents, edit, publish; or add contents only), the "Sales journeys" quick link and "Sales journey"
   * card on Flight Deck Home, and the "Sales journey | All content" switch on a product page. Separate from `salesJourney` (the
   * hand-built journey) and needs `flightDeck` on as well. With the flag off none of it shows and its addresses don't exist.
   * Held back while it is tested in staging.
   */
  | "aiSalesJourney"
  /**
   * Sales → Echo → Smart Trackers: the Trackers tab on each call (where the keywords Sales Enablement
   * chose came up, who said them, when, with related Flight Deck items) and the Trackers page.
   * Needs the Echo backend's trackers routes and transcript scan. With the flag off the tab, the page
   * and its menu row do not show and the page's address does not exist. Held back while the keywords
   * are agreed with Sales Enablement and the scan is checked on staging.
   */
  | "smartTrackers"
  /**
   * Sales → Echo Next Steps: the Next steps tab on an opportunity (a board per owner of a
   * Salesforce Next Step field, its tasks, and the reviewed sync to Salesforce), the lane text
   * and badges under each row of Opportunities, and My next steps on the Overview. With the
   * flag off none of it shows, the tab's address opens MEDDPICC, and no Next Steps call is made.
   * Held back while Next Steps is tested in staging.
   */
  | "echoNextSteps";

/** A feature's value in `ONE_WSO2_PREVIEW_FEATURES`: on for everyone, off, or the Sales preview group only. */
export type PreviewFeatureValue = boolean | "preview";

/**
 * Whether a preview feature should be shown to the signed-in person.
 *
 * Read per call rather than captured at module load: the registries that ask
 * are themselves module-level constants, and a test that flips the flag needs
 * the answer to change without reimporting half the app. For `"preview"`, the
 * answer changes once the person's group membership is known; a component that
 * must follow it uses `usePreviewEnabled`.
 *
 * @param feature - The preview feature.
 * @param membership - The person's Sales preview membership; the recorded one when left out.
 * @returns True when the value is `true`, or `"preview"` on a Sales feature for a member of the Sales preview group.
 */
export function isPreviewEnabled(
  feature: PreviewFeature,
  membership: SalesPreviewMembership | null = getSalesPreviewMembership(),
): boolean {
  const value = window.config?.ONE_WSO2_PREVIEW_FEATURES?.[feature];
  if (value === true) return true;
  return value === "preview" && isSalesPreviewFeature(feature) && membership?.member === true;
}

/**
 * Whether the signed-in person sees a feature only because they are in the Sales preview group,
 * which is when its screens carry a Preview badge.
 *
 * @param feature - The preview feature.
 * @param membership - The person's Sales preview membership; the recorded one when left out.
 * @returns True when the value is `"preview"`, the feature is a Sales one and the person is a member.
 */
export function isShownAsPreview(
  feature: PreviewFeature,
  membership: SalesPreviewMembership | null = getSalesPreviewMembership(),
): boolean {
  return window.config?.ONE_WSO2_PREVIEW_FEATURES?.[feature] === "preview" && isPreviewEnabled(feature, membership);
}
