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

// Wire types of the ONE_WSO2_REWARDS_BACKEND_URL backend, as its OpenAPI document
// describes them. Dates are "YYYY-MM-DD" strings and timestamps are ISO-8601
// strings. Coin amounts are whole coins, except wallet balances, which arrive as
// decimal strings so no precision is lost. The backend never returns an email
// address of anyone but the caller and the people an organizer search finds.

/** The body of every error response. Clients branch on `errorCode`, never on `message`. */
export interface RewardsErrorBody {
  readonly message: string;
  /** A stable snake_case code; absent on the plain 400s the message already explains. */
  readonly errorCode?: string;
}

/** A House, as HR names it. */
export interface RewardsHouse {
  readonly id: number;
  readonly name: string;
}

/**
 * GET /users/me: the caller and what HR says about them, for the claim form's
 * approver line. When HR could not be read, `hrAvailable` is false and the four
 * HR fields are null. When HR answers but has no record of the caller,
 * `hrAvailable` is true, `canClaim` is false and the other three are null.
 */
export interface RewardsMe {
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  /** False only when the caller's own HR lookup failed. */
  readonly hrAvailable: boolean;
  /** The HR status, such as "Active" or "Marked leaver". */
  readonly employeeStatus: string | null;
  /** True for Active and Marked leaver; false when HR has no record of the caller; null when HR could not be read. */
  readonly canClaim: boolean | null;
  /** The lead's display name, never the lead's email. Null when there is no lead or the lookup failed. */
  readonly leadName: string | null;
  /** The caller's House, or null when HR has none for them. */
  readonly house: RewardsHouse | null;
}

/**
 * Who reviews an activity's claims. AUTOMATIC activities (tenure) are added by
 * the system and never claimed.
 */
export type RewardsApprover =
  | "LEAD"
  | "PEOPLE_OPS"
  | "HOUSE_OR_PEOPLE_OPS"
  | "ORGANIZER"
  | "ORGANIZER_OR_PEOPLE_OPS"
  | "AUTOMATIC";

/** One activity on the shelf. */
export interface RewardsCatalogActivity {
  /** A stable slug, such as "external-certification". */
  readonly id: string;
  readonly name: string;
  readonly coins: number;
  /** The yearly limit, or null when there is none. */
  readonly maxPerYear: number | null;
  readonly approver: RewardsApprover;
  /** True when a claim for it may name an organizer. */
  readonly takesOrganizer: boolean;
  /** "hackathon" for both hackathon activities, else null. A claim for one needs an event name. */
  readonly eventGroup: string | null;
  /** True when the system adds it; there is nothing to claim. */
  readonly automatic: boolean;
  /** Replaces the limit wording when set, such as "Once" or "Every anniversary". */
  readonly limitText: string | null;
  readonly hint: string | null;
}

/** A group of activities inside a category. */
export interface RewardsCatalogSubcategory {
  readonly id: string;
  readonly name: string;
  readonly activities: readonly RewardsCatalogActivity[];
}

/** A top-level group of activities, such as Learning. */
export interface RewardsCatalogCategory {
  readonly id: string;
  readonly name: string;
  readonly caption: string;
  readonly subcategories: readonly RewardsCatalogSubcategory[];
}

/** GET /catalog: the claim rules and every active activity, in shelf order. */
export interface RewardsCatalog {
  /** The earliest date a claim may name. */
  readonly launchDate: string;
  /** How many days back a claim may name; 0 means no window. */
  readonly claimWindowDays: number;
  readonly categories: readonly RewardsCatalogCategory[];
}

/** One coin wallet of the caller, from GET /wallets. */
export interface RewardsWallet {
  readonly walletAddress: string;
  /** A decimal string such as "202.50". */
  readonly balance: string;
  /** The wallet coins go to unless the caller picks another. Listed first. */
  readonly defaultWallet: boolean;
}

/** One active employee, as the organizer search shows them (GET /employees). */
export interface RewardsEmployee {
  /** The work email, lower-case. */
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
}

/** The yearly slots the caller holds on one activity (GET /users/me/limits). */
export interface RewardsLimit {
  readonly activityId: string;
  readonly maxPerYear: number;
  /** Waiting and approved claims in the year. */
  readonly used: number;
}

/** POST /claims. */
export interface RewardsCreateClaim {
  /** Made once by the form and sent again on a retry: a repeated id returns the first claim. */
  readonly clientRequestId: string;
  readonly activityId: string;
  /** The date the activity was completed, "YYYY-MM-DD". */
  readonly dateCompleted: string;
  /** One to 500 characters after trimming. */
  readonly note: string;
  /** One of the caller's own wallets. */
  readonly walletAddress: string;
  /** Ids from POST /evidence, at most three. */
  readonly evidenceIds?: readonly string[];
  /** https links, at most three. At least one file or link is required. */
  readonly links?: readonly string[];
  /** For activities that take an organizer: an active employee from GET /employees, not the caller. */
  readonly organizerEmail?: string | null;
  /** Required for hackathon activities (3 to 120 characters). */
  readonly eventName?: string | null;
}

/** The activity as it was when the claim was sent. */
export interface RewardsClaimActivity {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly subcategory: string;
}

/** Who reviews a claim, as resolved when it was sent. Never an email. */
export interface RewardsClaimApprover {
  readonly kind: "LEAD" | "ORGANIZER" | "PEOPLE_OPS" | "HOUSE_OR_PEOPLE_OPS";
  /** The lead's or organizer's name; null for the other kinds. */
  readonly name: string | null;
  /** The House name for HOUSE_OR_PEOPLE_OPS; null otherwise, or when HR has no name for it. */
  readonly house: string | null;
}

/** A claim's state. */
export type RewardsClaimStatus = "WAITING" | "APPROVED" | "REJECTED" | "WITHDRAWN";

/** How a claim was decided. */
export interface RewardsClaimDecision {
  readonly outcome: "APPROVED" | "REJECTED";
  /** Set when rejected. */
  readonly reason: string | null;
  readonly byName: string | null;
  readonly at: string;
}

/** One file attached to a claim. */
export interface RewardsClaimEvidence {
  readonly id: string;
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly contentType: string;
  /**
   * A 15-minute download URL. Given by GET /claims/{claimNo} and the withdrawal response only; null in
   * POST /claims, in lists, and everywhere when evidence storage is off.
   */
  readonly url: string | null;
}

/** One entry of a claim's history. */
export interface RewardsClaimEvent {
  readonly type: "SUBMITTED" | "WITHDRAWN" | "APPROVED" | "REJECTED";
  readonly at: string;
  /** "you" for the caller, else the person's name. */
  readonly by: string;
}

/** A claim as a list shows it: no note, evidence, links or history. */
export interface RewardsClaimSummary {
  /** "RW-" and at least four digits. */
  readonly claimNo: string;
  readonly status: RewardsClaimStatus;
  readonly activity: RewardsClaimActivity;
  /** Fixed when the claim was sent. */
  readonly coins: number;
  readonly dateCompleted: string;
  /** The wallet the coins go to. */
  readonly walletAddress: string;
  readonly approver: RewardsClaimApprover;
  /** The hackathon name as typed; null for other activities. */
  readonly eventName: string | null;
  /** Null until the claim is approved or rejected. */
  readonly decision: RewardsClaimDecision | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** A whole claim: GET /claims/{claimNo}, POST /claims and the withdrawal response. */
export interface RewardsClaim extends RewardsClaimSummary {
  readonly note: string;
  readonly evidence: readonly RewardsClaimEvidence[];
  readonly links: readonly string[];
  readonly history: readonly RewardsClaimEvent[];
}

/** How many claims the caller has in each state. All four are always present. */
export type RewardsClaimCounts = Readonly<Record<RewardsClaimStatus, number>>;

/** GET /claims: a page of the caller's claims, newest first. */
export interface RewardsClaimList {
  readonly items: readonly RewardsClaimSummary[];
  /** Claims in the list before paging; with a status filter, the claims in that state. */
  readonly total: number;
  /** The caller's claims per state, whatever the status filter says. */
  readonly counts: RewardsClaimCounts;
}

/** The kinds of file an upload may be, judged by the backend from the file's bytes. */
export type RewardsEvidenceContentType = "application/pdf" | "image/jpeg" | "image/png";

/** POST /evidence: one stored file that no claim has taken yet. */
export interface RewardsEvidenceUpload {
  /** Send this in `evidenceIds` on POST /claims. */
  readonly id: string;
  /** Text only: the base name, at most 120 characters. */
  readonly fileName: string;
  readonly sizeBytes: number;
  readonly contentType: RewardsEvidenceContentType;
}
