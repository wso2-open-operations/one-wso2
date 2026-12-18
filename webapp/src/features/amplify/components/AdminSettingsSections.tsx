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

import { useState, type ReactNode } from "react";
import { Box, Button, Divider, Skeleton, Switch, TextField, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { LinkedinIcon } from "@components/icons/LinkedinIcon";
import { useNotifications } from "@context/notifications/NotificationsContext";
import type { AmplifySetting, CoinSchedule, PointAction, PointRule, PointValues } from "../api/amplifyTypes";
import {
  useAmplifySettings,
  useCoinsServiceStatus,
  useMyPoints,
  usePointRules,
  usePointValues,
  type SettingsScope,
} from "../api/useAmplifyData";
import { useAmplifyGrant } from "../api/useAmplifyEditorAccess";
import { useSaveSettings, useSetPointRule } from "../api/useAmplifyMutations";
import { SETTINGS_CONFLICT_MESSAGE, describeAmplifyError } from "../util/amplifyError";
import { SCHEDULE_LABELS, coinNum, isCoinSchedule, monthCoins, ordinal, rateExample, walletsStatusText } from "../util/coins";
import { num } from "../util/dashboardFormat";
import { MAX_RULE_POINTS, parseRulePoints } from "../util/points";
import {
  COIN_BLOCK_COINS,
  COIN_BLOCK_POINTS,
  COIN_CONVERSION_DAY,
  COIN_MAX_PER_PERSON,
  COIN_MONTH_THRESHOLD,
  COIN_MAX_PER_RUN,
  COIN_SCHEDULE,
  COIN_VERIFY_BUDGET,
  COIN_VERIFICATION_ENABLED,
  COIN_VERIFY_MAX_AGE,
  COIN_WALLETS_ENABLED,
  ENGAGEMENT_DAILY_BUDGET,
  ENGAGEMENT_SCHEDULE,
  ENGAGEMENT_SYNC_ENABLED,
  OWN_POST_DAILY_LIMIT,
  MENTION_MAX_PER_POST,
  OWN_POST_MAX_PHOTOS,
  OWN_POST_MIN_LENGTH,
  OWN_POST_REQUIRED_TEXT,
  OWN_POST_WEEKLY_LIMIT,
  REACH_ENABLED,
  REACH_SCHEDULE,
  REACH_SCHEDULES,
  REACH_WINDOW_DAYS,
  REQUIRED_TEXT_MAX,
  SYNC_SCHEDULES,
  findSetting,
  scheduleChoices,
  type ScheduleChoice,
  MAX_POSTS_PER_DAY,
  MAX_POSTS_PER_HOUR,
  PUBLISH_GAP_MINUTES,
  RECHECK_DAILY_BUDGET,
  RECHECK_ENABLED,
  RECHECK_EVERY_MINUTES,
  RECHECK_INTERVAL,
  RECHECK_MAX_PER_RUN,
  RECHECK_NUMBERS,
  RECHECK_SCHEDULE,
  RECHECK_WINDOW_DAYS,
  SETTING_RANGES,
  SHARING_ENABLED,
  SPREAD_MINUTES,
  booleanSetting,
  coinSetting,
  everyMinutes,
  everySchedule,
  numberSetting,
  parseCoinAmount,
  parseWholeNumber,
  settingChanges,
  settingsFormKey,
  spreadHoursText,
  stringSetting,
} from "../util/settings";
import { CoinMark } from "./AmplifyTone";
import LinkedInPageConnection from "./LinkedInPageConnection";
import { AMPLIFY_RADIUS } from "../util/radius";

/** The help text under Send Coins to wallets. */
export const WALLETS_HELP =
  "Off until the WSO2 Coins service is ready. Points keep counting and convert on the first run after it's on.";

/** Under the wallet switch while it is on. */
export const WALLETS_ON_HELP = "On: points convert on the schedule and the Coins go to each person's WSO2 Coins wallet.";

/** The help under the check-before-Coins switch. */
export const VERIFICATION_HELP =
  "Off: points convert without a LinkedIn check (LinkedIn doesn't let Amplify read members' posts); the PO team reverses a post found deleted. On: a post converts only once LinkedIn showed it, or a PO cleared it.";

/** The two Coins limits admins set under Send Coins to wallets. */
export const PER_PERSON_CAP_LABEL = "Coins per run, one person";
export const PER_RUN_CAP_LABEL = "Coins per run, all employees";
/** The help under the per-person limit. */
export const CAPS_HELP = "Points a limit holds back carry over to the next run.";

/** Beside the wallet switch for the PO team, who see it but can't change it. */
export const MANAGED_BY_ADMINS = "Managed by admins";

/** The note under Point values. */
export const NEW_ACTIVITY_ONLY_NOTE = "New values apply to new activity; points already earned don't change.";

/** The help text under Amplify posting. */
export const POSTING_HELP = "Turn off to stop all posting at once. Repost on LinkedIn still works.";

/** The posting limits the Amplify settings edits as plain numbers, in the order design 07 draws them. */
const POSTING_LIMITS = [MAX_POSTS_PER_DAY, MAX_POSTS_PER_HOUR, PUBLISH_GAP_MINUTES] as const;
type PostingLimit = (typeof POSTING_LIMITS)[number];

/** The help under the deletion check's switch. */
export const RECHECK_HELP =
  "Checks recent posts, reposts, reactions and comments that earned points; one deleted on LinkedIn has its points taken back.";

/** The deletion check's number fields: label, help and unit. */
const RECHECK_FIELDS: Record<(typeof RECHECK_NUMBERS)[number], { label: string; help: string; unit: string }> = {
  [RECHECK_INTERVAL]: { label: "Check one post at most every", help: "Lower finds a deletion sooner and uses more calls.", unit: "min" },
  [RECHECK_WINDOW_DAYS]: { label: "Look back", help: "Older posts are checked before each Coins conversion.", unit: "days" },
  [RECHECK_MAX_PER_RUN]: { label: "Posts checked a run", help: "Newest first.", unit: "posts" },
  [RECHECK_DAILY_BUDGET]: {
    label: "LinkedIn calls a day",
    help: "Kept below the daily limits so the check before Coins always has calls left. 0 stops it.",
    unit: "calls",
  },
};

/** A setting edited through the shared field list: a switch, a whole number, a schedule choice or a short text. */
type ExtraField =
  | { key: string; kind: "switch"; label: string; help: string }
  | { key: keyof typeof SETTING_RANGES; kind: "number"; label: string; help?: string; unit: string }
  | { key: string; kind: "schedule"; label: string; help?: string; choices: readonly ScheduleChoice[] }
  | { key: string; kind: "text"; label: string; help?: string; maxLength: number };

/** A field's value while it is edited: the switch's state, or the text in the box. */
type ExtraText = string | boolean;

/** The own-post rules for posts written in Amplify (PO team and admins), in the Own posts card. */
const OWN_POST_FIELDS: readonly ExtraField[] = [
  {
    key: OWN_POST_WEEKLY_LIMIT,
    kind: "number",
    label: "Posts one person can write a week",
    help: "Posts written in Amplify. 0 means no limit.",
    unit: "posts",
  },
  { key: OWN_POST_MIN_LENGTH, kind: "number", label: "Shortest post", help: "0 allows any length.", unit: "characters" },
  {
    key: OWN_POST_REQUIRED_TEXT,
    kind: "text",
    label: "Text every post must include",
    help: "For example a hashtag. Leave empty for none.",
    maxLength: REQUIRED_TEXT_MAX,
  },
  { key: OWN_POST_MAX_PHOTOS, kind: "number", label: "Photos a post can have", help: "0 turns photos off.", unit: "photos" },
];

/** The help under the engagement sync switch. */
export const SYNC_HELP =
  "Reads reactions, comments and reposts on the page's campaign posts and gives their points. Needs the page connected.";

/** The help under the reach switch. */
export const REACH_HELP = "Reads the views, likes, comments and reshares of employees' reposts and own posts, for everyone who turned Reach on.";

/** The admin-only cards edited through the shared field list, in the order the Amplify settings shows them. */
const SYNC_CARDS: readonly { title: string; fields: readonly ExtraField[] }[] = [
  {
    title: "Engagement sync",
    fields: [
      { key: ENGAGEMENT_SYNC_ENABLED, kind: "switch", label: "Engagement sync", help: SYNC_HELP },
      { key: ENGAGEMENT_SCHEDULE, kind: "schedule", label: "Run the sync", choices: SYNC_SCHEDULES },
      {
        key: ENGAGEMENT_DAILY_BUDGET,
        kind: "number",
        label: "LinkedIn calls a day, sync and reach",
        help: "Shared by the sync and reach; LinkedIn allows the app 500 a day. 0 stops both.",
        unit: "calls",
      },
    ],
  },
  {
    title: "Reach",
    fields: [
      { key: REACH_ENABLED, kind: "switch", label: "Reach", help: REACH_HELP },
      { key: REACH_SCHEDULE, kind: "schedule", label: "Read reach", choices: REACH_SCHEDULES },
      { key: REACH_WINDOW_DAYS, kind: "number", label: "Reposts from the last", unit: "days" },
    ],
  },
  {
    title: "Check before Coins",
    fields: [
      { key: COIN_VERIFICATION_ENABLED, kind: "switch", label: "Check posts on LinkedIn before Coins", help: VERIFICATION_HELP },
      {
        key: COIN_VERIFY_MAX_AGE,
        kind: "number",
        label: "A post converts if LinkedIn showed it within",
        help: "When the check is on. Older than this, it waits for the next check or a PO.",
        unit: "hours",
      },
      { key: COIN_VERIFY_BUDGET, kind: "number", label: "LinkedIn calls a day for the check", unit: "calls" },
    ],
  },
];

/** A field's starting value from the saved setting. */
function extraText(value: unknown): ExtraText {
  return typeof value === "boolean" ? value : value === null || value === undefined ? "" : String(value);
}

/** What a field would save, or null while it is invalid. */
function extraValue(field: ExtraField, text: ExtraText): number | boolean | string | null {
  if (field.kind === "switch") return text === true;
  const t = String(text);
  if (field.kind === "number") return parseWholeNumber(t, SETTING_RANGES[field.key]);
  if (field.kind === "text") return t.trim().length <= field.maxLength ? t.trim() : null;
  return t;
}

/** Whether a field differs from what the form opened with. */
function extraEdited(field: ExtraField, text: ExtraText, start: ExtraText | undefined): boolean {
  if (field.kind === "switch" || field.kind === "schedule") return text !== start;
  return String(text).trim() !== String(start ?? "").trim();
}

/** The message under an invalid field. */
function extraError(field: ExtraField): string {
  if (field.kind === "number") {
    const { min, max } = SETTING_RANGES[field.key];
    return `Use a whole number from ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}.`;
  }
  return field.kind === "text" ? `Use at most ${field.maxLength} characters.` : "";
}

/** One field of the shared list, as a row. */
function ExtraRow({
  field,
  text,
  saved,
  onChange,
  disabled,
  first,
}: {
  field: ExtraField;
  text: ExtraText;
  saved: unknown;
  onChange: (v: ExtraText) => void;
  disabled: boolean;
  first: boolean;
}) {
  const invalid = extraValue(field, text) === null;
  // The message under an invalid field, tied to its input so a screen reader says why Save is off.
  const errorId = `setting-error-${field.key.replace(/[^a-z0-9]/gi, "-")}`;
  return (
    <>
      <Row first={first} label={field.label} help={field.help}>
        {field.kind === "switch" && (
          <>
            <Switch
              checked={text === true}
              onChange={(e) => onChange(e.target.checked)}
              disabled={disabled}
              slotProps={{ input: { role: "switch", "aria-label": field.label } }}
            />
            <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 28 }}>
              {text === true ? "On" : "Off"}
            </Typography>
          </>
        )}
        {field.kind === "number" && (
          <>
            <NumberBox
              label={field.label}
              value={String(text)}
              onChange={onChange}
              error={invalid}
              disabled={disabled}
              min={SETTING_RANGES[field.key].min}
              max={SETTING_RANGES[field.key].max}
              errorId={errorId}
            />
            <Typography variant="body2">{field.unit}</Typography>
          </>
        )}
        {field.kind === "schedule" && (
          <TextField
            select
            size="small"
            value={String(text)}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            sx={{ minWidth: 240 }}
            slotProps={{ select: { native: true }, htmlInput: { "aria-label": field.label } }}
          >
            {scheduleChoices(field.choices, typeof saved === "string" ? saved : null).map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </TextField>
        )}
        {field.kind === "text" && (
          <TextField
            size="small"
            value={String(text)}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            error={invalid}
            sx={{ width: 240 }}
            slotProps={{ htmlInput: { "aria-label": field.label, ...(invalid ? { "aria-describedby": errorId } : {}) } }}
          />
        )}
      </Row>
      {invalid && (
        <Typography id={errorId} variant="caption" color="error" sx={{ display: "block", mb: 1 }}>
          {extraError(field)}
        </Typography>
      )}
    </>
  );
}

/** The help under Posts a day. */
export const POSTS_PER_DAY_HELP = "LinkedIn allows 500 for the app; keep a margin.";

/** The help under the rows that 0 turns off. */
export const ZERO_IS_OFF = "0 turns it off.";

/** The toast after Save changes. */
export const SAVED_MESSAGE = "Changes saved. They apply from the next run.";

/** After a save of point values only: they count for activity from now on, with no run to wait for. */
export const POINT_VALUES_SAVED_MESSAGE = "Point values saved. They apply to new activity.";

/** After a save of both: each part's own timing. */
export const MIXED_SAVED_MESSAGE =
  "Changes saved. The Coins and own-post settings apply from the next run; point values apply to new activity.";

/** Under the wallet switch while its state can't be read yet. */
export const WALLETS_UNKNOWN_HELP = "Checking whether Coins go to wallets…";


/** Before the error when a save stopped after some of the changes were stored. */
export const PARTLY_SAVED_MESSAGE = "Some changes were saved; the ones still shown as changed weren't.";

const SCHEDULES = Object.keys(SCHEDULE_LABELS) as CoinSchedule[];

/** The monthly rule's target (`coin.month_threshold_points`). */
export const MONTH_TARGET_LABEL = "Monthly target";
export const MONTH_TARGET_HELP =
  "Points a person must earn in a month for that month's points to become Coins. Below it, that month's points don't become Coins.";
/** The day a month converts (`coin.conversion_day`). */
export const CONVERSION_DAY_LABEL = "Convert on day";
export const CONVERSION_DAY_HELP =
  "The day of the next month (1 to 28) when a month's points become Coins. Nothing carries over to the next month.";

/**
 * The point values, in the order the Amplify settings draws them (two columns). The own-post "featured" extra
 * (`OWN_POST_AMPLIFIED`) is not offered: nothing awards it since own posts stopped being reviewed.
 */
const VALUE_FIELDS = [
  { key: "REPOST", label: "Repost" },
  { key: "REPOST_COMMENTARY", label: "Repost with your own thoughts" },
  { key: "REACTION", label: "Reaction on LinkedIn" },
  { key: "COMMENT", label: "Comment on LinkedIn" },
  { key: "OWN_POST", label: "Own post" },
  { key: "CHALLENGE_WINNER", label: "Challenge winner" },
] as const;
type ValueKey = (typeof VALUE_FIELDS)[number]["key"];
type ValueTexts = Record<ValueKey, string>;

/**
 * The saved values as the fields show them.
 */
function savedValueTexts(values: PointValues): ValueTexts {
  const text = (n: number | undefined) => (n === undefined ? "" : String(n));
  return {
    REPOST: text(values.REPOST),
    REPOST_COMMENTARY: text(values.REPOST_COMMENTARY),
    REACTION: text(values.REACTION),
    COMMENT: text(values.COMMENT),
    OWN_POST: text(values.OWN_POST),
    CHALLENGE_WINNER: text(values.CHALLENGE_WINNER),
  };
}

/** The value in force for each action, from GET /po/point-rules. */
function rulesInForce(rules: readonly PointRule[]): PointValues {
  const values: PointValues = {};
  for (const r of rules) if (r.inForce) values[r.action] = r.points;
  return values;
}

/** One new point value to save. */
export interface RuleChange {
  action: PointAction;
  points: number;
}

/**
 * The point values to save, or null while any field is invalid. A blank field is no change when there is no value
 * yet, and invalid when there is one.
 */
export function pointValueChanges(
  saved: PointValues,
  texts: ValueTexts,
  start: ValueTexts = savedValueTexts(saved),
): RuleChange[] | null {
  const parsed: Partial<Record<ValueKey, number>> = {};
  const savedTexts = savedValueTexts(saved);
  // Only fields edited since the form opened are saved, so a value someone else changed meanwhile isn't put back.
  const edited = (key: ValueKey) => texts[key].trim() !== start[key].trim();
  for (const { key } of VALUE_FIELDS) {
    const t = texts[key].trim();
    if (t === "") {
      if (savedTexts[key] !== "") return null;
      continue;
    }
    const n = parseRulePoints(t);
    if (n === null) return null;
    parsed[key] = n;
  }
  const changes: RuleChange[] = [];
  for (const action of ["REPOST", "REPOST_COMMENTARY", "REACTION", "COMMENT", "OWN_POST", "CHALLENGE_WINNER"] as const) {
    const n = parsed[action];
    if (n !== undefined && edited(action) && n !== saved[action]) changes.push({ action, points: n });
  }
  return changes;
}

/** A section of the Amplify settings: a bordered card with a title (h3, under Settings' "Amplify settings"). */
function Card({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Box component="section" aria-label={title} sx={{ border: "1px solid", borderColor: "divider", borderRadius: AMPLIFY_RADIUS, p: 2.5, mb: 2.5 }}>
      <Typography component="h3" sx={{ fontWeight: 700, fontSize: 19, display: "flex", alignItems: "center", gap: 1.25, mb: 1.5 }}>
        {icon}
        {title}
      </Typography>
      {children}
    </Box>
  );
}

/** One setting: its name and help on the left, the control on the right. */
function Row({ label, help, children, first }: { label: string; help?: ReactNode; children: ReactNode; first?: boolean }) {
  return (
    <>
      {!first && <Divider />}
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap", py: 1.75 }}>
        <Box sx={{ minWidth: 0, flex: "1 1 260px" }}>
          <Typography sx={{ fontWeight: 700, fontSize: 15 }}>{label}</Typography>
          {help && (
            <Typography variant="body2" color="text.secondary">
              {help}
            </Typography>
          )}
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>{children}</Box>
      </Box>
    </>
  );
}

/** A right-aligned number box. */
function NumberBox({
  label,
  value,
  onChange,
  error,
  disabled,
  max,
  min = 0,
  step = 1,
  width = 120,
  errorId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error: boolean;
  disabled: boolean;
  max: number;
  min?: number;
  step?: number;
  width?: number;
  /** The id of the message that explains `error`, tied to the box while it shows. */
  errorId?: string;
}) {
  return (
    <TextField
      type="number"
      size="small"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      error={error}
      sx={{ width, "& input": { textAlign: "right" } }}
      slotProps={{
        htmlInput: { min, max, step, "aria-label": label, ...(error && errorId ? { "aria-describedby": errorId } : {}) },
      }}
    />
  );
}

/**
 * the Amplify settings' settings: Coins (with the per-run Coins limits, admins only), Point values and the own-post daily
 * limit, and for admins the LinkedIn page connection (its own Connect and Disconnect) and the Amplify posting switch
 * (`sharing.enabled`), with one Discard and one Save changes for the settings. Coins and the own-post limit show to
 * `CAN_POINT_RULES` or `CAN_ADMIN`, through `/admin/settings` for an admin and `/po/settings` otherwise (the PO team
 * sees the wallet switch but only admins change it). Point
 * values are edited by `CAN_POINT_RULES` (POST /po/point-rules); an admin without it sees them read-only.
 */
export default function AdminSettingsForm() {
  const admin = useAmplifyGrant("CAN_ADMIN");
  const po = useAmplifyGrant("CAN_POINT_RULES");
  const scope: SettingsScope = admin.hasAccess ? "admin" : "po";
  const settings = useAmplifySettings(scope, admin.hasAccess || po.hasAccess);
  const coinsService = useCoinsServiceStatus(admin.hasAccess);
  const rules = usePointRules(po.hasAccess);
  const values = usePointValues();
  const walletsOn = useMyPoints("ALL").data?.coins.walletsEnabled ?? null;
  const [resets, setResets] = useState(0);
  // While a save runs, and after one that stopped partway, the form keeps its key so the refetches don't start it
  // again: what was saved drops out of the changes and what wasn't stays as typed.
  const [heldKey, setHeldKey] = useState<string | null>(null);

  if (!admin.hasAccess && !po.hasAccess) return null;
  if (settings.isPending) return <Skeleton variant="rounded" height={320} />;
  // A failed refetch keeps the cached settings: the form stays, so what's typed isn't lost.
  if (settings.isError && !settings.data) {
    return (
      <ErrorNotice error={settings.error} onRetry={() => void settings.refetch()} retrying={settings.isFetching}>
        Couldn&apos;t load the settings.
      </ErrorNotice>
    );
  }
  const pointSource = po.hasAccess ? rules : values;
  if (pointSource.isPending) return <Skeleton variant="rounded" height={320} />;
  // Without point values the Coins and own-post settings still work; the Point values card offers a retry.
  const valuesUnavailable = pointSource.isError && !pointSource.data;
  const saved = po.hasAccess ? rulesInForce((rules.data ?? []) as PointRule[]) : ((values.data ?? {}) as PointValues);
  const liveKey = `${settingsFormKey(settings.data)}#${JSON.stringify(saved)}#${resets}`;
  return (
    <AdminForm
      key={heldKey ?? liveKey}
      settings={settings.data}
      scope={scope}
      savedValues={saved}
      canEditValues={po.hasAccess && !valuesUnavailable}
      valuesNotice={
        valuesUnavailable ? (
          <ErrorNotice error={pointSource.error} onRetry={() => void pointSource.refetch()} retrying={pointSource.isFetching}>
            Couldn&apos;t load the point values.
          </ErrorNotice>
        ) : null
      }
      walletsOn={walletsOn}
      onSaveStart={() => setHeldKey((k) => k ?? liveKey)}
      onSaveEnd={(keep) => {
        if (!keep) setHeldKey(null);
      }}
      onDiscard={() => {
        setHeldKey(null);
        setResets((n) => n + 1);
      }}
      coinsNotConnected={admin.hasAccess && coinsService.data?.connected === false}
    />
  );
}

/** The form, started from the saved settings and values; a new version of either starts it again. */
function AdminForm({
  settings,
  scope,
  savedValues,
  canEditValues,
  valuesNotice,
  walletsOn,
  onSaveStart,
  onSaveEnd,
  coinsNotConnected,
  onDiscard,
}: {
  settings: AmplifySetting[];
  scope: SettingsScope;
  savedValues: PointValues;
  canEditValues: boolean;
  /** Shown in place of the point values when they couldn't be loaded. */
  valuesNotice: ReactNode;
  /** Whether Coins go to wallets, from GET /me/points: the PO scope's settings don't include the switch. */
  walletsOn: boolean | null;
  onSaveStart: () => void;
  /** `keep` is true when a point value failed to save: the form keeps what's typed. */
  onSaveEnd: (keep: boolean) => void;
  /** An admin's view while the WSO2 Coins service isn't set up. */
  coinsNotConnected: boolean;
  onDiscard: () => void;
}) {
  const saveSettings = useSaveSettings();
  const setRule = useSetPointRule();
  const { showError, showSuccess } = useNotifications();
  const [busy, setBusy] = useState(false);

  const savedPoints = numberSetting(settings, COIN_BLOCK_POINTS);
  const savedCoins = coinSetting(settings, COIN_BLOCK_COINS);
  const savedSchedule = stringSetting(settings, COIN_SCHEDULE);
  const savedWallets = booleanSetting(settings, COIN_WALLETS_ENABLED);
  const savedLimit = numberSetting(settings, OWN_POST_DAILY_LIMIT);
  const savedTags = numberSetting(settings, MENTION_MAX_PER_POST);
  const savedPosting = scope === "admin" ? booleanSetting(settings, SHARING_ENABLED) : null;
  const savedPerPerson = scope === "admin" ? numberSetting(settings, COIN_MAX_PER_PERSON) : null;
  const savedPerRun = scope === "admin" ? numberSetting(settings, COIN_MAX_PER_RUN) : null;
  // The monthly rule (amplify-api V043, admins only): the month's target and the day it converts.
  const savedThreshold = scope === "admin" ? numberSetting(settings, COIN_MONTH_THRESHOLD) : null;
  const savedDay = scope === "admin" ? numberSetting(settings, COIN_CONVERSION_DAY) : null;
  const [thresholdText, setThresholdText] = useState(savedThreshold === null ? "" : String(savedThreshold));
  const [dayText, setDayText] = useState(savedDay === null ? "" : String(savedDay));
  const [pointsText, setPointsText] = useState(savedPoints === null ? "" : String(savedPoints));
  const [coinsText, setCoinsText] = useState(savedCoins === null ? "" : String(savedCoins));
  const [schedule, setSchedule] = useState<CoinSchedule>(isCoinSchedule(savedSchedule) ? savedSchedule : "MONTHLY");
  const [wallets, setWallets] = useState(savedWallets ?? false);
  const [limitText, setLimitText] = useState(savedLimit === null ? "" : String(savedLimit));
  const [tagsText, setTagsText] = useState(savedTags === null ? "" : String(savedTags));
  const [posting, setPosting] = useState(savedPosting ?? true);
  // Posting limits (admins only): posts a day and an hour, the gap between one person's posts, and the spread.
  const savedLimits = Object.fromEntries(
    POSTING_LIMITS.map((k) => [k, scope === "admin" ? numberSetting(settings, k) : null]),
  ) as Record<PostingLimit, number | null>;
  const [limitTexts, setLimitTexts] = useState<Record<PostingLimit, string>>(
    () =>
      Object.fromEntries(POSTING_LIMITS.map((k) => [k, savedLimits[k] === null ? "" : String(savedLimits[k])])) as Record<
        PostingLimit,
        string
      >,
  );
  const savedSpread = scope === "admin" ? numberSetting(settings, SPREAD_MINUTES) : null;
  const [spreadText, setSpreadText] = useState(spreadHoursText(savedSpread));
  // Deletion check (admins only): on or off, how often it runs, and its limits.
  const savedRecheck = scope === "admin" ? booleanSetting(settings, RECHECK_ENABLED) : null;
  const savedRecheckSchedule = scope === "admin" ? stringSetting(settings, RECHECK_SCHEDULE) : null;
  const savedEvery = everyMinutes(savedRecheckSchedule);
  const savedRecheckNumbers = Object.fromEntries(
    RECHECK_NUMBERS.map((k) => [k, scope === "admin" ? numberSetting(settings, k) : null]),
  ) as Record<(typeof RECHECK_NUMBERS)[number], number | null>;
  const [recheck, setRecheck] = useState(savedRecheck ?? true);
  const [everyText, setEveryText] = useState(savedEvery === null ? "" : String(savedEvery));
  const [recheckTexts, setRecheckTexts] = useState<Record<(typeof RECHECK_NUMBERS)[number], string>>(
    () =>
      Object.fromEntries(
        RECHECK_NUMBERS.map((k) => [k, savedRecheckNumbers[k] === null ? "" : String(savedRecheckNumbers[k])]),
      ) as Record<(typeof RECHECK_NUMBERS)[number], string>,
  );
  // The shared field list: the own-post rules (PO team and admins) and, for admins, the engagement sync, reach and
  // pre-coin check cards. A field shows only when the server lists its setting.
  const ownFields = OWN_POST_FIELDS.filter((f) => findSetting(settings, f.key) !== undefined);
  const syncCards =
    scope === "admin"
      ? SYNC_CARDS.map((c) => ({ ...c, fields: c.fields.filter((f) => findSetting(settings, f.key) !== undefined) })).filter(
          (c) => c.fields.length > 0,
        )
      : [];
  const extraFields = [...ownFields, ...syncCards.flatMap((c) => c.fields)];
  const [extraTexts, setExtraTexts] = useState<Record<string, ExtraText>>(() =>
    Object.fromEntries(extraFields.map((f) => [f.key, extraText(findSetting(settings, f.key)?.value)])),
  );
  const [perPersonText, setPerPersonText] = useState(savedPerPerson === null ? "" : String(savedPerPerson));
  const [perRunText, setPerRunText] = useState(savedPerRun === null ? "" : String(savedPerRun));
  const [valueTexts, setValueTexts] = useState<ValueTexts>(() => savedValueTexts(savedValues));
  // What the fields held when the form opened: only fields edited since then are saved or count as a draft.
  const [start] = useState(() => ({
    pointsText,
    coinsText,
    schedule,
    wallets,
    limitText,
    tagsText,
    posting,
    limitTexts,
    spreadText,
    perPersonText,
    perRunText,
    thresholdText,
    dayText,
    valueTexts,
    recheck,
    everyText,
    recheckTexts,
    extraTexts,
  }));

  const coinsAvailable = savedPoints !== null && savedCoins !== null;
  // An older Backend still lists how often points convert; the monthly rule lists the target and the day instead.
  const scheduleListed = isCoinSchedule(savedSchedule);
  const blockPoints = parseWholeNumber(pointsText, SETTING_RANGES[COIN_BLOCK_POINTS]);
  const blockCoins = parseCoinAmount(coinsText, SETTING_RANGES[COIN_BLOCK_COINS]);
  // At most 1 Coin per point (amplify-api checks the pair too).
  const rateTooHigh = blockPoints !== null && blockCoins !== null && blockCoins > blockPoints;
  const rateOk = blockPoints !== null && blockCoins !== null && !rateTooHigh;
  // A stored rate outside today's ranges only blocks saving once the rate (or its schedule) is edited, so it can't
  // lock the posting limits, rules and switches on the same form.
  const rateTouched =
    pointsText.trim() !== start.pointsText.trim() || coinsText.trim() !== start.coinsText.trim() || schedule !== start.schedule;
  const rateValid = !coinsAvailable || rateOk || !rateTouched;
  const limitRange = SETTING_RANGES[OWN_POST_DAILY_LIMIT];
  const limit = savedLimit === null ? null : parseWholeNumber(limitText, limitRange);
  const limitValid = savedLimit === null || limit !== null;
  const tagsRange = SETTING_RANGES[MENTION_MAX_PER_POST];
  const tags = savedTags === null ? null : parseWholeNumber(tagsText, tagsRange);
  const tagsValid = savedTags === null || tags !== null;
  const tagsEdited = tagsText.trim() !== start.tagsText.trim();
  const canSwitch = scope === "admin" && savedWallets !== null;
  const walletsShown: boolean | null = canSwitch ? wallets : (savedWallets ?? walletsOn);
  const rateEdited = rateTouched;
  const limitEdited = limitText.trim() !== start.limitText.trim();
  const walletsEdited = wallets !== start.wallets;
  const postingEdited = posting !== start.posting;
  const limitsEdited = POSTING_LIMITS.some((k) => limitTexts[k].trim() !== start.limitTexts[k].trim());
  const spreadEdited = spreadText.trim() !== start.spreadText.trim();
  const parsedLimits = Object.fromEntries(
    POSTING_LIMITS.map((k) => [k, savedLimits[k] === null ? null : parseWholeNumber(limitTexts[k], SETTING_RANGES[k])]),
  ) as Record<PostingLimit, number | null>;
  const limitsValid = POSTING_LIMITS.every((k) => savedLimits[k] === null || parsedLimits[k] !== null);
  // A spread saved in minutes that aren't whole hours stays as it is until the field is changed.
  const spreadUnchanged = spreadText === spreadHoursText(savedSpread);
  const spreadHours = spreadUnchanged ? null : parseWholeNumber(spreadText, SETTING_RANGES[SPREAD_MINUTES]);
  const spreadValid = savedSpread === null || spreadUnchanged || spreadHours !== null;
  const postingCard = savedPosting !== null || savedSpread !== null || POSTING_LIMITS.some((k) => savedLimits[k] !== null);

  const perPerson = savedPerPerson === null ? null : parseWholeNumber(perPersonText, SETTING_RANGES[COIN_MAX_PER_PERSON]);
  const perRun = savedPerRun === null ? null : parseWholeNumber(perRunText, SETTING_RANGES[COIN_MAX_PER_RUN]);
  const capsValid = (savedPerPerson === null || perPerson !== null) && (savedPerRun === null || perRun !== null);
  const perPersonEdited = perPersonText.trim() !== start.perPersonText.trim();
  const perRunEdited = perRunText.trim() !== start.perRunText.trim();
  const threshold = savedThreshold === null ? null : parseWholeNumber(thresholdText, SETTING_RANGES[COIN_MONTH_THRESHOLD]);
  const day = savedDay === null ? null : parseWholeNumber(dayText, SETTING_RANGES[COIN_CONVERSION_DAY]);
  const thresholdEdited = thresholdText.trim() !== start.thresholdText.trim();
  const dayEdited = dayText.trim() !== start.dayText.trim();
  // Only an edited value blocks Save, like the caps.
  const monthlyValid = (threshold !== null || !thresholdEdited) && (day !== null || !dayEdited);

  const recheckEdited = recheck !== start.recheck;
  const everyEdited = everyText.trim() !== start.everyText.trim();
  const every = savedEvery === null ? null : parseWholeNumber(everyText, SETTING_RANGES[RECHECK_EVERY_MINUTES]);
  const parsedRecheck = Object.fromEntries(
    RECHECK_NUMBERS.map((k) => [k, savedRecheckNumbers[k] === null ? null : parseWholeNumber(recheckTexts[k], SETTING_RANGES[k])]),
  ) as Record<(typeof RECHECK_NUMBERS)[number], number | null>;
  const recheckNumbersEdited = RECHECK_NUMBERS.some((k) => recheckTexts[k].trim() !== start.recheckTexts[k].trim());
  const recheckValid =
    (savedEvery === null || every !== null) && RECHECK_NUMBERS.every((k) => savedRecheckNumbers[k] === null || parsedRecheck[k] !== null);
  const recheckCard =
    savedRecheck !== null || savedRecheckSchedule !== null || RECHECK_NUMBERS.some((k) => savedRecheckNumbers[k] !== null);

  const extraParsed = extraFields.map((f) => ({ field: f, value: extraValue(f, extraTexts[f.key] ?? "") }));
  // Only edited fields block Save: a stored value outside today's range stays until someone changes it.
  const extraValid = extraParsed.every(
    ({ field, value }) => value !== null || !extraEdited(field, extraTexts[field.key] ?? "", start.extraTexts[field.key]),
  );
  const extraFieldsEdited = extraFields.some((f) => extraEdited(f, extraTexts[f.key] ?? "", start.extraTexts[f.key]));

  const settingsChanges =
    rateValid && limitValid && tagsValid && limitsValid && spreadValid && capsValid && monthlyValid && recheckValid &&
    extraValid
      ? settingChanges(settings, {
          // Only what was edited is sent, so a value someone else changed since isn't put back with its new version.
          ...(coinsAvailable && rateEdited && blockPoints !== null && blockCoins !== null
            ? {
                [COIN_BLOCK_POINTS]: blockPoints,
                [COIN_BLOCK_COINS]: blockCoins,
                ...(scheduleListed ? { [COIN_SCHEDULE]: schedule } : {}),
              }
            : {}),
          ...(threshold !== null && thresholdEdited ? { [COIN_MONTH_THRESHOLD]: threshold } : {}),
          ...(day !== null && dayEdited ? { [COIN_CONVERSION_DAY]: day } : {}),
          ...(canSwitch && walletsEdited ? { [COIN_WALLETS_ENABLED]: wallets } : {}),
          ...(perPerson !== null && perPersonEdited ? { [COIN_MAX_PER_PERSON]: perPerson } : {}),
          ...(perRun !== null && perRunEdited ? { [COIN_MAX_PER_RUN]: perRun } : {}),
          ...(limit !== null && limitEdited ? { [OWN_POST_DAILY_LIMIT]: limit } : {}),
          ...(tags !== null && tagsEdited ? { [MENTION_MAX_PER_POST]: tags } : {}),
          ...(savedPosting !== null && postingEdited ? { [SHARING_ENABLED]: posting } : {}),
          ...Object.fromEntries(
            POSTING_LIMITS.flatMap((k) =>
              parsedLimits[k] === null || limitTexts[k].trim() === start.limitTexts[k].trim() ? [] : [[k, parsedLimits[k]]],
            ),
          ),
          ...(savedSpread !== null && spreadEdited && spreadHours !== null ? { [SPREAD_MINUTES]: spreadHours * 60 } : {}),
          ...(savedRecheck !== null && recheckEdited ? { [RECHECK_ENABLED]: recheck } : {}),
          ...(every !== null && everyEdited ? { [RECHECK_SCHEDULE]: everySchedule(every) } : {}),
          ...Object.fromEntries(
            RECHECK_NUMBERS.flatMap((k) =>
              parsedRecheck[k] === null || recheckTexts[k].trim() === start.recheckTexts[k].trim() ? [] : [[k, parsedRecheck[k]]],
            ),
          ),
          ...Object.fromEntries(
            extraParsed.flatMap(({ field, value }) =>
              value === null || !extraEdited(field, extraTexts[field.key] ?? "", start.extraTexts[field.key])
                ? []
                : [[field.key, value]],
            ),
          ),
        })
      : [];
  const ruleChanges = canEditValues ? pointValueChanges(savedValues, valueTexts, start.valueTexts) : [];
  const valid =
    rateValid && limitValid && tagsValid && limitsValid && spreadValid && capsValid && monthlyValid && recheckValid &&
    extraValid && ruleChanges !== null;
  const dirty = settingsChanges.length > 0 || (ruleChanges?.length ?? 0) > 0;
  // A draft can be invalid (nothing to save) and still be something to discard.
  const drafted =
    rateEdited ||
    limitEdited ||
    tagsEdited ||
    walletsEdited ||
    postingEdited ||
    limitsEdited ||
    spreadEdited ||
    perPersonEdited ||
    perRunEdited ||
    thresholdEdited ||
    dayEdited ||
    recheckEdited ||
    everyEdited ||
    recheckNumbersEdited ||
    extraFieldsEdited ||
    VALUE_FIELDS.some(({ key }) => valueTexts[key].trim() !== start.valueTexts[key].trim());
  const example =
    blockPoints !== null && blockCoins !== null && savedThreshold === null ? rateExample(blockPoints, blockCoins) : null;
  // The monthly rule's example: a month above the target converts in full, one below it converts nothing.
  const exampleTarget = threshold ?? savedThreshold;
  const monthlyExample =
    savedThreshold !== null && exampleTarget !== null && blockPoints !== null && blockCoins !== null
      ? {
          above: Math.ceil(exampleTarget * 1.5),
          aboveCoins: monthCoins(Math.ceil(exampleTarget * 1.5), blockPoints, blockCoins),
          below: Math.max(0, Math.floor(exampleTarget * 0.6)),
        }
      : null;

  const save = async () => {
    if (!valid || !dirty || busy) return;
    setBusy(true);
    onSaveStart();
    let savedSome = false;
    let failed = false;
    let ruleFailed = false;
    try {
      if (settingsChanges.length > 0) {
        try {
          await saveSettings.mutateAsync({ scope, changes: settingsChanges });
          savedSome = true;
        } catch (err) {
          failed = true;
          showError(describeAmplifyError(err, { VERSION_CONFLICT: SETTINGS_CONFLICT_MESSAGE }));
          return;
        }
      }
      for (const change of ruleChanges ?? []) {
        try {
          await setRule.mutateAsync(change);
          savedSome = true;
        } catch (err) {
          failed = true;
          ruleFailed = true;
          const why = describeAmplifyError(err);
          showError(savedSome ? `${PARTLY_SAVED_MESSAGE} ${why}` : why);
          return;
        }
      }
      const rulesSaved = (ruleChanges?.length ?? 0) > 0;
      showSuccess(
        settingsChanges.length === 0 ? POINT_VALUES_SAVED_MESSAGE : rulesSaved ? MIXED_SAVED_MESSAGE : SAVED_MESSAGE,
      );
    } finally {
      setBusy(false);
      // A settings refusal (a 409) starts again from the refreshed values; a point value refusal keeps the draft.
      onSaveEnd(failed && ruleFailed);
    }
  };

  const setValue = (key: ValueKey, v: string) => setValueTexts((t) => ({ ...t, [key]: v }));

  return (
    <Box>
      <Card title="Coins" icon={<CoinMark size={22} />}>
        {coinsAvailable ? (
          <>
            <Row
              first
              label="Conversion rate"
              help={
                savedThreshold !== null
                  ? "What points are worth in Coins. Coins can have 2 decimal places, e.g. 1 point = 0.01 Coins."
                  : "Points turn into Coins in whole blocks; the rest carries over. Coins can have 2 decimal places, e.g. 1 point = 0.01 Coins."
              }
            >
              <NumberBox
                label="Points"
                value={pointsText}
                onChange={setPointsText}
                error={blockPoints === null}
                disabled={busy}
                min={1}
                max={SETTING_RANGES[COIN_BLOCK_POINTS].max}
              />
              <Typography variant="body2">points =</Typography>
              <NumberBox
                label="Coins"
                value={coinsText}
                onChange={setCoinsText}
                error={blockCoins === null || rateTooHigh}
                disabled={busy}
                min={SETTING_RANGES[COIN_BLOCK_COINS].min}
                step={0.01}
                max={SETTING_RANGES[COIN_BLOCK_COINS].max}
              />
              <Typography variant="body2">Coins</Typography>
            </Row>
            {!rateOk && (
              <Typography variant="caption" color="error" sx={{ display: "block", mb: 1 }}>
                {rateTooHigh
                  ? "At most 1 Coin per point."
                  : "Points: a whole number from 1 to 10,000. Coins: 0.01 to 1,000, with at most 2 decimal places."}
              </Typography>
            )}
            {scheduleListed && (
              <Row label="Convert automatically" help="No approval step: points convert on this schedule.">
                <TextField
                  select
                  size="small"
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value as CoinSchedule)}
                  disabled={busy}
                  sx={{ minWidth: 240 }}
                  slotProps={{ select: { native: true }, htmlInput: { "aria-label": "Convert automatically" } }}
                >
                  {SCHEDULES.map((s) => (
                    <option key={s} value={s}>
                      {SCHEDULE_LABELS[s]}
                    </option>
                  ))}
                </TextField>
              </Row>
            )}
          </>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
            The Coins settings aren&apos;t available yet.
          </Typography>
        )}
        <Divider />
        <Box sx={{ py: 1.75 }}>
          <Typography sx={{ fontWeight: 700, fontSize: 15 }}>Send Coins to wallets</Typography>
          <Typography variant="body2" color="text.secondary">
            {walletsShown === null ? WALLETS_UNKNOWN_HELP : walletsShown ? WALLETS_ON_HELP : WALLETS_HELP}
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 1 }}>
            <Switch
              checked={walletsShown === true}
              onChange={(e) => setWallets(e.target.checked)}
              disabled={!canSwitch || busy}
              slotProps={{ input: { role: "switch", "aria-label": "Send Coins to wallets" } }}
            />
            <Typography
              variant="body2"
              sx={{
                fontWeight: 700,
                color: walletsShown === null ? "text.secondary" : walletsShown && !coinsNotConnected ? "success.main" : "warning.dark",
              }}
            >
              {walletsStatusText(walletsShown, coinsNotConnected)}
              {!canSwitch && ` · ${MANAGED_BY_ADMINS}`}
            </Typography>
          </Box>
        </Box>
        {savedPerPerson !== null && (
          <Row label={PER_PERSON_CAP_LABEL} help={CAPS_HELP}>
            <NumberBox
              label={PER_PERSON_CAP_LABEL}
              value={perPersonText}
              onChange={setPerPersonText}
              error={perPerson === null}
              disabled={busy}
              min={SETTING_RANGES[COIN_MAX_PER_PERSON].min}
              max={SETTING_RANGES[COIN_MAX_PER_PERSON].max}
            />
          </Row>
        )}
        {savedPerRun !== null && (
          <Row label={PER_RUN_CAP_LABEL}>
            <NumberBox
              label={PER_RUN_CAP_LABEL}
              value={perRunText}
              onChange={setPerRunText}
              error={perRun === null}
              disabled={busy}
              min={SETTING_RANGES[COIN_MAX_PER_RUN].min}
              max={SETTING_RANGES[COIN_MAX_PER_RUN].max}
            />
          </Row>
        )}
        {!capsValid && (
          <Typography variant="caption" color="error" sx={{ display: "block", mb: 1 }}>
            Use a whole number of at least 1.
          </Typography>
        )}
        {savedThreshold !== null && (
          <Row label={MONTH_TARGET_LABEL} help={MONTH_TARGET_HELP}>
            <NumberBox
              label={MONTH_TARGET_LABEL}
              value={thresholdText}
              onChange={setThresholdText}
              error={threshold === null}
              disabled={busy}
              min={SETTING_RANGES[COIN_MONTH_THRESHOLD].min}
              max={SETTING_RANGES[COIN_MONTH_THRESHOLD].max}
            />
            <Typography variant="body2">points in a month</Typography>
          </Row>
        )}
        {savedDay !== null && (
          <Row label={CONVERSION_DAY_LABEL} help={CONVERSION_DAY_HELP}>
            <NumberBox
              label={CONVERSION_DAY_LABEL}
              value={dayText}
              onChange={setDayText}
              error={day === null}
              disabled={busy}
              min={SETTING_RANGES[COIN_CONVERSION_DAY].min}
              max={SETTING_RANGES[COIN_CONVERSION_DAY].max}
            />
            <Typography variant="body2">
              {day !== null ? `the ${ordinal(day)} of the next month` : "of the next month (1 to 28)"}
            </Typography>
          </Row>
        )}
        {!monthlyValid && (
          <Typography variant="caption" color="error" sx={{ display: "block", mb: 1 }}>
            Target: a whole number from 1 to 100,000. Day: 1 to 28.
          </Typography>
        )}
        {monthlyExample && (
          <Box
            role="status"
            sx={{ border: "1px solid", borderColor: "warning.light", bgcolor: "action.hover", borderRadius: AMPLIFY_RADIUS, px: 2, py: 1.5, mt: 0.5 }}
          >
            <Typography variant="body2">
              <strong>Example:</strong> {num(monthlyExample.above)} points in a month →{" "}
              <strong>{coinNum(monthlyExample.aboveCoins)} Coins</strong>; {num(monthlyExample.below)} points → no Coins.
              Nothing carries over to the next month.
            </Typography>
          </Box>
        )}
        {example && (
          <Box
            role="status"
            sx={{ border: "1px solid", borderColor: "warning.light", bgcolor: "action.hover", borderRadius: AMPLIFY_RADIUS, px: 2, py: 1.5, mt: 0.5 }}
          >
            <Typography variant="body2">
              <strong>Example at this rate:</strong> {num(example.points)} points → <strong>{coinNum(example.coins)} Coins</strong>
              {example.carried > 0 ? `, ${num(example.carried)} points carry over to the next run.` : "."}
            </Typography>
          </Box>
        )}
      </Card>

      <Card title="Point values">
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" }, columnGap: 5 }}>
          {valuesNotice}
          {!valuesNotice &&
            VALUE_FIELDS.filter(({ key }) => key !== "CHALLENGE_WINNER" || savedValues.CHALLENGE_WINNER !== undefined).map(({ key: k, label }) => {
            const t = valueTexts[k];
            const bad = t.trim() !== "" && parseRulePoints(t) === null;
            return (
              <Box
                key={k}
                sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, py: 1.5, borderTop: "1px solid", borderColor: "divider" }}
              >
                <Typography sx={{ fontWeight: 600, fontSize: 15 }}>{label}</Typography>
                <NumberBox
                  label={label}
                  value={t}
                  onChange={(v) => setValue(k, v)}
                  error={bad || (t.trim() === "" && savedValueTexts(savedValues)[k] !== "")}
                  disabled={busy || !canEditValues}
                  max={MAX_RULE_POINTS}
                />
              </Box>
            );
          })}
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          {NEW_ACTIVITY_ONLY_NOTE}
        </Typography>
      </Card>

      {(savedLimit !== null || ownFields.length > 0) && (
        <Card title="Own posts">
          {savedLimit !== null && (
            <>
              <Row first label="Own posts one person can submit a day" help="0 means no limit.">
                <NumberBox
                  label="Own posts one person can submit a day"
                  value={limitText}
                  onChange={setLimitText}
                  error={limit === null}
                  disabled={busy}
                  min={limitRange.min}
                  max={limitRange.max}
                />
              </Row>
              {limit === null && (
                <Typography variant="caption" color="error">
                  Use a whole number from {limitRange.min} to {limitRange.max}.
                </Typography>
              )}
            </>
          )}
          {ownFields.map((f, i) => (
            <ExtraRow
              key={f.key}
              field={f}
              text={extraTexts[f.key] ?? ""}
              saved={findSetting(settings, f.key)?.value}
              onChange={(v) => setExtraTexts((t) => ({ ...t, [f.key]: v }))}
              disabled={busy}
              first={savedLimit === null && i === 0}
            />
          ))}
        </Card>
      )}

      {savedTags !== null && (
        <Card title="Tagging">
          <Row
            first
            label="Most people one post can tag"
            help="Colleagues or the company page, in a post or a repost's thoughts. LinkedIn shows posts that tag many people to fewer people."
          >
            <NumberBox
              label="Most people one post can tag"
              value={tagsText}
              onChange={setTagsText}
              error={tags === null}
              disabled={busy}
              min={tagsRange.min}
              max={tagsRange.max}
            />
          </Row>
          {tags === null && (
            <Typography variant="caption" color="error">
              Use a whole number from {tagsRange.min} to {tagsRange.max}.
            </Typography>
          )}
        </Card>
      )}

      {scope === "admin" && (
        <Card title="LinkedIn page connection" icon={<LinkedinIcon size={22} color="#0A66C2" />}>
          <LinkedInPageConnection />
        </Card>
      )}

      {syncCards.map((card) => (
        <Card key={card.title} title={card.title}>
          {card.fields.map((f, i) => (
            <ExtraRow
              key={f.key}
              field={f}
              text={extraTexts[f.key] ?? ""}
              saved={findSetting(settings, f.key)?.value}
              onChange={(v) => setExtraTexts((t) => ({ ...t, [f.key]: v }))}
              disabled={busy}
              first={i === 0}
            />
          ))}
        </Card>
      ))}

      {postingCard && (
        <Card title={'"Post it for me" posting'}>
          {savedPosting !== null && (
            <Row first label="Amplify posting" help={POSTING_HELP}>
              <Switch
                checked={posting}
                onChange={(e) => setPosting(e.target.checked)}
                disabled={busy}
                slotProps={{ input: { role: "switch", "aria-label": "Amplify posting" } }}
              />
              <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 28 }}>
                {posting ? "On" : "Off"}
              </Typography>
            </Row>
          )}
          {POSTING_LIMITS.map((k, i) => {
            if (savedLimits[k] === null) return null;
            const label =
              k === MAX_POSTS_PER_DAY
                ? "Posts a day, all employees"
                : k === MAX_POSTS_PER_HOUR
                  ? "Posts an hour, all employees"
                  : "Gap between one person's posts";
            return (
              <Row
                key={k}
                first={savedPosting === null && i === 0}
                label={label}
                help={k === MAX_POSTS_PER_DAY ? POSTS_PER_DAY_HELP : ZERO_IS_OFF}
              >
                <NumberBox
                  label={label}
                  value={limitTexts[k]}
                  onChange={(v) => setLimitTexts((t) => ({ ...t, [k]: v }))}
                  error={parsedLimits[k] === null}
                  disabled={busy}
                  min={SETTING_RANGES[k].min}
                  max={SETTING_RANGES[k].max}
                />
                {k === PUBLISH_GAP_MINUTES && <Typography variant="body2">min</Typography>}
              </Row>
            );
          })}
          {!limitsValid && (
            <Typography variant="caption" color="error" sx={{ display: "block", mb: 1 }}>
              Use whole numbers: up to 10,000 posts, and up to 1,440 minutes.
            </Typography>
          )}
          {savedSpread !== null && (
            <Row label="Spread each post's reposts over" help={ZERO_IS_OFF}>
              <NumberBox
                label="Spread each post's reposts over"
                value={spreadText}
                onChange={setSpreadText}
                error={!spreadValid}
                disabled={busy}
                min={SETTING_RANGES[SPREAD_MINUTES].min}
                max={SETTING_RANGES[SPREAD_MINUTES].max}
              />
              <Typography variant="body2">hours</Typography>
            </Row>
          )}
          {!spreadValid && (
            <Typography variant="caption" color="error">
              Use whole hours from 0 to 24.
            </Typography>
          )}
        </Card>
      )}

      {recheckCard && (
        <Card title="Deletion check">
          {savedRecheck !== null && (
            <Row first label="Deletion check" help={RECHECK_HELP}>
              <Switch
                checked={recheck}
                onChange={(e) => setRecheck(e.target.checked)}
                disabled={busy}
                slotProps={{ input: { role: "switch", "aria-label": "Deletion check" } }}
              />
              <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 28 }}>
                {recheck ? "On" : "Off"}
              </Typography>
            </Row>
          )}
          {savedRecheckSchedule !== null && (
            <Row first={savedRecheck === null} label="Check every" help={savedEvery === null ? "A custom schedule; change it in the database." : undefined}>
              {savedEvery === null ? (
                <Typography variant="body2">{savedRecheckSchedule}</Typography>
              ) : (
                <>
                  <NumberBox
                    label="Check every"
                    value={everyText}
                    onChange={setEveryText}
                    error={every === null}
                    disabled={busy}
                    min={SETTING_RANGES[RECHECK_EVERY_MINUTES].min}
                    max={SETTING_RANGES[RECHECK_EVERY_MINUTES].max}
                  />
                  <Typography variant="body2">min</Typography>
                </>
              )}
            </Row>
          )}
          {RECHECK_NUMBERS.map((k) => {
            if (savedRecheckNumbers[k] === null) return null;
            const { label, help, unit } = RECHECK_FIELDS[k];
            return (
              <Row key={k} label={label} help={help}>
                <NumberBox
                  label={label}
                  value={recheckTexts[k]}
                  onChange={(v) => setRecheckTexts((t) => ({ ...t, [k]: v }))}
                  error={parsedRecheck[k] === null}
                  disabled={busy}
                  min={SETTING_RANGES[k].min}
                  max={SETTING_RANGES[k].max}
                />
                <Typography variant="body2">{unit}</Typography>
              </Row>
            );
          })}
          {!recheckValid && (
            <Typography variant="caption" color="error">
              Use whole numbers: every 1 to 1,440 minutes, a post at most every 1 to 10,080 minutes, 1 to 90 days, 1 to
              1,000 posts and 0 to 100,000 calls.
            </Typography>
          )}
        </Card>
      )}

      <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1.5, flexWrap: "wrap" }}>
        <Button variant="outlined" onClick={onDiscard} disabled={!(dirty || drafted) || busy}>
          Discard
        </Button>
        <Button variant="contained" onClick={() => void save()} disabled={!dirty || !valid || busy}>
          {busy ? "Saving…" : "Save changes"}
        </Button>
      </Box>
    </Box>
  );
}
