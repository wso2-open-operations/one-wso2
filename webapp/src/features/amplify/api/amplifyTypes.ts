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

// Wire shapes from amplify-api's OpenAPI (marketing-tools apps/amplify/amplify-api/openapi.yaml).
// Only the fields these screens read are typed; the rest pass through untouched.

/**
 * What amplify-api lets the caller do (GET /me `grants`, ADR-038). The
 * Asgardeo groups behind each grant are amplify-api configuration; the UI
 * gates on grants and never on a group name.
 */
export type AmplifyGrant =
  | "EMPLOYEE"
  | "CAN_CAMPAIGN"
  | "CAN_DASHBOARD"
  | "CAN_EXPORT"
  | "CAN_REVIEW_SHARES"
  | "CAN_POINT_RULES"
  | "CAN_ADJUST_POINTS"
  | "CAN_PO_DASHBOARD"
  | "CAN_REPORTS"
  | "CAN_ADMIN";

export type LinkedInStatus = "ACTIVE" | "EXPIRING" | "NEEDS_RECONNECT" | "REMOVED" | "NOT_CONNECTED";

export interface AmplifyMe {
  employee: { employeeId: string; email: string; displayName: string };
  /** The caller's Asgardeo groups that amplify-api's access configuration names. */
  roles: string[];
  grants: AmplifyGrant[];
  capabilities: string[];
  linkedin: { status: LinkedInStatus; expiresAt?: string | null };
  /** Deployment settings from amplify-api's Choreo configs (not from `window.config`). */
  config: {
    linkedinOrgUrn: string;
    privacyNoticeUrl: string;
    campaignLinkOrigins: string[];
    /** Admin setting `sharing.native_repost_default`: post cards and the share dialog offer "Repost on LinkedIn". */
    nativeRepostDefault: boolean;
  };
}

export interface AmplifyAppConfig {
  /** Choreo Labs' LinkedIn company page, the owner New Post sends. Empty when amplify-api has none. */
  linkedinOrgUrn: string;
  /** Privacy notice link for the consent pop-up. Empty shows plain text. */
  privacyNoticeUrl: string;
  /** GET /me `campaignLinkOrigins`: origins a post link may use (`scheme://host[:port]`, lowercase), and the only ones the consent popup follows. */
  campaignLinkOrigins: string[];
}

export type CampaignStatus = "SCHEDULED" | "OPEN" | "CLOSED" | "ARCHIVED";

export interface Campaign {
  id: string;
  resourceUrn: string;
  resourceUrl?: string | null;
  title: string;
  summary?: string | null;
  imageUrl?: string | null;
  categoryCode: string;
  isPriority: boolean;
  tags: string[];
  opensAt: string;
  closesAt: string;
  status: CampaignStatus;
  version: number;
}

export interface CampaignPage {
  items: Campaign[];
  page: number;
  size: number;
  total: number;
}

export interface CampaignDraft {
  resourceUrn: string;
  ownerUrn: string;
  resourceUrl?: string;
  title: string;
  summary?: string;
  imageUrl?: string;
  categoryCode: string;
  isPriority: boolean;
  closesAt?: string;
}

export interface CampaignPatch {
  version: number;
  title?: string;
  summary?: string;
  imageUrl?: string;
  /** New link to the post; a blank string clears it. amplify-api applies the allowed-origin rule. */
  resourceUrl?: string;
  categoryCode?: string;
  isPriority?: boolean;
  closesAt?: string;
}

export interface CampaignRegistration {
  campaign: Campaign;
  run: "NOT_REQUESTED" | "STARTED" | "DEFERRED";
}

export interface Category {
  code: string;
  label: string;
  sortOrder: number;
}

// REPOST reshares the org's post (`reshareContext.parent`); proven with a member token and `w_member_social`
// (D5 spike, 2026-10-20). SHARE creates a new post that links to it, the fallback if LinkedIn refuses a reshare.
// REPOST_COMMENTARY is a repost with the employee's own text on top (D5b spike, 2026-10-21: LinkedIn accepted it).
// The API requires text for it and refuses text on a plain REPOST. SHARE_COMMENTARY stays unused.
export type ShareKind = "REPOST" | "REPOST_COMMENTARY" | "SHARE";

export interface Share {
  id: string;
  campaignId: string;
  status: "QUEUED" | "PUBLISHED" | "FAILED";
}

export interface LeaderboardEntry {
  employeeId: string;
  displayName: string;
  email: string;
  points: number;
  rank: number;
  /** When the person reached these points (their latest points entry); ties are ordered by it. Only for Amplify dashboard readers. */
  reachedAt?: string | null;
}

export interface PersonalStanding {
  employeeId: string;
  points?: number | null;
  rank?: number | null;
  pointsToNextRank?: number | null;
  pointsToTopN?: number | null;
  inTopN: boolean;
}

export interface TeamEntry {
  /**
   * Null when Amplify sent no id: a member with no points in the period (the team list takes ids from the
   * points), or who never signed in.
   */
  employeeId: string | null;
  displayName: string;
  email: string;
  points: number;
  teamRank: number;
  /** Null for a member with no points in the period (no company rank). */
  companyRank: number | null;
  /** The member's house from the people directory; absent when they have none. */
  houseName?: string | null;
  isMe: boolean;
}

export interface Leaderboard {
  topN: number;
  company: LeaderboardEntry[];
  me: PersonalStanding;
  myTeam?: { teamName: string; headcount: number; activeCount: number; entries: TeamEntry[] } | null;
  teamStatus: "OK" | "NO_TEAM" | "UNAVAILABLE";
}

/** One member of a team board (GET /leaderboard/team): My Team's row without the company rank. */
export type TeamBoardEntry = Omit<TeamEntry, "companyRank">;

/**
 * GET /leaderboard/team: one team's Celebrate board for a calendar month (the current one by default, from the 1st
 * 00:00 UTC), every member with their points in that month. The caller's own team, or any team for the PO team and
 * admins (`CAN_ADJUST_POINTS` / `CAN_ADMIN`).
 */
export interface TeamBoard {
  /** `YYYY-MM`. */
  period: string;
  /** The team key (as in GET /leaderboard/groups); null unless `teamStatus` is OK. */
  team: string | null;
  teamName: string | null;
  businessUnit?: string | null;
  headcount: number;
  /** Members with points in the month. */
  activeCount: number;
  entries: TeamBoardEntry[];
  teamStatus: "OK" | "NO_TEAM" | "UNAVAILABLE";
}

/** GET /leaderboard/top: the Celebrate top three and the caller's own line, company wide. */
export interface TopBoard {
  /** MONTH = this calendar month (UTC); ALL = all time. Set by `leaderboard.top_scope`. */
  period: "MONTH" | "ALL";
  /** Always null: the Celebrate top three has no points minimum (ADR-037). */
  minPoints?: number | null;
  monthStart?: string | null;
  monthEnd?: string | null;
  topN: number;
  /** When the monthly totals were read; the server reuses them for 2 hours. */
  generatedAt: string;
  company: LeaderboardEntry[];
  me: PersonalStanding;
}

export interface ConnectAuthorization {
  authorizationUrl: string;
  state: string;
  expiresAt: string;
}

/** Where Amplify's look for a repost the employee made on LinkedIn themselves stands. */
export type NativeRepostStatus = "LOOKING" | "DETECTED" | "NOT_FOUND";

/** POST /campaigns/{id}/native-intent and GET /me/native-intents: one post the caller opened to repost themselves. */
export interface NativeIntent {
  campaignId: string;
  openedAt: string;
  detectedAt: string | null;
  /** LOOKING for 24 hours after the last click, then NOT_FOUND unless the engagement sync found the repost. */
  nativeStatus: NativeRepostStatus;
  /** Points the found repost earned, net of a reversal or removal; null until it is found and scored. */
  points?: number | null;
}

/** GET /admin/linkedin-page: the company page connection (Community Management) and today's LinkedIn calls. */
export interface LinkedInPage {
  connected: boolean;
  /** Who connected it; kept after it expires or is disconnected. */
  connectedByName: string | null;
  /** Null unless connected. */
  connectedAt: string | null;
  accessExpiresAt: string | null;
  callsToday: number;
  /** `engagement.daily_call_budget`. */
  dailyBudget: number;
  /** When the engagement sync last read LinkedIn; null if it never ran. */
  lastSyncAt: string | null;
}

export interface LinkedInConnection {
  status: LinkedInStatus;
  returnTo?: string | null;
  pendingCampaignId?: string | null;
}

/** RFC 9457 body every amplify-api error carries. The client branches on `code`, never `detail`. */
export interface AmplifyProblem {
  code: string;
  title: string;
  status: number;
  detail?: string | null;
}

// ---- Dashboarding (amplify-api GET /dashboards/*, GET /leaderboard/groups) -------------------------------

export interface DashboardAnnouncement {
  /** NONE = no announcement row yet. */
  status: "NONE" | "QUEUED" | "SENT" | "FAILED";
  /** Outbox attempts so far while QUEUED. */
  attempts?: number | null;
  sentAt?: string | null;
  /** People Novera sent the card to; null until Novera has reported it (older backends omit it). */
  recipients?: number | null;
  /** Of those, how many opened the Novera chat after the card arrived; null until first checked. */
  seen?: number | null;
  /** When Amplify last asked Novera for the seen count. */
  seenCheckedAt?: string | null;
}

export interface DashboardCampaignRow {
  campaignId: string;
  title: string;
  categoryCode: string;
  categoryLabel: string;
  isPriority: boolean;
  status?: "SCHEDULED" | "OPEN" | "CLOSED" | "ARCHIVED";
  opensAt: string;
  closesAt: string;
  reposts: number;
  /** Of `reposts`, the ones posted with the employee's own comment. Absent until the API sends it. */
  repostsWithCommentary?: number;
  /** Employees' reactions on the post (engagement sync). Absent until the API sends it. */
  reactions?: number;
  /** Employees' comments on the post (engagement sync). */
  comments?: number;
  /** Reach of the employees' reposts of it. */
  reach?: DashboardReach;
  announcement?: DashboardAnnouncement;
}

/**
 * Reach of employees' reposts from LinkedIn's member post analytics, latest reading of each. Always approximate: only
 * reposts of employees who allowed Reach are measured, and a member reached by two reposts counts twice.
 */
export interface DashboardReach {
  impressions: number;
  membersReached: number;
  measuredReposts: number;
  /**
   * LinkedIn's totals on the measured employees' own LinkedIn posts (their reposts and own posts), latest reading of
   * each: reactions, comments and reshares they received. Approximate like reach. Absent from an older API.
   */
  reactions?: number;
  comments?: number;
  reshares?: number;
  approximate: true;
}

export interface DashboardOperations {
  asOf: string;
  headcount?: number | null;
  kpis: {
    campaignsLive: number;
    campaignsLivePriority: number;
    campaignsClosingWithin7Days: number;
    /** Reposts since the 1st of the month (UTC). */
    repostsThisMonth: number;
    repostsPrevMonth: number;
    peopleConnected: number;
    connectionsExpired: number;
    pointsThisMonth: number;
    /** Calendar year; absent until the API sends it. */
    pointsThisYear?: number;
    peopleWithPoints: number;
    /** Of `repostsThisMonth`, the ones with the employee's own comment. */
    repostsThisMonthWithCommentary?: number;
  };
  campaigns: DashboardCampaignRow[];
  shareHealth: {
    /** The 1st of the current month, 00:00 UTC. */
    windowStart: string;
    published: number;
    queued: number;
    failed: number;
    failedByReason: Record<string, number>;
  };
  connections: {
    active: number;
    expiring: number;
    expired: number;
    revoked: number;
    neverConnected?: number | null;
  };
}

export interface DashboardPerson {
  employeeId: string;
  /** The id itself when Amplify never recorded a name; look the person up in the directory. */
  displayName: string;
  /** Work email, the key to the people directory. */
  email?: string | null;
}

/**
 * One person's part in a post on Post detail: their repost, whether they reacted to or commented on the post, and the
 * LinkedIn counts on their own repost when they turned Reach on (`post`).
 */
export interface DashboardCampaignMember extends DashboardPerson {
  /** REPOST, REPOST_COMMENTARY, SHARE or SHARE_COMMENTARY; `null` when the person only reacted or commented. */
  action: "REPOST" | "REPOST_COMMENTARY" | "SHARE" | "SHARE_COMMENTARY" | null;
  /** The repost carries the person's own comment. */
  withComments: boolean;
  /** Reacted to the campaign post. */
  reacted: boolean;
  /** Commented on the campaign post. */
  commented: boolean;
  /** The person's repost on LinkedIn. */
  linkedinUrl: string | null;
  /**
   * LinkedIn's latest counts on the person's repost (likes, comments, reshares, reach), when they turned Reach on and
   * it was measured. Absent or null otherwise, and from a Backend that doesn't send it.
   */
  shareMetrics?: PostEngagement | null;
}

/** GET /dashboards/people/{employeeId}: one person's Post Performance. */
export interface DashboardPersonBoard {
  employeeId: string;
  displayName: string;
  email?: string | null;
  /** Plain reposts. */
  reposts: number;
  repostsWithCommentary: number;
  /** Points earned since the 1st (UTC), adjustments and reversals included. */
  pointsThisMonth: number;
  /** Own posts written in Amplify and published, still on LinkedIn. Absent from an older API. */
  ownPostCount?: number;
  /** Those own posts, newest first. Never the text. */
  ownPosts?: { publishedAt: string; linkedinUrl: string | null; photoCount: number }[];
  campaigns: {
    campaignId: string;
    title: string;
    categoryCode: string;
    categoryLabel: string;
    isPriority: boolean;
    opensAt: string;
    closesAt: string;
    reposts: number;
    repostsWithCommentary: number;
    /** Points the person earned on this post. */
    points: number;
  }[];
  byCategory: { code: string; label: string; reposts: number; repostsWithCommentary: number; points: number }[];
}

export interface DashboardCampaignDetail {
  campaignId: string;
  title: string;
  categoryCode: string;
  categoryLabel: string;
  isPriority: boolean;
  opensAt: string;
  closesAt: string;
  reposts: number;
  shareOfConnected?: number | null;
  first24Hours: number;
  announcement: DashboardAnnouncement;
  byDay: { day: number; reposts: number }[];
  /** The post's card: text, picture and the LinkedIn link. Absent until the API sends them. */
  summary?: string | null;
  imageUrl?: string | null;
  resourceUrl?: string | null;
  resourceUrn?: string;
  /** Who reposted it, by name: plain reposts and reposts with the person's own comment. */
  people?: { reposts: DashboardPerson[]; withComments: DashboardPerson[] };
  /** Everyone who reposted, reacted to or commented on it: reposters first, by name. Absent from an older API. */
  members?: DashboardCampaignMember[];
  /** More than 2,000 people engaged, so `members` was cut (reposters are kept first). */
  membersTruncated?: boolean;
  repostsWithCommentary?: number;
}

export interface DashboardCampaigns {
  asOf: string;
  windowDays: number;
  peopleConnected?: number;
  campaigns: DashboardCampaignRow[];
  selected?: DashboardCampaignDetail | null;
  byCategory: { code: string; label: string; reposts: number; repostsWithCommentary?: number }[];
  /** This calendar month (UTC): reposts, reactions, comments and the reach of the month's reposts. */
  monthTotals?: {
    month: string;
    reposts: number;
    reactions: number;
    comments: number;
    reach: DashboardReach;
    /** Employees with a Reach connection (reach is measured for them only). */
    reachConsenting: number;
  };
}

/** One work location on the Participation board (people directory); small ones are merged into Other. */
export interface DashboardLocation {
  location: string;
  /** Directory headcount; at least `minGroupSize` except Other. */
  size: number;
  employees?: number | null;
  connected: number;
  reposted: number;
  active30Days: number;
  pointsThisMonth: number;
  reach: { membersReached: number; approximate: true };
}

export interface DashboardParticipation {
  asOf: string;
  funnel: {
    employees?: number | null;
    connected: number;
    reposted: number;
    active30Days: number;
    expired: number;
  };
  /** Largest first, Other last. Absent until the API sends it. */
  byLocation?: DashboardLocation[];
  /** `dashboards.min_group_size`. */
  minGroupSize?: number;
  reachConsenting?: number;
}

/** GET /me/connections/reach: the caller's consent to Amplify reading their own posts' analytics. */
export interface ReachConnection {
  connected: boolean;
  /** EXPIRED: the token lapsed and can't be renewed; connect again. */
  status: "NOT_CONNECTED" | "CONNECTED" | "EXPIRED";
  connectedAt: string | null;
  accessExpiresAt: string | null;
}

/** GET/PUT /me/mention-consent: whether colleagues may tag the caller (opt-in; version 0 = never decided). */
export interface MentionConsent {
  allowed: boolean;
  decidedAt: string | null;
  version: number;
}

/** GET /mentions: one person or page the caller can tag. */
export interface MentionSuggestion {
  /** `person:<employeeId>` or `org` */
  ref: string;
  kind: "PERSON" | "ORGANIZATION";
  displayName: string;
  team?: string | null;
}

/**
 * How someone heard about Amplify. SKIPPED is an answer too, so the question isn't asked again.
 */
export type ReferralChannel = "COLLEAGUE" | "NOVERA" | "MANAGER" | "OTHER" | "SKIPPED";

/** GET/PUT /me/referral. `answered` false: ask once, after the caller's next Amplify. */
export interface ReferralAnswer {
  answered: boolean;
  channel: ReferralChannel | null;
  referrerId: string | null;
  referrerName: string | null;
  otherText: string | null;
  answeredAt: string | null;
}

/** GET /referral/colleagues: a colleague for the "Who was it?" picker. */
export interface ReferralColleague {
  employeeId: string;
  displayName: string;
  team?: string | null;
}

/** LinkedIn's latest counts on one own post (Reach), as GET /dashboards/own-posts sends them. */
export interface OwnPostMetrics {
  reactions: number;
  comments: number;
  reshares: number;
  impressions: number;
  membersReached: number;
  /** UTC day of the reading, `YYYY-MM-DD`. */
  capturedOn: string;
}

/** One employee's own post on GET /dashboards/own-posts. */
export interface DashboardOwnPost {
  /** The ledger reference of the post's points. */
  reference: string;
  employeeId: string;
  name: string;
  /** When the post went out. */
  publishedAt: string;
  categoryCode: string | null;
  categoryLabel: string | null;
  /** The post on LinkedIn. */
  linkedinUrl: string | null;
  status: "ACTIVE" | "REMOVED";
  points: number;
  /** Null for authors without Reach, for submissions, and before the first reading. */
  metrics: OwnPostMetrics | null;
}

/** GET /dashboards/own-posts: employees' own posts of the last `windowDays` days, with totals (dashboard users). */
export interface DashboardOwnPosts {
  asOf: string;
  windowDays: number;
  totals: {
    ownPosts: number;
    authors: number;
    /** Posts with a LinkedIn reading. */
    measured: number;
    reactions: number;
    comments: number;
    reshares: number;
    impressions: number;
    membersReached: number;
    points: number;
  };
  items: DashboardOwnPost[];
}

/** GET /dashboards/influence (dashboard users only). */
export interface DashboardInfluence {
  days: number;
  asOf: string;
  newUsers: number;
  answered: number;
  skipped: number;
  namedColleague: number;
  /** Every channel except SKIPPED, fixed order; `pct` is the share of `answered`. */
  channels: { channel: Exclude<ReferralChannel, "SKIPPED">; count: number; pct: number }[];
  /** Most named first, up to 10. `shares`: shares published by the people who named them. */
  influencers: { employeeId: string; displayName: string; team?: string | null; namedBy: number; shares: number }[];
}

export interface DashboardGlance {
  asOf: string;
  month: string;
  reposts: { thisMonth: number; previousMonth: number };
  /** Last six calendar months, oldest first, the current month last. */
  monthly: { monthStart: string; reposts: number }[];
  participants: number;
  headcount?: number | null;
  campaignsLive: number;
  campaignsReachingTarget: { reached: number; live: number; thresholdPercent: number };
  shareSuccess: { published: number; attempts: number };
  bestCampaign?: {
    campaignId: string;
    title: string;
    categoryLabel: string;
    isPriority: boolean;
    reposts: number;
  } | null;
}

export interface ScorecardMeasure {
  key: "connected" | "expired" | "shareSuccess" | "chatCards" | "priorityReach" | "active30Days" | "repostsPerMonth";
  label: string;
  unit: "PERCENT" | "COUNT";
  value: number;
  numerator?: number | null;
  denominator?: number | null;
  target: number;
  comparison: "AT_LEAST" | "AT_MOST";
  status: "ON_TRACK" | "WATCH";
  note?: string | null;
}

export interface DashboardScorecard {
  asOf: string;
  measures: ScorecardMeasure[];
}

/** Server-side sort columns of /leaderboard/groups. `rank` is the points-based dense rank. */
export type GroupSort = "rank" | "name" | "points" | "participants" | "headcount" | "participation";
export type SortDir = "asc" | "desc";

export interface GroupBoardEntry {
  rank: number;
  /** Opaque team key, or the BU name. */
  key: string;
  name: string;
  businessUnit?: string | null;
  points: number;
  participants: number;
  headcount: number;
  participationRate: number;
}

export interface GroupBoard {
  period: string;
  by: "TEAM" | "BU" | "HOUSE";
  businessUnit?: string | null;
  asOf: string;
  totals: { headcount: number; participants: number; points: number };
  entries: GroupBoardEntry[];
  unassigned: { participants: number; points: number };
}

// ---- Own posts (amplify-api /external-shares, /me/external-shares, /po/external-shares) ------------------

/** Where a claim is: waiting for the PO team, approved, featured (AMPLIFIED) or declined (REJECTED). */
export type ExternalShareStatus = "PENDING" | "APPROVED" | "REJECTED" | "AMPLIFIED";

/** One claim, as the employee and the PO team see it. Claims are no longer sent: own posts are written in Amplify. */
export interface ExternalShare {
  id: string;
  /** Amplify's id for the person who sent it, the same id as GET /me `employee.employeeId`. */
  employeeId: string;
  campaignId?: string | null;
  action: "OWN_POST";
  evidenceUrl: string;
  evidenceHost: string;
  evidenceProvider: "linkedin" | "medium" | "other";
  status: ExternalShareStatus;
  decidedBy?: string | null;
  decidedAt?: string | null;
  /** Why it was declined; shown to the employee. */
  decisionReason?: string | null;
  amplifiedAt?: string | null;
  /** The employee's note for the reviewer. Absent until the API sends it. */
  note?: string | null;
  /** Who sent it, as Amplify recorded them. On GET /po/external-shares items only; null when unknown. */
  employeeName?: string | null;
  /** Their work email. On GET /po/external-shares items only; null when unknown. */
  employeeEmail?: string | null;
  createdAt: string;
  version: number;
}

/** GET /po/external-shares: one page of claims, oldest first. */
export interface ExternalSharePage {
  items: ExternalShare[];
  page: number;
  size: number;
  total: number;
}

// ---- Own posts written in Amplify (amplify-api /own-posts, /me/own-posts) --------------------------------

/** Where an own post is: waiting to go out, on LinkedIn, or not posted. */
export type OwnPostStatus = "QUEUED" | "PUBLISHED" | "FAILED";

/** Why an own post wasn't posted. */
export type OwnPostFailureReason = "NEEDS_RECONNECT" | "PROVIDER_REJECTED" | "RETRIES_EXHAUSTED";

/** One own post. The text isn't returned: Amplify keeps it only until LinkedIn has it. */
export interface OwnPost {
  id: string;
  status: OwnPostStatus;
  failureReason?: OwnPostFailureReason | null;
  requestedAt: string;
  publishedAt?: string | null;
  failedAt?: string | null;
  /** The post on LinkedIn, once published. */
  linkedinUrl?: string | null;
  /** It has a photo. */
  hasPhoto?: boolean;
  /** How many photos it has. */
  photoCount?: number;
  /** LinkedIn refused it with its photo (the photo may have expired): post it again. */
  photoRefused?: boolean;
  /** What it is about (a category code from GET /categories); null for one written before categories. */
  categoryCode?: string | null;
}

/** The rules a new own post must meet, with how much of the weekly limit the caller has used. */
export interface OwnPostRules {
  /** Own posts allowed in any 7 days; 0 = no limit. */
  weeklyLimit: number;
  /** Own posts the caller wrote in the last 7 days that didn't fail. */
  usedThisWeek: number;
  /** Fewest characters; 0 = no minimum. */
  minLength: number;
  /** Most characters (LinkedIn's limit). */
  maxLength: number;
  /** Text every post must contain, compared without case; null = none. */
  requiredText?: string | null;
  /** Most photos one post may carry (`own_post.max_photos`); 0 = photos are off. */
  maxPhotos?: number;
  /** Most people or pages one post or one repost's thoughts may tag (`mention.max_per_post`); absent = 5. */
  maxMentions?: number;
  /** Largest photo, bytes. */
  photoMaxBytes?: number;
  /** Photo types accepted. */
  photoTypes?: string[];
  /** Longest alt text per photo, characters. */
  altTextMaxLength?: number;
}

/** GET /me/own-posts. */
export interface OwnPostList {
  items: OwnPost[];
  rules: OwnPostRules;
}

// ---- Points (amplify-api /po/point-rules, /po/points/*, /team/{employeeId}/history, /po/people) ----------

/** What a points rule or a ledger row is for. */
export type PointAction =
  | "REPOST"
  | "REPOST_COMMENTARY"
  | "SHARE"
  | "SHARE_COMMENTARY"
  | "OWN_POST"
  | "OWN_POST_AMPLIFIED"
  | "REACTION"
  | "COMMENT"
  | "CHALLENGE_ENTRY"
  | "CHALLENGE_WINNER";

/** One version of a points rule. `inForce` marks the version used for new activity. */
export interface PointRule {
  id: string;
  action: PointAction;
  points: number;
  effectiveFrom: string;
  createdBy: string;
  createdAt: string;
  inForce: boolean;
}

/**
 * Where a history row stands for Coins: HELD counts toward its month's Coins, PAID became Coins, EXPIRED its month
 * closed without it becoming Coins (never paid), ACTION_REQUIRED waits for the PO team.
 */
export type LedgerSettlement = "HELD" | "PAID" | "EXPIRED" | "ACTION_REQUIRED";

/** One points ledger row. A reversal row cancels the row named in `reversesReference`. */
export interface LedgerEntry {
  /** History rows only: always LEDGER (a Coins conversion is a `CoinConversion`). */
  kind?: "LEDGER";
  reference: string;
  employeeId: string;
  campaignId?: string | null;
  sourceType: "ENGAGEMENT" | "EXTERNAL_SHARE" | "ADJUSTMENT" | "REVERSAL";
  action?: string | null;
  /** Signed: a removal or a reversal is negative. */
  points: number;
  /** The PO team's reason, on adjustment and reversal rows. The person the row belongs to sees it too. */
  reason?: string | null;
  reversesReference?: string | null;
  actorId?: string;
  createdAt: string;
  status?: "HELD" | "PAID" | null;
  /** History rows only: the title of the post the points were earned on. */
  campaignTitle?: string | null;
  /** History rows of an own post (OWN_POST) only: the post on LinkedIn; null when no valid post id was recorded. */
  ownPostUrl?: string | null;
  /** History rows only: the reference of the row that reversed this one; null when it stands. */
  reversedBy?: string | null;
  /** History rows only: where the row stands for Coins. */
  settlement?: LedgerSettlement;
  /**
   * History rows only, true on rows of the one-time catch-up (points earned before the monthly rule): they converted
   * together (PAID) or closed under the target (EXPIRED).
   */
  earlierPoints?: boolean;
  /** Pre-coin verification: UNVERIFIABLE rows couldn't be checked on LinkedIn and wait for the PO team. */
  verification?: LedgerVerification | null;
  /** UNVERIFIABLE only: why the row couldn't be checked. */
  verificationReason?: VerificationReason | null;
  /** On the reversal that removed an invalid activity, for the PO team only (everyone else gets null). */
  removalReason?: RemovalReason | null;
  /** History rows only: when the conversion paid this row; null while it is held. */
  paidAt?: string | null;
  /** History rows only: the `CNV-` reference of the conversion that paid this row. */
  coinReference?: string | null;
  /**
   * History rows of a repost or an own post only: LinkedIn's latest counts on the employee's post, when they allowed
   * Reach and it was measured. Counts only, they never change points. Absent or null otherwise.
   */
  shareMetrics?: PostEngagement | null;
}

/** LinkedIn's member post analytics for one of the employee's own LinkedIn posts (latest reading). */
export interface PostEngagement {
  impressions: number;
  membersReached: number;
  reactions: number;
  comments: number;
  reshares: number;
  /** UTC day of the reading, `YYYY-MM-DD`. */
  measuredOn: string;
}

/** Why the PO team removed an invalid activity. */
export type RemovalReason = "DUPLICATE" | "NOT_A_REAL_REPOST" | "SPAM" | "OTHER";

/** Whether the LinkedIn activity behind a row was checked before it converts to Coins. */
export type LedgerVerification = "VERIFIED" | "REMOVED" | "UNVERIFIABLE" | "PO_CLEARED";

/** Why a row couldn't be checked on LinkedIn. */
export type VerificationReason =
  | "NO_TOKEN"
  | "TOKEN_EXPIRED"
  | "NOT_PERMITTED"
  | "NO_ACTIVITY"
  | "SOURCE_NOT_FOUND"
  | "MEMBER_ERASED";

/** GET /po/points/action-required: a row waiting for the PO team, with whose it is. */
export interface ActionRequiredItem extends LedgerEntry {
  employeeName?: string | null;
  employeeEmail?: string | null;
}

/** One page of action-required rows, oldest first. */
export interface ActionRequiredPage {
  items: ActionRequiredItem[];
  page: number;
  size: number;
  total: number;
}

/** A Coins conversion's transfer: SENT, or IN_PROGRESS while the WSO2 Coins transfer isn't confirmed. */
export type CoinConversionStatus = "SENT" | "IN_PROGRESS";

/** One Coins conversion in GET /team/{employeeId}/history: `points` converted became `coins`. */
export interface CoinConversion {
  kind: "COIN_CONVERSION";
  /** The conversion's `CNV-` reference; the ledger rows it paid carry it as `coinReference`. */
  reference: string;
  employeeId: string;
  /** Points converted (whole blocks). */
  points: number;
  /** When the Coins were sent, else when the transfer was attempted. */
  createdAt: string;
  coins: number;
  conversionStatus: CoinConversionStatus;
  /** The WSO2 Coins transfer reference once SENT; null for teammates. */
  transferReference?: string | null;
}

/** One row of GET /team/{employeeId}/history: a ledger row or a Coins conversion. */
export type HistoryItem = LedgerEntry | CoinConversion;

/** GET /team/{employeeId}/history: one page of a person's ledger rows, newest first. `total` counts rows. */
export interface PointsHistory {
  employeeId: string;
  page: number;
  size: number;
  total: number;
  /** The person's all-time points: every row, not only this page. */
  totalPoints?: number;
  /** Their points not yet paid out as Coins. */
  heldPoints?: number;
  items: HistoryItem[];
}

/** POST /po/points/adjustments. */
export interface PointsAdjustment {
  employeeId: string;
  /** Signed, not zero, within ±10,000. */
  points: number;
  reason: string;
}

/** One match from GET /po/people: someone who has used Amplify. */
export interface AmplifyPersonMatch {
  employeeId: string;
  displayName: string | null;
  email: string;
}

// ---- Coins and settings (amplify-api /me/points, /point-values, /po/settings, /admin/settings) -------------

/** How often points become Coins: on the 1st of each month, every Monday, or every day. */
export type CoinSchedule = "MONTHLY" | "WEEKLY" | "DAILY";

/** POST /me/coins/wallet, and GET /me/points `coins.wallet`: the caller's WSO2 Coins wallet as Amplify captured it. */
export interface CoinWallet {
  /** Masked: the first 6 and last 4 characters, e.g. `0x12ab…9f3c`. */
  walletAddress: string;
  capturedAt: string;
}

/** GET /me/points `coins`: the conversion rate and schedule, and the caller's progress toward the next Coins. */
export interface CoinsStanding {
  /** False while Coins aren't sent to wallets yet; points keep counting. */
  walletsEnabled: boolean;
  /** Points in one conversion block. */
  blockPoints: number;
  /** Coins one block becomes. */
  blockCoins: number;
  schedule: CoinSchedule;
  /** Points not yet paid out as Coins. */
  heldPoints: number;
  /** Points that became Coins (PAID rows less the carry; not points waiting for the PO team). Omitted when unavailable. */
  convertedPoints?: number;
  /** What the last conversion carried over (a part block, or what a cap held back); counts toward the next block. */
  carryPoints: number;
  /** Points toward the next block (held plus carry), 0 to `blockPoints - 1`. */
  pointsTowardNext: number;
  /** Coins the conversion has sent to the caller. */
  coinsReceived: number;
  /** The captured wallet (masked); null until POST /me/coins/wallet has found one. */
  wallet: CoinWallet | null;
  /**
   * The monthly rule (amplify-api V043): a month's points convert in full once they reach `thresholdPoints`, on
   * `conversionDay` of the next month; nothing carries over. Absent from an older Backend (the block rule then).
   */
  rule?: "MONTHLY_THRESHOLD";
  /** Points a month must reach for its points to become Coins. */
  thresholdPoints?: number;
  /** Points earned this UTC month, as the monthly leaderboard counts them. */
  monthPoints?: number;
  /** Points still needed this month (0 once reached). */
  pointsToThreshold?: number;
  /** Day of the next month (1-28) a month's Coins are sent. */
  conversionDay?: number;
  /** When this month's points convert, `YYYY-MM-DD`. */
  nextConversionOn?: string;
  /** Points of closed months that didn't become Coins. */
  expiredPoints?: number;
}

/** GET /me/points: the caller's standing for one period, and their Coins. */
export interface MyPoints {
  /** The period asked for: `ALL`, `YYYY-MM` or `YYYY-Qn`. */
  period: string;
  standing: PersonalStanding;
  coins: CoinsStanding;
  monthly: { month: string; points: number; actions: number }[];
}

/** GET /point-values `values`: the points each action earns today, by action. Actions without a rule are absent. */
export type PointValues = Partial<Record<PointAction, number>>;

/** One setting as GET /po/settings and GET /admin/settings list it. */
export interface AmplifySetting {
  key: string;
  /** A JSON number, boolean or string. */
  value: unknown;
  /** Sent back with a change; a stale one is refused with 409 VERSION_CONFLICT. */
  version: number;
  updatedBy: string;
  updatedAt: string;
}

/** GET and PUT /po/settings and /admin/settings. */
export interface SettingList {
  settings: AmplifySetting[];
  /** Only on a PUT that changed a schedule setting. */
  schedulerSync?: "SYNCED" | "PENDING" | "NOT_CONFIGURED";
  /** `/admin/settings` only: whether the WSO2 Coins service is set up (shown beside Send Coins to wallets). */
  coins?: CoinsServiceStatus;
}

/** A dependency's circuit breaker; NOT_CONFIGURED = no URL or client in this deployment. */
export type BreakerState = "CLOSED" | "HALF_OPEN" | "OPEN" | "NOT_CONFIGURED";

/** GET /admin/settings `coins`: whether the WSO2 Coins service is configured, and its breaker. */
export interface CoinsServiceStatus {
  connected: boolean;
  breaker: BreakerState;
}

/** One change in PUT /po/settings or /admin/settings: the new value and the version it was read at. */
export interface SettingChange {
  key: string;
  value: number | boolean | string;
  version: number;
}

/** One person on a closed month's final board (GET /admin/leaderboard/months/{month}). */
export interface PastLeaderboardEntry {
  rank: number;
  displayName: string;
  email: string | null;
  points: number;
  /** When they reached their points (ISO time); ties are listed by who got there first. */
  reachedAt: string | null;
}

/** A closed month's final company board, CAN_ADMIN only. */
export interface PastLeaderboard {
  /** `YYYY-MM`. */
  month: string;
  monthStart: string;
  monthEnd: string;
  generatedAt: string;
  people: number;
  entries: PastLeaderboardEntry[];
}

/** A department in the team picker: `key` is the GET /leaderboard/groups?by=TEAM key GET /leaderboard/team takes. */
export interface Department {
  key: string;
  name: string;
}
