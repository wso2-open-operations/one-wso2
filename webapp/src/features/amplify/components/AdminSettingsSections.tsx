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
import { SCHEDULE_LABELS, isCoinSchedule, rateExample } from "../util/coins";
import { num } from "../util/dashboardFormat";
import { MAX_RULE_POINTS, parseRulePoints } from "../util/points";
import {
  COIN_BLOCK_COINS,
  COIN_BLOCK_POINTS,
  COIN_MAX_PER_PERSON,
  COIN_MAX_PER_RUN,
  COIN_SCHEDULE,
  COIN_WALLETS_ENABLED,
  OWN_POST_DAILY_LIMIT,
  MAX_POSTS_PER_DAY,
  MAX_POSTS_PER_HOUR,
  PUBLISH_GAP_MINUTES,
  SETTING_RANGES,
  SHARING_ENABLED,
  SPREAD_MINUTES,
  booleanSetting,
  numberSetting,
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
export const WALLETS_ON_HELP = "On: verified points convert on the schedule and the Coins go to each person's WSO2 Coins wallet.";

/** Under the point values when approval plus the featured extra is over the most one rule can award. */
export const FEATURED_TOTAL_ERROR = `Own post approved plus the featured extra can't be more than ${MAX_RULE_POINTS.toLocaleString("en-US")}.`;
/** The two Coins limits admins set under Send Coins to wallets. */
export const PER_PERSON_CAP_LABEL = "Coins per run, one person";
export const PER_RUN_CAP_LABEL = "Coins per run, all employees";
/** The help under the per-person limit. */
export const CAPS_HELP = "Points a limit holds back carry over to the next run.";

/** Beside the wallet switch, for an admin, while the WSO2 Coins service isn't set up (`coins.connected` false). */
export const COINS_NOT_CONNECTED = "Coins service not connected";

/** Beside the wallet switch for the PO team, who see it but can't change it. */
export const MANAGED_BY_ADMINS = "Managed by admins";

/** The note under Point values. */
export const NEW_ACTIVITY_ONLY_NOTE = "New values apply to new activity; points already earned don't change.";

/** The help text under Amplify posting. */
export const POSTING_HELP = "Turn off to stop all posting at once. Repost on LinkedIn still works.";

/** The posting limits Amplify Admin edits as plain numbers, in the order design 07 draws them. */
const POSTING_LIMITS = [MAX_POSTS_PER_DAY, MAX_POSTS_PER_HOUR, PUBLISH_GAP_MINUTES] as const;
type PostingLimit = (typeof POSTING_LIMITS)[number];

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

/** On the featured field when there's no approval value to add it to. */
export const FEATURED_NEEDS_APPROVAL = "Set Own post approved first; the featured extra is added to it.";

/** Before the error when a save stopped after some of the changes were stored. */
export const PARTLY_SAVED_MESSAGE = "Some changes were saved; the ones still shown as changed weren't.";

const SCHEDULES = Object.keys(SCHEDULE_LABELS) as CoinSchedule[];

/** The six point values, in the order Amplify Admin draws them (two columns). */
const VALUE_FIELDS = [
  { key: "REPOST", label: "Repost" },
  { key: "REPOST_COMMENTARY", label: "Repost with your own thoughts" },
  { key: "REACTION", label: "Reaction on LinkedIn" },
  { key: "COMMENT", label: "Comment on LinkedIn" },
  { key: "OWN_POST", label: "Own post approved" },
  { key: "FEATURED_EXTRA", label: "Own post featured (extra)" },
  { key: "CHALLENGE_WINNER", label: "Challenge winner" },
] as const;
type ValueKey = (typeof VALUE_FIELDS)[number]["key"];
type ValueTexts = Record<ValueKey, string>;

/**
 * The saved values as the fields show them. The featured field is the extra a feature adds; amplify-api stores the
 * total (`OWN_POST_AMPLIFIED`), so it is shown as total less approval.
 */
function savedValueTexts(values: PointValues): ValueTexts {
  const text = (n: number | undefined) => (n === undefined ? "" : String(n));
  const extra =
    values.OWN_POST_AMPLIFIED !== undefined && values.OWN_POST !== undefined
      ? Math.max(0, values.OWN_POST_AMPLIFIED - values.OWN_POST)
      : undefined;
  return {
    REPOST: text(values.REPOST),
    REPOST_COMMENTARY: text(values.REPOST_COMMENTARY),
    REACTION: text(values.REACTION),
    COMMENT: text(values.COMMENT),
    OWN_POST: text(values.OWN_POST),
    FEATURED_EXTRA: text(extra),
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
 * yet, and invalid when there is one. Changing approval or the extra saves the featured total again.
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
  const featuredEdited = edited("OWN_POST") || edited("FEATURED_EXTRA");
  if (parsed.FEATURED_EXTRA !== undefined && parsed.OWN_POST === undefined && featuredEdited) return null;
  if (parsed.OWN_POST !== undefined && parsed.FEATURED_EXTRA !== undefined) {
    const total = parsed.OWN_POST + parsed.FEATURED_EXTRA;
    if (total > MAX_RULE_POINTS) return null;
    if (featuredEdited && total !== saved.OWN_POST_AMPLIFIED) {
      // Keep featured at or above approval after each save: a total that covers the old approval goes first.
      const change: RuleChange = { action: "OWN_POST_AMPLIFIED", points: total };
      if (total >= (saved.OWN_POST ?? 0)) changes.unshift(change);
      else changes.push(change);
    }
  }
  return changes;
}

/** True when approval plus the featured extra, both valid numbers, is over `MAX_RULE_POINTS`. */
function featuredTotalTooHigh(texts: ValueTexts): boolean {
  const own = parseRulePoints(texts.OWN_POST.trim());
  const extra = parseRulePoints(texts.FEATURED_EXTRA.trim());
  return own !== null && extra !== null && own + extra > MAX_RULE_POINTS;
}

/** A section of Amplify Admin: a bordered card with a title. */
function Card({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <Box component="section" aria-label={title} sx={{ border: "1px solid", borderColor: "divider", borderRadius: AMPLIFY_RADIUS, p: 2.5, mb: 2.5 }}>
      <Typography component="h2" sx={{ fontWeight: 700, fontSize: 19, display: "flex", alignItems: "center", gap: 1.25, mb: 1.5 }}>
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
  width = 120,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error: boolean;
  disabled: boolean;
  max: number;
  min?: number;
  width?: number;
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
      slotProps={{ htmlInput: { min, max, step: 1, "aria-label": label } }}
    />
  );
}

/**
 * Amplify Admin's settings: Coins (with the per-run Coins limits, admins only), Point values and the own-post daily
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
  const savedCoins = numberSetting(settings, COIN_BLOCK_COINS);
  const savedSchedule = stringSetting(settings, COIN_SCHEDULE);
  const savedWallets = booleanSetting(settings, COIN_WALLETS_ENABLED);
  const savedLimit = numberSetting(settings, OWN_POST_DAILY_LIMIT);
  const savedPosting = scope === "admin" ? booleanSetting(settings, SHARING_ENABLED) : null;
  const savedPerPerson = scope === "admin" ? numberSetting(settings, COIN_MAX_PER_PERSON) : null;
  const savedPerRun = scope === "admin" ? numberSetting(settings, COIN_MAX_PER_RUN) : null;
  const [pointsText, setPointsText] = useState(savedPoints === null ? "" : String(savedPoints));
  const [coinsText, setCoinsText] = useState(savedCoins === null ? "" : String(savedCoins));
  const [schedule, setSchedule] = useState<CoinSchedule>(isCoinSchedule(savedSchedule) ? savedSchedule : "MONTHLY");
  const [wallets, setWallets] = useState(savedWallets ?? false);
  const [limitText, setLimitText] = useState(savedLimit === null ? "" : String(savedLimit));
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
  const [perPersonText, setPerPersonText] = useState(savedPerPerson === null ? "" : String(savedPerPerson));
  const [perRunText, setPerRunText] = useState(savedPerRun === null ? "" : String(savedPerRun));
  const [valueTexts, setValueTexts] = useState<ValueTexts>(() => savedValueTexts(savedValues));
  // What the fields held when the form opened: only fields edited since then are saved or count as a draft.
  const [start] = useState(() => ({ pointsText, coinsText, schedule, wallets, limitText, posting, limitTexts, spreadText, perPersonText, perRunText, valueTexts }));

  const coinsAvailable = savedPoints !== null && savedCoins !== null && isCoinSchedule(savedSchedule);
  const blockPoints = parseWholeNumber(pointsText, SETTING_RANGES[COIN_BLOCK_POINTS]);
  const blockCoins = parseWholeNumber(coinsText, SETTING_RANGES[COIN_BLOCK_COINS]);
  const rateValid = !coinsAvailable || (blockPoints !== null && blockCoins !== null);
  const limitRange = SETTING_RANGES[OWN_POST_DAILY_LIMIT];
  const limit = savedLimit === null ? null : parseWholeNumber(limitText, limitRange);
  const limitValid = savedLimit === null || limit !== null;
  const canSwitch = scope === "admin" && savedWallets !== null;
  const walletsShown: boolean | null = canSwitch ? wallets : (savedWallets ?? walletsOn);
  const totalTooHigh = canEditValues && featuredTotalTooHigh(valueTexts);
  const featuredNeedsApproval =
    canEditValues && valueTexts.OWN_POST.trim() === "" && valueTexts.FEATURED_EXTRA.trim() !== start.valueTexts.FEATURED_EXTRA.trim();
  const rateEdited =
    pointsText.trim() !== start.pointsText.trim() || coinsText.trim() !== start.coinsText.trim() || schedule !== start.schedule;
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

  const settingsChanges =
    rateValid && limitValid && limitsValid && spreadValid && capsValid
      ? settingChanges(settings, {
          // Only what was edited is sent, so a value someone else changed since isn't put back with its new version.
          ...(coinsAvailable && rateEdited && blockPoints !== null && blockCoins !== null
            ? { [COIN_BLOCK_POINTS]: blockPoints, [COIN_BLOCK_COINS]: blockCoins, [COIN_SCHEDULE]: schedule }
            : {}),
          ...(canSwitch && walletsEdited ? { [COIN_WALLETS_ENABLED]: wallets } : {}),
          ...(perPerson !== null && perPersonEdited ? { [COIN_MAX_PER_PERSON]: perPerson } : {}),
          ...(perRun !== null && perRunEdited ? { [COIN_MAX_PER_RUN]: perRun } : {}),
          ...(limit !== null && limitEdited ? { [OWN_POST_DAILY_LIMIT]: limit } : {}),
          ...(savedPosting !== null && postingEdited ? { [SHARING_ENABLED]: posting } : {}),
          ...Object.fromEntries(
            POSTING_LIMITS.flatMap((k) =>
              parsedLimits[k] === null || limitTexts[k].trim() === start.limitTexts[k].trim() ? [] : [[k, parsedLimits[k]]],
            ),
          ),
          ...(savedSpread !== null && spreadEdited && spreadHours !== null ? { [SPREAD_MINUTES]: spreadHours * 60 } : {}),
        })
      : [];
  const ruleChanges = canEditValues ? pointValueChanges(savedValues, valueTexts, start.valueTexts) : [];
  const valid = rateValid && limitValid && limitsValid && spreadValid && capsValid && ruleChanges !== null;
  const dirty = settingsChanges.length > 0 || (ruleChanges?.length ?? 0) > 0;
  // A draft can be invalid (nothing to save) and still be something to discard.
  const drafted =
    rateEdited ||
    limitEdited ||
    walletsEdited ||
    postingEdited ||
    limitsEdited ||
    spreadEdited ||
    perPersonEdited ||
    perRunEdited ||
    VALUE_FIELDS.some(({ key }) => valueTexts[key].trim() !== start.valueTexts[key].trim());
  const example = blockPoints !== null && blockCoins !== null ? rateExample(blockPoints, blockCoins) : null;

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
            <Row first label="Conversion rate" help="Points turn into Coins in whole blocks; the rest carries over.">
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
                error={blockCoins === null}
                disabled={busy}
                min={1}
                max={SETTING_RANGES[COIN_BLOCK_COINS].max}
              />
              <Typography variant="body2">Coins</Typography>
            </Row>
            {!rateValid && (
              <Typography variant="caption" color="error" sx={{ display: "block", mb: 1 }}>
                Use whole numbers from 1 to 100,000.
              </Typography>
            )}
            <Row label="Convert automatically" help="No approval step: verified points convert on this schedule.">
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
            <Typography variant="body2" sx={{ fontWeight: 700, color: walletsShown === null ? "text.secondary" : walletsShown ? "success.main" : "warning.dark" }}>
              {walletsShown === null ? "Checking…" : walletsShown ? "On" : "Off"}
              {coinsNotConnected && ` · ${COINS_NOT_CONNECTED}`}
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
        {example && (
          <Box
            role="status"
            sx={{ border: "1px solid", borderColor: "warning.light", bgcolor: "action.hover", borderRadius: AMPLIFY_RADIUS, px: 2, py: 1.5, mt: 0.5 }}
          >
            <Typography variant="body2">
              <strong>Example at this rate:</strong> {num(example.points)} points → <strong>{num(example.coins)} Coins</strong>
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
                  error={bad || (t.trim() === "" && savedValueTexts(savedValues)[k] !== "") || (k === "FEATURED_EXTRA" && (totalTooHigh || featuredNeedsApproval))}
                  disabled={busy || !canEditValues}
                  max={MAX_RULE_POINTS}
                />
              </Box>
            );
          })}
        </Box>
        {featuredNeedsApproval && (
          <Typography variant="caption" color="error" sx={{ display: "block", mt: 1 }}>
            {FEATURED_NEEDS_APPROVAL}
          </Typography>
        )}
        {totalTooHigh && (
          <Typography variant="caption" color="error" sx={{ display: "block", mt: 1 }}>
            {FEATURED_TOTAL_ERROR}
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          {NEW_ACTIVITY_ONLY_NOTE}
        </Typography>
      </Card>

      {savedLimit !== null && (
        <Card title="Own posts">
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
        </Card>
      )}

      {scope === "admin" && (
        <Card title="LinkedIn page connection" icon={<LinkedinIcon size={22} color="#0A66C2" />}>
          <LinkedInPageConnection />
        </Card>
      )}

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
