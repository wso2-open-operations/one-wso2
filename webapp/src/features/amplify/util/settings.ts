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

import type { AmplifySetting, SettingChange } from "../api/amplifyTypes";

/** Points in one conversion block (`/po/settings` and `/admin/settings`). */
export const COIN_BLOCK_POINTS = "coin.block_points";
/** Coins one block becomes. */
export const COIN_BLOCK_COINS = "coin.block_coins";
/** How often points converted before the monthly rule: MONTHLY, WEEKLY or DAILY (an older Backend lists it). */
export const COIN_SCHEDULE = "coin.schedule";
/** Points a month must reach for its points to become Coins (`/admin/settings` only, the monthly rule). */
export const COIN_MONTH_THRESHOLD = "coin.month_threshold_points";
/** Day of the next month (1-28) a month's points convert (`/admin/settings` only). */
export const COIN_CONVERSION_DAY = "coin.conversion_day";
/** Whether Coins are sent to wallets (`/admin/settings` only). */
export const COIN_WALLETS_ENABLED = "coin.wallets_enabled";
/** "Amplify posting": off stops every "Post it for me" share at once (`/admin/settings` only). */
export const SHARING_ENABLED = "sharing.enabled";
/** LinkedIn posts per UTC day, all employees (amplify-jobs' own ceiling still applies). */
export const MAX_POSTS_PER_DAY = "sharing.max_posts_per_day";
/** LinkedIn posts in any rolling hour, all employees; 0 = off. */
export const MAX_POSTS_PER_HOUR = "sharing.max_posts_per_hour";
/** Minutes after a post opens that its reposts are spread over; 0 = off. the Amplify settings shows it in hours. */
export const SPREAD_MINUTES = "sharing.spread_minutes";
/** Least minutes between two posts of one employee; 0 = off. */
export const PUBLISH_GAP_MINUTES = "sharing.publish_gap_minutes";
/** Most Coins one person gets in one conversion run (`/admin/settings` only). */
export const COIN_MAX_PER_PERSON = "coin.max_coins_per_person";
/** Most Coins one period's conversion sends in all (`/admin/settings` only). */
export const COIN_MAX_PER_RUN = "coin.max_coins_per_run";
/** The deletion check (admins): whether it runs. */
export const RECHECK_ENABLED = "engagement.recheck_enabled";
/** When the deletion check runs, e.g. `@every 15m`. */
export const RECHECK_SCHEDULE = "engagement.recheck_schedule";
/** Least minutes between two checks of one post. */
export const RECHECK_INTERVAL = "engagement.recheck_interval_minutes";
/** How many days back the deletion check looks. */
export const RECHECK_WINDOW_DAYS = "engagement.recheck_window_days";
/** Most posts one deletion check run looks at. */
export const RECHECK_MAX_PER_RUN = "engagement.recheck_max_per_run";
/** LinkedIn calls the deletion check may use a UTC day (never above each API's own budget). */
export const RECHECK_DAILY_BUDGET = "engagement.recheck_daily_call_budget";
/** The deletion check's number settings, in the order the Amplify settings shows them. */
export const RECHECK_NUMBERS = [RECHECK_INTERVAL, RECHECK_WINDOW_DAYS, RECHECK_MAX_PER_RUN, RECHECK_DAILY_BUDGET] as const;
/** The "Check every" field, in minutes; it is saved as `@every <n>m`. */
export const RECHECK_EVERY_MINUTES = "engagement.recheck_schedule#minutes";

/** Own posts one person may submit per UTC day; 0 = no limit. */
export const OWN_POST_DAILY_LIMIT = "external_share.daily_limit";
/** Most people or pages one post or one repost's thoughts may tag (ADR-052 amendment 2026-12-14). */
export const MENTION_MAX_PER_POST = "mention.max_per_post";

/** Posts one person may write in Amplify per week; 0 = no limit (`/po/settings` and `/admin/settings`). */
export const OWN_POST_WEEKLY_LIMIT = "own_post.weekly_limit";
/** Fewest characters a post written in Amplify needs; 0 = any length. */
export const OWN_POST_MIN_LENGTH = "own_post.min_length";
/** Text every post written in Amplify must include, e.g. a hashtag; empty = none. */
export const OWN_POST_REQUIRED_TEXT = "own_post.required_text";
/** Most photos one post written in Amplify may carry; 0 = photos off. */
export const OWN_POST_MAX_PHOTOS = "own_post.max_photos";

/** Engagement sync (admins): whether reactions, comments and native reposts on page posts are read. */
export const ENGAGEMENT_SYNC_ENABLED = "engagement.sync_enabled";
/** When the engagement sync runs (cron or `@every`, at least 15 minutes apart). */
export const ENGAGEMENT_SCHEDULE = "engagement.schedule";
/** LinkedIn calls the engagement sync and reach may use a UTC day, together. */
export const ENGAGEMENT_DAILY_BUDGET = "engagement.daily_call_budget";

/** Reach (admins): whether impressions on employees' reposts are read. */
export const REACH_ENABLED = "reach.enabled";
/** When reach is read (cron or `@every`, at least an hour apart). */
export const REACH_SCHEDULE = "reach.schedule";
/** How many days back reach reads reposts. */
export const REACH_WINDOW_DAYS = "reach.window_days";

/** Pre-coin check (admins): how recently a post must have been seen on LinkedIn to convert, in hours. */
/** Whether shares are checked on LinkedIn before they become Coins (off by default: LinkedIn refuses the read). */
export const COIN_VERIFICATION_ENABLED = "coin.verification_enabled";
export const COIN_VERIFY_MAX_AGE = "coin.verify_max_age_hours";
/** LinkedIn calls the pre-coin check may use a UTC day. */
export const COIN_VERIFY_BUDGET = "coin.verify_member_daily_call_budget";

/** A schedule the Amplify settings offers: what it saves and how it reads. */
export interface ScheduleChoice {
  /** The schedule expression saved to the setting, e.g. `0 * * * *`. */
  value: string;
  /** What the choice reads as on the Amplify settings, e.g. "Every hour". */
  label: string;
}

/** Engagement sync schedules (amplify-api refuses an `@every` under 15 minutes). Seeded: every 2 hours. */
export const SYNC_SCHEDULES: readonly ScheduleChoice[] = [
  { value: "*/15 * * * *", label: "Every 15 minutes" },
  { value: "*/30 * * * *", label: "Every 30 minutes" },
  { value: "0 * * * *", label: "Every hour" },
  { value: "0 */2 * * *", label: "Every 2 hours" },
  { value: "0 */6 * * *", label: "Every 6 hours" },
  { value: "0 3 * * *", label: "Once a day (03:00 UTC)" },
];

/** Reach schedules (at most hourly). Seeded: once a day at 03:30 UTC. */
export const REACH_SCHEDULES: readonly ScheduleChoice[] = [
  { value: "0 * * * *", label: "Every hour" },
  { value: "0 */6 * * *", label: "Every 6 hours" },
  { value: "30 3 * * *", label: "Once a day (03:30 UTC)" },
];

/** The choices for a schedule field: the offered ones, plus the saved schedule as it is when it isn't one of them. */
export function scheduleChoices(choices: readonly ScheduleChoice[], saved: string | null): ScheduleChoice[] {
  if (saved === null || choices.some((c) => c.value === saved)) return [...choices];
  return [...choices, { value: saved, label: `Custom: ${saved}` }];
}

/** Most characters `own_post.required_text` may hold. */
export const REQUIRED_TEXT_MAX = 100;

/** The range amplify-api accepts for a number setting. */
export interface SettingRange {
  min: number;
  max: number;
}

/** The ranges of the number settings the Amplify settings edits (amplify-api `EDITABLE_SETTINGS`). */
export const SETTING_RANGES = {
  [COIN_BLOCK_POINTS]: { min: 1, max: 10_000 },
  /** Coins, at most 2 decimal places: 1 point = 0.01 Coins is 1 point = 0.01 Coins. */
  [COIN_BLOCK_COINS]: { min: 0.01, max: 1000 },
  [COIN_MAX_PER_PERSON]: { min: 1, max: 1_000_000 },
  [COIN_MAX_PER_RUN]: { min: 1, max: 100_000_000 },
  [COIN_MONTH_THRESHOLD]: { min: 1, max: 100_000 },
  [COIN_CONVERSION_DAY]: { min: 1, max: 28 },
  [OWN_POST_DAILY_LIMIT]: { min: 0, max: 50 },
  [MENTION_MAX_PER_POST]: { min: 1, max: 20 },
  [RECHECK_INTERVAL]: { min: 1, max: 10_080 },
  [RECHECK_WINDOW_DAYS]: { min: 1, max: 90 },
  [RECHECK_MAX_PER_RUN]: { min: 1, max: 1000 },
  [RECHECK_DAILY_BUDGET]: { min: 0, max: 100_000 },
  /** amplify-api refuses a schedule under a minute; a day is the most the field offers. */
  [RECHECK_EVERY_MINUTES]: { min: 1, max: 1440 },
  [MAX_POSTS_PER_DAY]: { min: 0, max: 10_000 },
  [MAX_POSTS_PER_HOUR]: { min: 0, max: 10_000 },
  [PUBLISH_GAP_MINUTES]: { min: 0, max: 1440 },
  /** In hours, as the Amplify settings shows it: 0 to 24 (`sharing.spread_minutes` allows 0–1440). */
  [SPREAD_MINUTES]: { min: 0, max: 24 },
  [OWN_POST_WEEKLY_LIMIT]: { min: 0, max: 50 },
  [OWN_POST_MIN_LENGTH]: { min: 0, max: 1000 },
  [OWN_POST_MAX_PHOTOS]: { min: 0, max: 20 },
  [ENGAGEMENT_DAILY_BUDGET]: { min: 0, max: 100_000 },
  [REACH_WINDOW_DAYS]: { min: 1, max: 90 },
  [COIN_VERIFY_MAX_AGE]: { min: 2, max: 720 },
  [COIN_VERIFY_BUDGET]: { min: 0, max: 100_000 },
} as const satisfies Record<string, SettingRange>;

/** The setting with `key`, if the list has it. */
export function findSetting(settings: readonly AmplifySetting[], key: string): AmplifySetting | undefined {
  return settings.find((s) => s.key === key);
}

/** A whole-number setting's value; null when missing or not a whole number. */
export function numberSetting(settings: readonly AmplifySetting[], key: string): number | null {
  const value = findSetting(settings, key)?.value;
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

/** A Coin amount setting's value (more than 0, at most 2 decimal places); null when missing or not one. */
export function coinSetting(settings: readonly AmplifySetting[], key: string): number | null {
  const value = findSetting(settings, key)?.value;
  return typeof value === "number" && isCoinAmount(value) ? value : null;
}

/** Whether `n` is a Coin amount: more than 0 with at most 2 decimal places. */
export function isCoinAmount(n: number): boolean {
  return Number.isFinite(n) && n > 0 && Math.abs(Math.round(n * 100) - n * 100) < 1e-6;
}

/** A true/false setting's value; null when missing or not a boolean. */
export function booleanSetting(settings: readonly AmplifySetting[], key: string): boolean | null {
  const value = findSetting(settings, key)?.value;
  return typeof value === "boolean" ? value : null;
}

/** A text setting's value; null when missing or not a string. */
export function stringSetting(settings: readonly AmplifySetting[], key: string): string | null {
  const value = findSetting(settings, key)?.value;
  return typeof value === "string" ? value : null;
}

/** The whole number a field holds, within `range`. Null for anything else (blank, a fraction, out of range). */
export function parseWholeNumber(text: string, range: SettingRange): number | null {
  const value = text.trim();
  if (!/^\d{1,9}$/.test(value)) return null;
  const n = Number(value);
  return n >= range.min && n <= range.max ? n : null;
}

/** The Coin amount a field holds (e.g. 0.01, 2.5, 10), within `range`. Null for blank, more than 2 decimal places, or out of range. */
export function parseCoinAmount(text: string, range: SettingRange): number | null {
  const value = text.trim();
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value) && !/^\.\d{1,2}$/.test(value)) return null;
  const n = Number(value);
  return n >= range.min && n <= range.max ? n : null;
}

/**
 * The changes that turn `settings` into `next`: one per key whose value differs, each with the version it was read
 * at. A key the list doesn't have is left out, since it can't be saved without a version.
 */
export function settingChanges(
  settings: readonly AmplifySetting[],
  next: Readonly<Record<string, number | boolean | string>>,
): SettingChange[] {
  const changes: SettingChange[] = [];
  for (const [key, value] of Object.entries(next)) {
    const current = findSetting(settings, key);
    if (current && current.value !== value) changes.push({ key, value, version: current.version });
  }
  return changes;
}

/** A key for a settings form that changes whenever any setting's version does, so the form starts again. */
export function settingsFormKey(settings: readonly AmplifySetting[]): string {
  return settings.map((s) => `${s.key}@${s.version}`).join("|");
}

/** The spread field's text for a saved number of minutes: whole hours when it divides, else hours with decimals. */
export function spreadHoursText(minutes: number | null): string {
  if (minutes === null) return "";
  return String(Math.round((minutes / 60) * 100) / 100);
}

/**
 * The minutes of an `@every` schedule such as `@every 15m`, `@every 1h` or `@every 1h30m`; null for anything else
 * (a cron expression, seconds), which the Amplify settings then shows as it is and leaves alone.
 */
export function everyMinutes(schedule: string | null): number | null {
  const m = /^@every\s+(?:(\d{1,3})h)?(?:(\d{1,4})m)?$/.exec(schedule?.trim() ?? "");
  if (!m || (m[1] === undefined && m[2] === undefined)) return null;
  const minutes = Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
  return minutes > 0 ? minutes : null;
}

/** The schedule that runs every `minutes` minutes. */
export function everySchedule(minutes: number): string {
  return `@every ${minutes}m`;
}
