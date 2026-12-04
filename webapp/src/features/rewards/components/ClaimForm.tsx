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

import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type JSX, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Link as RouterLink, useNavigate } from "react-router";
import { Alert, Box, Button, MenuItem, TextField, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useSubmitClaim } from "../api/useClaimMutations";
import { useEvidenceUpload } from "../api/useEvidenceUpload";
import { useLimits } from "../api/useLimits";
import { useWallets } from "../api/useWallets";
import type { RewardsCatalog, RewardsEmployee, RewardsMe, RewardsWallet } from "../api/rewardsTypes";
import { rewardsPaths } from "../rewardsPaths";
import { claimableCategories } from "../util/catalogView";
import { browserToday, dateBounds, formatDate, yearOf } from "../util/civilDate";
import {
  initialClaimValues,
  MAX_NOTE,
  toRequest,
  validateClaim,
  type ClaimFormContext,
  type ClaimFormErrors,
  type ClaimFormValues,
} from "../util/claimForm";
import { sendFailureOf, type SendFailure } from "../util/claimSend";
import { sentState } from "../util/claimView";
import { messageFor, messageForCode } from "../util/rewardsError";
import ClaimFormLoading from "./ClaimFormLoading";
import ClaimSection from "./ClaimSection";
import EarnPanel from "./EarnPanel";
import EventNameField from "./EventNameField";
import EvidenceField from "./EvidenceField";
import FieldHelp from "./FieldHelp";
import LinkedClaimMessage from "./LinkedClaimMessage";
import LinksField from "./LinksField";
import NoWalletNotice from "./NoWalletNotice";
import OrganizerPicker from "./OrganizerPicker";
import WalletSelect from "./WalletSelect";

/** A field the form can put a message under. `evidence` is the files, which are not a form value. */
type ErrorField = keyof ClaimFormErrors;

/** The fields in the order the page shows them, which is the order focus goes to the first broken one. */
const FOCUS_ORDER: readonly ErrorField[] = [
  "eventName",
  "organizerEmail",
  "dateCompleted",
  "evidence",
  "links",
  "note",
  "walletAddress",
];

/** What a field's wrapper holds that can take focus: not the hidden file input, nor MUI's mirrors of a field. */
const FOCUSABLE = [
  'input:not([type="hidden"]):not([hidden]):not([aria-hidden="true"]):not([disabled])',
  'textarea:not([aria-hidden="true"]):not([disabled])',
  '[role="combobox"]',
  "button:not([disabled])",
].join(", ");

/** The message the backend (not the form) put under a field, kept until that field changes or the next send. */
interface ServerError {
  readonly field: ErrorField;
  readonly message: ReactNode;
}

/**
 * Every broken rule the form can see: those of {@link validateClaim}, and a wallet that has gone from the caller's
 * list (the backend refused it and the list was asked for again), which is not one to send though the form still
 * holds its address.
 */
function claimErrors(
  values: ClaimFormValues,
  context: ClaimFormContext,
  wallets: readonly RewardsWallet[] | undefined,
): ClaimFormErrors {
  const errors = validateClaim(values, context);
  const gone = wallets && !wallets.some((w) => w.walletAddress === values.walletAddress);
  if (!errors.walletAddress && gone) errors.walletAddress = messageForCode("wallet_not_owned");
  return errors;
}

interface ClaimFormProps {
  readonly me: RewardsMe;
  readonly catalog: RewardsCatalog;
  /** The `?activity=` of the address when the form opened. */
  readonly prefill: string | null;
}

/**
 * The form, which exists only once the catalog and the caller are known, so what it starts on is decided once, from
 * the whole catalog. The wallet states live here too, so what was typed survives the no-wallet card coming and going.
 */
export default function ClaimForm({ me, catalog, prefill }: ClaimFormProps): JSX.Element {
  const navigate = useNavigate();
  const [initial] = useState(() => initialClaimValues(catalog, prefill));
  const { control, setValue, formState } = useForm<ClaimFormValues>({ defaultValues: initial });
  const values = useWatch({ control }) as ClaimFormValues;
  const touched = formState.touchedFields;
  const [organizer, setOrganizer] = useState<RewardsEmployee | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<ServerError | null>(null);
  const [notice, setNotice] = useState<SendFailure | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const waitingId = useId();
  // A field the backend's answer asks focus for. It waits for the render that follows the answer, because until
  // then the evidence field is still locked for the send and cannot take focus.
  const focusNext = useRef<ErrorField | null>(null);

  // The id of the claim being sent, made once on mount. A retry of the same claim sends it again; it is replaced
  // after a 2xx, and before a send whose body is not the one last tried (see `send`).
  const [firstRequestId] = useState(() => crypto.randomUUID());
  const requestId = useRef(firstRequestId);
  const lastAttempt = useRef<string | null>(null);

  const uploads = useEvidenceUpload();
  const wallets = useWallets();
  const sendClaim = useSubmitClaim();
  const sending = sendClaim.isPending;

  const categories = useMemo(() => claimableCategories(catalog), [catalog]);
  const category = categories.find((c) => c.id === values.categoryId);
  const subcategory = category?.subcategories.find((s) => s.id === values.subcategoryId);
  const activity = subcategory?.activities.find((a) => a.id === values.activityId);

  // The limit is the one of the year of the date, which until a date is picked is this year.
  const today = browserToday();
  const dateYear = yearOf(values.dateCompleted);
  const year = Number.isNaN(dateYear) ? yearOf(today) : dateYear;
  const limits = useLimits(year);
  const limit = activity ? limits.data?.find((l) => l.activityId === activity.id) : undefined;
  const limitUsed = limit !== undefined && limit.used >= limit.maxPerYear;
  const blocked = sending || uploads.pending > 0 || limitUsed;

  const { min, max } = dateBounds(catalog.launchDate, catalog.claimWindowDays, today);
  const clearServerError = (field: ErrorField) => setServerError((error) => (error?.field === field ? null : error));

  // What the backend said about the wallet or the files is about the list and the files it was sent with. When
  // either changes (Check again brings wallets back, a file is removed or added) the message no longer describes
  // the form, so it goes. State that follows a change is adjusted during the render, as React documents.
  const walletKey = (wallets.data ?? []).map((w) => w.walletAddress).join(",");
  const evidenceKey = uploads.items.map((item) => `${item.localId}:${item.status}`).join(",");
  const [seen, setSeen] = useState({ walletKey, evidenceKey });
  if (seen.walletKey !== walletKey || seen.evidenceKey !== evidenceKey) {
    setSeen({ walletKey, evidenceKey });
    if (seen.walletKey !== walletKey) clearServerError("walletAddress");
    if (seen.evidenceKey !== evidenceKey) clearServerError("evidence");
  }

  // Nothing is checked until an activity is picked: its rules are the ones that apply.
  const clientErrors = activity
    ? claimErrors(
        values,
        {
          activity,
          launch: catalog.launchDate,
          windowDays: catalog.claimWindowDays,
          today,
          uploads: { done: uploads.doneIds.length, pending: uploads.pending, failed: uploads.failed },
        },
        wallets.data,
      )
    : {};

  /** What to show under a field: the backend's message first, else a broken rule once the field has been left. */
  function errorFor(field: ErrorField): ReactNode {
    if (serverError?.field === field) return serverError.message;
    const left = field !== "evidence" && touched[field];
    // A date is a whole date or nothing, so one that is there and wrong is worth saying so at once.
    const typed = field === "dateCompleted" && values.dateCompleted !== "";
    return submitted || left || typed ? clientErrors[field] : undefined;
  }

  function focusField(field: ErrorField) {
    const host = formRef.current?.querySelector(`[data-field="${field}"]`);
    host?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
  }

  useEffect(() => {
    if (focusNext.current === null || sending) return;
    focusField(focusNext.current);
    focusNext.current = null;
  });

  function pick(categoryId: string, subcategoryId: string, activityId: string) {
    setValue("categoryId", categoryId);
    setValue("subcategoryId", subcategoryId);
    setValue("activityId", activityId);
    setServerError(null);
    // A notice was about the activity and the year it was sent for, such as a used limit.
    setNotice(null);
  }

  function pickCategory(id: string) {
    const next = categories.find((c) => c.id === id);
    const first = next?.subcategories[0];
    if (next && first) pick(next.id, first.id, first.activities[0].id);
  }

  function pickSubcategory(id: string) {
    const next = category?.subcategories.find((s) => s.id === id);
    if (category && next) pick(category.id, next.id, next.activities[0].id);
  }

  function pickOrganizer(person: RewardsEmployee | null) {
    setOrganizer(person);
    setValue("organizerEmail", person?.email ?? null);
    clearServerError("organizerEmail");
  }

  function onFailure(err: unknown) {
    const failure = sendFailureOf(err, {
      launchDate: formatDate(catalog.launchDate),
      windowDays: catalog.claimWindowDays,
    });
    if (failure.refetch === "wallets") void wallets.refetch();
    if (failure.refetch === "limits") void limits.refetch();
    if (failure.field) {
      // The earlier claim of a hackathon sent twice is named in the message, and linked.
      const message =
        failure.code === "event_already_claimed" ? <LinkedClaimMessage message={failure.message} /> : failure.message;
      setServerError({ field: failure.field, message });
      focusNext.current = failure.field;
    } else {
      setNotice(failure);
    }
  }

  function send() {
    if (!activity || blocked) return;
    setSubmitted(true);
    setServerError(null);
    setNotice(null);
    // Any broken rule stops the send, whether or not the page has a field to focus for it.
    if (Object.keys(clientErrors).length > 0) {
      const broken = FOCUS_ORDER.find((field) => clientErrors[field]);
      if (broken) focusField(broken);
      return;
    }
    const request = toRequest(values, uploads.doneIds, requestId.current, activity);
    // The same body as the last send is a retry of that claim, which may have arrived, so it keeps its id and the
    // backend answers it with the claim it made. Any other body is another claim and must not be taken for it.
    const attempt = JSON.stringify({ ...request, clientRequestId: undefined });
    if (lastAttempt.current !== null && lastAttempt.current !== attempt) requestId.current = crypto.randomUUID();
    lastAttempt.current = attempt;
    sendClaim.mutate(
      { ...request, clientRequestId: requestId.current },
      {
        onSuccess: (claim) => {
          requestId.current = crypto.randomUUID();
          lastAttempt.current = null;
          // The approver goes along in the router state, for the banner's "It is waiting for …".
          void navigate(rewardsPaths.claims({ sent: claim.claimNo }), { state: sentState(claim) });
        },
        onError: onFailure,
      },
    );
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    send();
  };

  if (!activity && categories.length === 0) {
    return (
      <Alert severity="info" role="status">
        There is nothing to claim yet.
      </Alert>
    );
  }
  if (wallets.data === undefined) {
    return wallets.isError ? (
      <ErrorNotice onRetry={() => void wallets.refetch()} retrying={wallets.isFetching}>
        Couldn&apos;t load your wallets. {messageFor(wallets.error)}
      </ErrorNotice>
    ) : (
      <ClaimFormLoading />
    );
  }
  if (wallets.data.length === 0) {
    return (
      <>
        {wallets.isError ? (
          <Alert severity="error" sx={{ mb: 2 }}>
            Couldn&apos;t check your wallets. {messageFor(wallets.error)}
          </Alert>
        ) : null}
        <NoWalletNotice onCheckAgain={() => void wallets.refetch()} checking={wallets.isFetching} />
      </>
    );
  }

  const automaticLeftOut = catalog.categories.some((c) =>
    c.subcategories.some((s) => s.activities.some((a) => a.automatic)),
  );
  const noteLength = Array.from(values.note).length;
  const noteError = errorFor("note");
  const dateError = errorFor("dateCompleted");
  const dateHelp =
    min === catalog.launchDate
      ? `On or after ${formatDate(min)}, when Rewards launched. Not in the future.`
      : `On or after ${formatDate(min)}: claims must be sent within ${catalog.claimWindowDays} days of the activity. ` +
        "Not in the future.";
  const shownNotice = notice && !(notice.code === "limit_reached" && limitUsed) ? notice : null;

  return (
    <Box
      component="form"
      ref={formRef}
      // The Rewards copy decides what is wrong, not the browser's own bubble over a `required` field.
      noValidate
      onSubmit={onSubmit}
      sx={{ display: "flex", flexDirection: "column", gap: 2 }}
    >
      <ClaimSection title="1. What did you do?">
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2 }}>
          <TextField
            select
            label="Category"
            value={category?.id ?? ""}
            onChange={(e) => pickCategory(e.target.value)}
            sx={{ flex: "1 1 180px", minWidth: 0 }}
          >
            {categories.map((c) => (
              <MenuItem key={c.id} value={c.id}>
                {c.name}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Sub-category"
            value={subcategory?.id ?? ""}
            onChange={(e) => pickSubcategory(e.target.value)}
            sx={{ flex: "1 1 180px", minWidth: 0 }}
          >
            {(category?.subcategories ?? []).map((s) => (
              <MenuItem key={s.id} value={s.id}>
                {s.name}
              </MenuItem>
            ))}
          </TextField>
        </Box>
        <TextField
          select
          label="Activity"
          fullWidth
          value={activity?.id ?? ""}
          onChange={(e) => category && subcategory && pick(category.id, subcategory.id, e.target.value)}
          helperText={automaticLeftOut ? "Tenure is added automatically, so it is not listed here." : undefined}
        >
          {(subcategory?.activities ?? []).map((a) => (
            <MenuItem key={a.id} value={a.id}>
              {a.name}
            </MenuItem>
          ))}
        </TextField>
        {activity ? (
          <EarnPanel activity={activity} me={me} limit={limit} year={year} organizerNamed={organizer !== null} />
        ) : null}
        {activity?.eventGroup ? (
          <Box data-field="eventName">
            <Controller
              name="eventName"
              control={control}
              render={({ field }) => (
                <EventNameField
                  value={field.value}
                  onChange={(name) => {
                    field.onChange(name);
                    clearServerError("eventName");
                  }}
                  onBlur={field.onBlur}
                  error={errorFor("eventName")}
                />
              )}
            />
          </Box>
        ) : null}
        {activity?.takesOrganizer ? (
          <Box data-field="organizerEmail">
            <OrganizerPicker value={organizer} onChange={pickOrganizer} error={errorFor("organizerEmail")} />
          </Box>
        ) : null}
      </ClaimSection>

      <ClaimSection title="2. When did you complete it?">
        <Box data-field="dateCompleted">
          <Controller
            name="dateCompleted"
            control={control}
            render={({ field }) => (
              <TextField
                type="date"
                label="Date completed"
                required
                value={field.value}
                onChange={(e) => {
                  field.onChange(e.target.value);
                  clearServerError("dateCompleted");
                  // The year of the date decides a limit and which hackathons were claimed before.
                  clearServerError("eventName");
                  setNotice(null);
                }}
                onBlur={field.onBlur}
                error={Boolean(dateError)}
                helperText={<FieldHelp help={dateHelp} error={dateError} />}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { min, max } }}
                sx={{ maxWidth: 280 }}
              />
            )}
          />
        </Box>
      </ClaimSection>

      <ClaimSection
        title="3. Evidence"
        hint="Add at least one file or link. A certificate, a photo, a letter, an event page."
      >
        <Box data-field="evidence">
          <EvidenceField uploads={uploads} error={errorFor("evidence")} disabled={sending} />
        </Box>
        <Box data-field="links">
          <Controller
            name="links"
            control={control}
            render={({ field }) => (
              <LinksField
                links={field.value}
                onChange={(links) => {
                  field.onChange(links);
                  clearServerError("links");
                }}
                error={errorFor("links")}
              />
            )}
          />
        </Box>
      </ClaimSection>

      <ClaimSection title="4. Note">
        <Box data-field="note" sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
          <Controller
            name="note"
            control={control}
            render={({ field }) => (
              <TextField
                label="What should the approver know?"
                required
                multiline
                minRows={4}
                fullWidth
                value={field.value}
                onChange={(e) => {
                  field.onChange(e.target.value);
                  clearServerError("note");
                }}
                onBlur={field.onBlur}
                error={Boolean(noteError)}
                helperText={noteError ? <FieldHelp error={noteError} /> : undefined}
              />
            )}
          />
          <Typography
            variant="caption"
            color={noteLength > MAX_NOTE ? "error" : "text.secondary"}
            sx={{ alignSelf: "flex-end" }}
          >
            {noteLength} / {MAX_NOTE}
          </Typography>
        </Box>
      </ClaimSection>

      <ClaimSection title="5. Where should the coins go?">
        <Box data-field="walletAddress">
          <Controller
            name="walletAddress"
            control={control}
            render={({ field }) => (
              <WalletSelect
                wallets={wallets.data ?? []}
                value={field.value}
                onChange={(address) => {
                  field.onChange(address);
                  clearServerError("walletAddress");
                }}
                onBlur={field.onBlur}
                error={errorFor("walletAddress")}
              />
            )}
          />
        </Box>
      </ClaimSection>

      {shownNotice ? (
        shownNotice.retryable ? (
          <ErrorNotice onRetry={send} retrying={sending}>
            {shownNotice.message}
          </ErrorNotice>
        ) : (
          <Alert severity="error">{shownNotice.message}</Alert>
        )
      ) : null}

      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5 }}>
        <Button
          type="submit"
          variant="contained"
          disabled={blocked}
          aria-describedby={waitingId}
        >
          {sending ? "Sending…" : "Submit claim"}
        </Button>
        <Button component={RouterLink} to={rewardsPaths.activities} variant="text">
          Cancel
        </Button>
        {/* Always on the page, its text empty when nothing is pending: a status inserted with its text is announced
            unreliably, one whose text changes is not. */}
        <Typography id={waitingId} variant="caption" color="text.secondary" role="status">
          {uploads.pending > 0 ? "Waiting for your files to finish uploading." : ""}
        </Typography>
      </Box>
    </Box>
  );
}
