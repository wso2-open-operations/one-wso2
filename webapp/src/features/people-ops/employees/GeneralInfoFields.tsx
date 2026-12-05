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

// General information as inputs, in the People App's groups — so an admin
// goes straight to the part they came to change instead of scanning twenty
// fields. Every rule lives in generalInfo.ts; this only lays them out.

import { useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  MenuItem,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import type { OrgOption } from "@features/my/api/orgTypes";
import { formatProfileDate } from "@features/my/api/derive";
import ResignationFields from "./ResignationFields";
import FieldGroup from "./FieldGroup";
import PriorEmploymentDetails from "./PriorEmploymentDetails";
import { priorEmploymentName } from "./priorEmployment";
import {
  EMPLOYEE_STATUSES,
  INTERNSHIP_MONTHS,
  NONE,
  addMonths,
  employmentKind,
  fillProbation,
  hasProbationByType,
  setBusinessUnit,
  setCareerFunction,
  setCompany,
  setEmploymentType,
  setStatus,
  setSubTeam,
  setTeam,
  type GeneralDraft,
  type GeneralProblems,
} from "./generalInfo";
import type { GeneralEditorData } from "./useGeneralEditorData";

// What can't be left empty — marked, as onboarding's personal details are.
const REQUIRED = new Set<keyof GeneralDraft>([
  "employmentTypeId",
  "startDate",
  "companyId",
  "houseId",
  "businessUnitId",
  "teamId",
  "careerFunctionId",
  "designationId",
]);

// Without a max, Chrome's date box takes a six-digit year when typed.
const LATEST_DATE = "9999-12-31";

export interface ProbationState {
  /** For a type without one by type: whether a probation end date was added. */
  added: boolean;
  internshipMonths: number;
}

export default function GeneralInfoFields({
  employeeId,
  before,
  draft,
  onChange,
  probation,
  onProbationChange,
  onEmailSettled,
  errors,
  data,
  becomingLeaver,
  disabled,
  onboarding,
}: {
  employeeId: string;
  before: GeneralDraft;
  draft: GeneralDraft;
  onChange: (next: GeneralDraft) => void;
  probation: ProbationState;
  onProbationChange: (next: ProbationState) => void;
  /** The work email once it's been left — when the relocation lookup runs. */
  onEmailSettled: (email: string) => void;
  errors: GeneralProblems;
  data: GeneralEditorData;
  becomingLeaver: boolean;
  disabled: boolean;
  /**
   * A joiner rather than a record: no status, house or leadership attributes
   * (the backend sets or leaves them), an optional work email, the EPF
   * checked as it's left, and a fixed-term contract's Employee ID typed in.
   */
  onboarding?: {
    employeeId: string;
    onEmployeeIdChange: (value: string) => void;
    employeeIdError?: string;
    onEpfSettled: (epf: string) => void;
  };
}) {
  const { options } = data;
  const kind = employmentKind(
    data.nameOfEmploymentType(draft.employmentTypeId),
  );
  const probationApplies = hasProbationByType(kind) || probation.added;
  const set = (patch: Partial<GeneralDraft>) =>
    onChange({ ...draft, ...patch });
  // A change to what the probation end date is worked out from fills it in
  // when it's empty; one already there is left alone.
  const withProbation = (next: GeneralDraft, applies = probationApplies) =>
    applies ? fillProbation(next, data.probationMonthsAt(next.companyId, next.workLocation)) : next;
  // An internship's agreement end date follows its start date and length,
  // once a length is chosen — the People App recomputed it on either change,
  // so picking Internship before the start date no longer leaves it empty.
  const withInternshipEnd = (
    next: GeneralDraft,
    months = probation.internshipMonths,
  ) =>
    kind.isInternship && months > 0
      ? { ...next, agreementEndDate: addMonths(next.startDate, months) ?? "" }
      : next;

  const linked = data.priorEmployments.find(
    (r) => r.id === draft.continuousServiceRecord,
  );
  // The one the checkbox would link: the one linked, else the one picked, else the latest.
  const [picked, setPicked] = useState<number | null>(null);
  const offered =
    linked ??
    data.priorEmployments.find((r) => r.id === picked) ??
    data.priorEmployments[0];
  // The lead isn't also their own additional lead.
  const additionalLeadOptions = options.leads.filter(
    (email) => email.toLowerCase() !== draft.managerEmail.trim().toLowerCase(),
  );

  const text = (
    key: "epf" | "secondaryJobTitle" | "jobRole" | "externalDesignation",
    label: string,
  ) => (
    <TextField
      size="small"
      fullWidth
      label={label}
      value={draft[key]}
      onChange={(e) => set({ [key]: e.target.value })}
      error={Boolean(errors[key])}
      helperText={errors[key]}
      disabled={disabled}
    />
  );

  // A saved date an employment-type change kept although the new type doesn't
  // use it by type — said, so it's not mistaken for one that belongs.
  const keptHint = (key: "probationEndDate" | "agreementEndDate") =>
    !onboarding &&
    draft.employmentTypeId !== before.employmentTypeId &&
    draft[key] &&
    draft[key] === before[key]
      ? "Kept from the earlier contract"
      : undefined;

  const date = (
    key: "startDate" | "probationEndDate" | "agreementEndDate",
    label: string,
    onPick: (value: string) => void = (value) => set({ [key]: value }),
    hint?: string,
  ) => (
    <TextField
      type="date"
      size="small"
      fullWidth
      required={REQUIRED.has(key)}
      label={label}
      value={draft[key]}
      onChange={(e) => onPick(e.target.value)}
      error={Boolean(errors[key])}
      helperText={errors[key] ?? hint}
      disabled={disabled}
      slotProps={{
        inputLabel: { shrink: true },
        htmlInput: { max: LATEST_DATE },
      }}
    />
  );

  const select = (
    key: keyof GeneralDraft,
    label: string,
    list: OrgOption[],
    value: number,
    onPick: (id: number) => void,
    opts: { parentMissing?: boolean; none?: boolean } = {},
  ) => (
    <TextField
      select
      size="small"
      fullWidth
      required={REQUIRED.has(key) && !(key === "houseId" && onboarding)}
      label={label}
      value={value > 0 ? value : ""}
      onChange={(e) =>
        onPick(e.target.value === "" ? 0 : Number(e.target.value))
      }
      error={Boolean(errors[key])}
      helperText={errors[key]}
      disabled={disabled || opts.parentMissing}
      // Where None is a choice, it says None rather than looking unfilled.
      slotProps={
        opts.none
          ? { select: { displayEmpty: true }, inputLabel: { shrink: true } }
          : undefined
      }
    >
      {opts.none && (
        <MenuItem value="">
          <em>None</em>
        </MenuItem>
      )}
      {list.map((o) => (
        <MenuItem key={o.id} value={o.id}>
          {o.label}
        </MenuItem>
      ))}
      {list.length === 0 && (
        // Otherwise an empty list looks like one that hasn't loaded.
        <MenuItem disabled value="-">
          {data.isLoading
            ? `Loading ${label.toLowerCase()}…`
            : `No ${label.toLowerCase()} found`}
        </MenuItem>
      )}
    </TextField>
  );

  return (
    <Box>
      <FieldGroup title="Employment">
        <TextField
          size="small"
          fullWidth
          // A joiner's account may not exist yet.
          required={!onboarding}
          label="Work email"
          value={draft.workEmail}
          onChange={(e) => set({ workEmail: e.target.value })}
          // Stored lower-case, so one address is never kept in two casings;
          // the earlier employments under it are looked up once it's left.
          onBlur={(e) => {
            const email = e.target.value.trim().toLowerCase();
            if (email !== draft.workEmail) set({ workEmail: email });
            onEmailSettled(email);
          }}
          error={Boolean(errors.workEmail)}
          helperText={
            errors.workEmail ??
            (onboarding
              ? "Leave empty if the account isn't created yet"
              : undefined)
          }
          disabled={disabled}
        />
        {onboarding ? (
          <TextField
            size="small"
            fullWidth
            label="EPF"
            value={draft.epf}
            onChange={(e) => set({ epf: e.target.value })}
            // Checked as it's left, as the People App does — trimmed, which it didn't.
            onBlur={(e) => onboarding.onEpfSettled(e.target.value.trim())}
            error={Boolean(errors.epf)}
            helperText={errors.epf}
            disabled={disabled}
          />
        ) : (
          text("epf", "EPF")
        )}
        {select(
          "employmentTypeId",
          "Employment type",
          options.employmentTypes,
          draft.employmentTypeId,
          (id) => {
            // A saved record keeps its dates; a joiner's drop what the type
            // doesn't use.
            const { draft: next, internshipMonths } = setEmploymentType(
              draft,
              id,
              data.nameOfEmploymentType,
              onboarding ? {} : { saved: before },
            );
            const nextKind = employmentKind(data.nameOfEmploymentType(id));
            // A kept probation end date stays in sight, under "Probation".
            const keepsAdded =
              (probation.added || !onboarding) &&
              Boolean(next.probationEndDate);
            onProbationChange({ added: keepsAdded, internshipMonths });
            onChange(
              withProbation(next, hasProbationByType(nextKind) || keepsAdded),
            );
          },
        )}
        {date("startDate", "Start date", (value) =>
          onChange(
            withInternshipEnd(withProbation({ ...draft, startDate: value })),
          ),
        )}
        {/* A fixed-term contract's ID is assigned by hand; shown, not edited. */}
        {kind.isFixedTerm && onboarding && (
          <TextField
            size="small"
            fullWidth
            required
            label="Employee ID"
            value={onboarding.employeeId}
            onChange={(e) => onboarding.onEmployeeIdChange(e.target.value)}
            error={Boolean(onboarding.employeeIdError)}
            helperText={
              onboarding.employeeIdError ??
              "A fixed-term contract's ID is assigned by hand"
            }
            disabled={disabled}
          />
        )}
        {kind.isFixedTerm && !onboarding && (
          <TextField
            size="small"
            fullWidth
            label="Employee ID"
            value={employeeId}
            slotProps={{ htmlInput: { readOnly: true } }}
          />
        )}
        {hasProbationByType(kind) &&
          (onboarding &&
          draft.workLocation &&
          data.probationMonths == null &&
          !draft.probationEndDate ? (
            <TextField
              size="small"
              fullWidth
              label="Probation end date"
              value="N/A — No probation for this location"
              disabled
              slotProps={{ inputLabel: { shrink: true } }}
            />
          ) : (
            date("probationEndDate", "Probation end date")
          ))}
        {kind.isInternship && (
          <TextField
            select
            size="small"
            fullWidth
            label="Internship duration"
            value={probation.internshipMonths || ""}
            onChange={(e) => {
              const months = Number(e.target.value);
              onProbationChange({ ...probation, internshipMonths: months });
              onChange(withInternshipEnd(draft, months));
            }}
            helperText={
              probation.internshipMonths
                ? "Agreement end date is calculated from the start date"
                : undefined
            }
            disabled={disabled}
          >
            {INTERNSHIP_MONTHS.map((m) => (
              <MenuItem key={m} value={m}>
                {`${m} months`}
              </MenuItem>
            ))}
          </TextField>
        )}
        {/* An internship with a length chosen: worked out from the start
            date, so shown rather than typed — as the People App has it. */}
        {kind.hasAgreementEndDate &&
          (kind.isInternship && probation.internshipMonths > 0 ? (
            <TextField
              size="small"
              fullWidth
              label="Agreement end date"
              value={
                draft.agreementEndDate
                  ? formatProfileDate(draft.agreementEndDate)
                  : ""
              }
              error={Boolean(errors.agreementEndDate)}
              helperText={
                errors.agreementEndDate ??
                (draft.startDate
                  ? `Start date + ${probation.internshipMonths} months`
                  : "Pick a start date to work it out")
              }
              slotProps={{
                htmlInput: { readOnly: true },
                inputLabel: { shrink: true },
              }}
            />
          ) : (
            date("agreementEndDate", "Agreement end date")
          ))}
        {/* Kept on the record although this type doesn't use one: shown, not
            edited. It's cleared, if wanted, in the confirmation — as a kept
            probation end date is. */}
        {!kind.hasAgreementEndDate && !onboarding && draft.agreementEndDate && (
          <TextField
            size="small"
            fullWidth
            label="Agreement end date"
            value={formatProfileDate(draft.agreementEndDate)}
            helperText="Kept from the earlier contract — this employment type doesn't use one. You can clear it when you save."
            slotProps={{ htmlInput: { readOnly: true }, inputLabel: { shrink: true } }}
          />
        )}
        {/* Other types carry a probation end date only once one is added. */}
        {!hasProbationByType(kind) && draft.employmentTypeId > 0 && (
          <>
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={probation.added}
                  disabled={disabled}
                  onChange={(e) => {
                    const added = e.target.checked;
                    onProbationChange({ ...probation, added });
                    onChange(
                      added
                        ? withProbation(draft, true)
                        : { ...draft, probationEndDate: "" },
                    );
                  }}
                />
              }
              label={<Typography sx={{ fontSize: 13.5 }}>Probation</Typography>}
            />
            {probation.added &&
              date(
                "probationEndDate",
                "Probation end date",
                undefined,
                keptHint("probationEndDate"),
              )}
          </>
        )}
        {/* An earlier employment under this address that has ended or is ending
            can carry its continuous service over — a relocation. */}
        {offered && data.priorEmployments.length > 1 && (
          // More than one earlier employment: which one this continues.
          <TextField
            select
            size="small"
            fullWidth
            label="Employee ID (previous)"
            value={offered.id}
            onChange={(e) => {
              const id = Number(e.target.value);
              setPicked(id);
              if (linked) set({ continuousServiceRecord: id });
            }}
            disabled={disabled}
          >
            {data.priorEmployments.map((r) => (
              <MenuItem key={r.id} value={r.id}>
                {[r.employeeId, priorEmploymentName(r), `started ${formatProfileDate(r.startDate)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </MenuItem>
            ))}
          </TextField>
        )}
        {offered && (
          // The details button sits outside the label: a click inside a
          // label would tick the box as well.
          <Box sx={{ gridColumn: "1 / -1", display: "flex", alignItems: "center" }}>
            <FormControlLabel
              sx={{ mr: 0.5 }}
              control={
                <Checkbox
                  size="small"
                  checked={Boolean(linked)}
                  disabled={disabled}
                  onChange={(e) =>
                    set({
                      continuousServiceRecord: e.target.checked
                        ? offered.id
                        : null,
                    })
                  }
                />
              }
              label={
                <Typography sx={{ fontSize: 13.5 }}>
                  Relocation — carry continuous service from{" "}
                  <Box component="span" sx={{ fontWeight: 600 }}>
                    {offered.employeeId}
                  </Box>
                  {offered.startDate
                    ? ` (started ${formatProfileDate(offered.startDate)})`
                    : ""}
                </Typography>
              }
            />
            <PriorEmploymentDetails record={offered} />
          </Box>
        )}
        {/* The lookup answered for this work email and found nothing to
            carry over — said, so it doesn't read as not having looked.
            Nothing is said before a whole address has been looked up. */}
        {!offered && data.priorEmploymentsSettled && (
          <Typography sx={{ gridColumn: "1 / -1", fontSize: 13, color: "text.secondary" }}>
            No earlier employment to carry service over from.
          </Typography>
        )}
        {/* A failed lookup isn't "none": Relocation and the notices about
            who held the address can't be offered until it answers. */}
        {!offered && data.priorEmploymentsFailed && (
          <Alert
            severity="warning"
            sx={{ gridColumn: "1 / -1", py: 0, fontSize: 13 }}
            action={
              <Button
                size="small"
                color="inherit"
                onClick={data.retryPriorEmployments}
                disabled={data.priorEmploymentsChecking}
              >
                Try again
              </Button>
            }
          >
            Couldn&apos;t check for an earlier employment under this work email.
          </Alert>
        )}
      </FieldGroup>

      <FieldGroup title="Location">
        {select(
          "companyId",
          "Company",
          options.companies,
          draft.companyId,
          (id) => onChange(setCompany(draft, id)),
        )}
        {select(
          "officeId",
          "Office",
          options.offices,
          draft.officeId,
          (id) => set({ officeId: id > 0 ? id : NONE }),
          { parentMissing: !(draft.companyId > 0), none: true },
        )}
        <Autocomplete
          options={options.workLocations}
          value={draft.workLocation || null}
          onChange={(_, value) =>
            onChange(withProbation({ ...draft, workLocation: value ?? "" }))
          }
          disabled={disabled || !(draft.companyId > 0)}
          size="small"
          renderInput={(params) => (
            <TextField
              {...params}
              required
              label="Work location"
              error={Boolean(errors.workLocation)}
              helperText={errors.workLocation}
            />
          )}
        />
        {/* A joiner's house is the backend's to assign. */}
        {!onboarding &&
          select("houseId", "House", options.houses, draft.houseId, (id) =>
            set({ houseId: id }),
          )}
      </FieldGroup>

      <FieldGroup title="Organisation">
        {select(
          "businessUnitId",
          "Product group",
          options.businessUnits,
          draft.businessUnitId,
          (id) => onChange(setBusinessUnit(draft, id)),
        )}
        {select(
          "teamId",
          "Team",
          options.teams,
          draft.teamId,
          (id) => onChange(setTeam(draft, id)),
          {
            parentMissing: !(draft.businessUnitId > 0),
          },
        )}
        {select(
          "subTeamId",
          "Sub team",
          options.subTeams,
          draft.subTeamId,
          (id) => onChange(setSubTeam(draft, id)),
          {
            parentMissing: !(draft.teamId > 0),
            // A sub team, once set, can't be removed — the backend has no way to.
            none: before.subTeamId === 0,
          },
        )}
        {select(
          "unitId",
          "Unit",
          options.units,
          draft.unitId,
          (id) => set({ unitId: id > 0 ? id : NONE }),
          {
            parentMissing: !(draft.subTeamId > 0),
            none: true,
          },
        )}
        {!onboarding && (
          <Box sx={{ gridColumn: { md: "span 2" } }}>
            <Autocomplete
              multiple
              options={options.leadershipGroups}
              getOptionLabel={(o) => o.label}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              value={options.leadershipGroups.filter((g) =>
                draft.leadershipGroupIds.includes(g.id),
              )}
              onChange={(_, chosen) =>
                set({ leadershipGroupIds: chosen.map((g) => g.id) })
              }
              disabled={disabled}
              size="small"
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Leadership attributes"
                  error={Boolean(errors.leadershipGroupIds)}
                  helperText={errors.leadershipGroupIds}
                />
              )}
            />
          </Box>
        )}
      </FieldGroup>

      <FieldGroup title="Role">
        {select(
          "careerFunctionId",
          "Career function",
          options.careerFunctions,
          draft.careerFunctionId,
          (id) => onChange(setCareerFunction(draft, id)),
        )}
        {select(
          "designationId",
          "Designation",
          options.designations,
          draft.designationId,
          (id) => set({ designationId: id }),
          {
            parentMissing: !(draft.careerFunctionId > 0),
          },
        )}
        {text("secondaryJobTitle", "Secondary job title")}
        {text("jobRole", "Job role")}
        {text("externalDesignation", "External designation")}
      </FieldGroup>

      <FieldGroup title="Reporting">
        <Autocomplete
          options={options.leads}
          value={draft.managerEmail || null}
          onChange={(_, value) => set({ managerEmail: value ?? "" })}
          disabled={disabled}
          size="small"
          renderInput={(params) => (
            <TextField
              {...params}
              required
              label="Lead"
              error={Boolean(errors.managerEmail)}
              helperText={errors.managerEmail}
            />
          )}
        />
        <Box sx={{ gridColumn: { md: "span 2" } }}>
          <Autocomplete
            multiple
            options={additionalLeadOptions}
            value={draft.additionalManagerEmails}
            onChange={(_, value) => set({ additionalManagerEmails: value })}
            disabled={disabled}
            size="small"
            renderInput={(params) => (
              <TextField
                {...params}
                label="Additional leads"
                error={Boolean(errors.additionalManagerEmails)}
                helperText={errors.additionalManagerEmails}
              />
            )}
          />
        </Box>
      </FieldGroup>

      {!onboarding && (
        <FieldGroup title="Employment status">
          <TextField
            select
            size="small"
            fullWidth
            label="Employee status"
            value={draft.employeeStatus}
            onChange={(e) => onChange(setStatus(draft, e.target.value))}
            disabled={disabled}
          >
            {EMPLOYEE_STATUSES.map((s) => (
              <MenuItem key={s} value={s}>
                {s}
              </MenuItem>
            ))}
          </TextField>
          {/* Becoming a leaver says when and why, in the same save. */}
          {becomingLeaver && (
            <Box sx={{ gridColumn: "1 / -1" }}>
              <ResignationFields
                layout="row"
                draft={{
                  finalDayInOffice: draft.finalDayInOffice,
                  finalDayOfEmployment: draft.finalDayOfEmployment,
                  reason: draft.resignationReason,
                }}
                onChange={(patch) =>
                  set({
                    ...(patch.finalDayInOffice !== undefined && {
                      finalDayInOffice: patch.finalDayInOffice,
                    }),
                    ...(patch.finalDayOfEmployment !== undefined && {
                      finalDayOfEmployment: patch.finalDayOfEmployment,
                    }),
                    ...(patch.reason !== undefined && {
                      resignationReason: patch.reason,
                    }),
                  })
                }
                errors={{
                  finalDayInOffice: errors.finalDayInOffice,
                  finalDayOfEmployment: errors.finalDayOfEmployment,
                  reason: errors.resignationReason,
                }}
                disabled={disabled}
              />
            </Box>
          )}
        </FieldGroup>
      )}
    </Box>
  );
}
