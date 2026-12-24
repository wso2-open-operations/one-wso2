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

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Skeleton } from "@wso2/oxygen-ui";
import { useNavigate, useSearchParams } from "react-router";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useNotifications } from "@context/notifications/NotificationsContext";
import { AMPLIFY_CELEBRATE_PATH, AMPLIFY_MY_POINTS_PATH } from "@constants/perspectives";
import type { Campaign } from "../api/amplifyTypes";
import {
  useAmplifyCampaigns,
  useAmplifyConfig,
  useAmplifyCategories,
  useAmplifyMe,
  useAmplifyTopBoard,
  useMyNativeIntents,
  useMyShares,
  useNativeRepostEnabled,
  usePointValues,
} from "../api/useAmplifyData";
import { useAmplifyPeople } from "../api/useAmplifyPeople";
import AmplifyShell from "../components/AmplifyShell";
import CelebrateTeamBoard from "../components/CelebrateTeamBoard";
import { TopAmplifiersPanel } from "../components/LeaderboardPanels";
import LinkLinkedInDialog from "../components/LinkLinkedInDialog";
import NativeRepostActions from "../components/NativeRepostActions";
import OwnPostPanel from "../components/OwnPostPanel";
import PointsTiles from "../components/PointsTiles";
import PostCard, { CategoryChip, PriorityChip } from "../components/PostCard";
import PostGrid from "../components/PostGrid";
import ShareDialog, { WITH_THOUGHTS_POINTS } from "../components/ShareDialog";
import { campaignForShareParam } from "../util/linkedinPost";
import { intentsByCampaign, nativeRepostState } from "../util/nativeRepost";
import { isAmplifyPhase3Enabled } from "../util/phase3";
import CelebratePagePhase1 from "./CelebratePagePhase1";

/** Points a plain repost earns at the default rule, until GET /point-values answers. */
export const REPOST_POINTS = 2;

/**
 * Celebrate: every employee's Amplify page. In order:
 *  1. Four tiles: points and rank this month, all time, Coins received and progress to the next Coins, with a History
 *     link to My points & Coins.
 *  2. Write your own post: a "Start a post" box that opens the Write a post dialog, with the points it earns.
 *  3. Posts to amplify, a grid of six, priority first then newest, with filter chips and Show all. Each card's
 *     "Post it for me" opens the share dialog. When `sharing.native_repost_default` is on, "Repost on LinkedIn" sits
 *     above it: it opens the post on LinkedIn and the card then says whether Amplify found the repost. Gone once
 *     you've shared them all.
 *  4. Top three leaders, company wide, this month by default (leaderboard.top_scope), and my position.
 *  5. Team leaderboard for this month (any team for the PO team and admins).
 * Phase 1's Celebrate instead while the `amplifyPhase3` preview flag is off.
 */
export default function CelebratePage() {
  return isAmplifyPhase3Enabled() ? <CelebratePhase3 /> : <CelebratePagePhase1 />;
}

function CelebratePhase3() {
  const me = useAmplifyMe();
  const campaigns = useAmplifyCampaigns("open");
  const shares = useMyShares();
  const topBoard = useAmplifyTopBoard();
  const categories = useAmplifyCategories();
  const people = useAmplifyPeople();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showSuccess } = useNotifications();
  const { campaignLinkOrigins } = useAmplifyConfig();
  const pointValues = usePointValues().data;
  const repostPoints = pointValues?.REPOST ?? REPOST_POINTS;
  const thoughtsPoints = pointValues?.REPOST_COMMENTARY ?? WITH_THOUGHTS_POINTS;

  // "Repost on LinkedIn" on each card, when `sharing.native_repost_default` is on.
  const nativeRepost = useNativeRepostEnabled();
  const nativeIntents = useMyNativeIntents(nativeRepost);
  const intents = useMemo(() => intentsByCampaign(nativeIntents.data), [nativeIntents.data]);

  const [linking, setLinking] = useState<Campaign | null>(null);
  const [sharing, setSharing] = useState<Campaign | null>(null);

  const categoryLabel = useMemo(() => {
    const labels = new Map((categories.data ?? []).map((c) => [c.code, c.label]));
    return (code: string) => labels.get(code) ?? code;
  }, [categories.data]);

  // Posts still to amplify: open ones the caller hasn't shared yet. A FAILED
  // share stays in the list, since asking again retries it.
  const openCampaigns = useMemo(() => campaigns.data?.items ?? [], [campaigns.data]);
  const sharedCampaignIds = useMemo(
    () =>
      new Set(
        (shares.data?.items ?? []).filter((s) => s.status !== "FAILED").map((s) => s.campaignId),
      ),
    [shares.data],
  );
  const toAmplify = useMemo(
    () => openCampaigns.filter((c) => !sharedCampaignIds.has(c.id)),
    [openCampaigns, sharedCampaignIds],
  );

  const linkStatus = me.data?.linkedin.status;
  const linked = linkStatus === "ACTIVE" || linkStatus === "EXPIRING";

  const amplify = (campaign: Campaign) => {
    if (linked) setSharing(campaign);
    else setLinking(campaign);
  };

  // Back from LinkedIn consent: /amplify/celebrate?share=<id> opens that
  // post's share dialog, so the click that started it carries on. Derived from
  // the URL rather than copied into state; closing the dialog clears both.
  const pendingShareId = searchParams.get("share");
  // Novera sends the campaign id; a LinkedIn post id or post URL resolves to the same campaign.
  const pendingCampaign = campaignForShareParam(pendingShareId, openCampaigns, campaignLinkOrigins);
  const pendingShare =
    pendingCampaign && linked && !sharedCampaignIds.has(pendingCampaign.id) ? pendingCampaign : null;

  // The same link for an unlinked caller: the card's Amplify button would have
  // opened the consent popup, so arriving through the card must do the same.
  // Only once /me has answered — until then `linked` is false for everyone.
  const pendingLink =
    pendingCampaign && me.data !== undefined && !linked && !sharedCampaignIds.has(pendingCampaign.id)
      ? pendingCampaign
      : null;
  const linkTarget = linking ?? pendingLink;

  // Novera's card button always opens /amplify/celebrate?share=<id>. When the
  // caller already amplified that post there is no dialog to open, so answer
  // the click with a thank-you instead of a page that quietly ignores it. The
  // title comes from the open list; a post that has closed since gives the
  // plain message. The param is cleared so a refresh doesn't repeat it.
  const thankedShareId = useRef<string | null>(null);
  useEffect(() => {
    if (!pendingShareId) {
      // Cleared again (or never set): a later click on the same post is a new
      // arrival and should be answered again. This also absorbs React's
      // development double-run of the effect below.
      thankedShareId.current = null;
      return;
    }
    if (shares.isPending || campaigns.isPending) return;
    // The share rows key on the campaign id, so a post id or URL in the link
    // is looked up as its campaign first; only a campaign id can match when
    // the post has closed and the open list no longer names it.
    const targetId = pendingCampaign?.id ?? pendingShareId;
    if (!sharedCampaignIds.has(targetId)) return;
    if (thankedShareId.current === targetId) return;
    thankedShareId.current = targetId;
    showSuccess(
      pendingCampaign
        ? `Thank you for already amplifying this campaign: ${pendingCampaign.title}`
        : "Thank you for already amplifying this campaign.",
    );
    setSearchParams({}, { replace: true });
  }, [
    pendingShareId,
    shares.isPending,
    campaigns.isPending,
    sharedCampaignIds,
    pendingCampaign,
    showSuccess,
    setSearchParams,
  ]);

  const shareTarget = sharing ?? pendingShare;
  const closeShare = () => {
    setSharing(null);
    if (pendingShareId) setSearchParams({}, { replace: true });
  };

  // "I don't consent": close every popup and land on a plain Celebrate page (no ?share=).
  const backToCelebrate = () => {
    setLinking(null);
    setSharing(null);
    navigate(AMPLIFY_CELEBRATE_PATH, { replace: true });
  };

  const postsLoading = campaigns.isPending || shares.isPending || me.isPending;
  const postsError = campaigns.error ?? shares.error ?? me.error;

  return (
    <AmplifyShell title="Celebrate" subtitle="Share Choreo Labs' posts on LinkedIn, earn points, and see where you rank.">
      <PointsTiles historyTo={AMPLIFY_MY_POINTS_PATH} />
      <OwnPostPanel />

      {postsLoading ? (
        <Skeleton variant="rounded" height={320} sx={{ mb: 3 }} />
      ) : postsError ? (
        <ErrorNotice
          error={postsError}
          onRetry={() => {
            void campaigns.refetch();
            void shares.refetch();
            void me.refetch();
          }}
          sx={{ mb: 3 }}
        >
          Couldn&apos;t load the posts to amplify.
        </ErrorNotice>
      ) : (
        toAmplify.length > 0 && (
          <PostGrid
            items={toAmplify}
            categories={categories.data}
            note={
              <>
                Priority first, then newest · Repost <strong>+{repostPoints}</strong> · with your thoughts{" "}
                <strong>+{thoughtsPoints}</strong>
              </>
            }
            renderItem={(campaign) => (
              <PostCard
                campaign={campaign}
                chips={
                  <>
                    {campaign.isPriority && <PriorityChip />}
                    <CategoryChip label={categoryLabel(campaign.categoryCode)} />
                  </>
                }
                action={
                  nativeRepost ? (
                    <NativeRepostActions
                      campaign={campaign}
                      state={nativeRepostState(intents, campaign.id)}
                      foundPoints={intents.get(campaign.id)?.points ?? undefined}
                      onPostForMe={() => amplify(campaign)}
                    />
                  ) : (
                    <Button variant="outlined" onClick={() => amplify(campaign)}>
                      Post it for me
                    </Button>
                  )
                }
              />
            )}
          />
        )
      )}


      {topBoard.isPending ? (
        <Skeleton variant="rounded" height={320} sx={{ mb: 3 }} />
      ) : topBoard.isError ? (
        <ErrorNotice error={topBoard.error} onRetry={() => void topBoard.refetch()} retrying={topBoard.isFetching} sx={{ mb: 3 }}>
          Couldn&apos;t load the top amplifiers.
        </ErrorNotice>
      ) : (
        <TopAmplifiersPanel board={topBoard.data} people={people} />
      )}

      <CelebrateTeamBoard people={people} />

      <LinkLinkedInDialog
        open={linkTarget !== null}
        onClose={() => {
          setLinking(null);
          // Closing a popup opened by the URL link clears it, so the page does
          // not reopen it on the next render.
          if (pendingLink) setSearchParams({}, { replace: true });
        }}
        onDeclined={backToCelebrate}
        returnTo={linkTarget ? `${AMPLIFY_CELEBRATE_PATH}?share=${encodeURIComponent(linkTarget.id)}` : AMPLIFY_CELEBRATE_PATH}
        pendingCampaignId={linkTarget?.id}
        reconnect={linkStatus === "NEEDS_RECONNECT"}
      />
      <ShareDialog campaign={shareTarget} onClose={closeShare} />
    </AmplifyShell>
  );
}
