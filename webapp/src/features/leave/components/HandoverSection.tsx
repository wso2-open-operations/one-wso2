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

import { useEffect, useMemo } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  IconButton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { PlusIcon, Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import { HttpError } from "@api/http";
import VirtualizedListbox from "@components/virtualized-listbox/VirtualizedListbox";
import { withLoadingAdornment } from "@components/picker-loading/pickerLoading";
import { EmployeeOption } from "./EmployeeOption";
import { employeeDisplayName } from "../util/employeeName";
import { useHandoverAvailability, useLeaveEmployees } from "../api/useLeaveData";
import {
  EMERGENCY_CONTACT_MAX,
  EMPTY_HANDOVER,
  HANDOVER_NOTE_MAX,
  MAX_HANDOVERS,
  chosenHandoverEmails,
  emergencyContactProblem,
  handoverProblem,
  joinNames,
  type HandoverDraft,
} from "../util/handover";
import { HANDOVER_COPY } from "../util/leaveUiText";

// Who takes over the applicant's work, and an optional emergency contact
// number. Shared by the General and Sabbatical apply forms.
//
// A person already on leave in the range only raises a warning. The leave can
// still be submitted.
export default function HandoverSection({
  handovers,
  onHandoversChange,
  emergencyContact,
  onEmergencyContactChange,
  applicantEmail,
  startDate,
  endDate,
  rangeValid,
  sharedWith = "team",
  showErrors = false,
  disabled = false,
}: {
  /** The handover rows, in the order shown. */
  readonly handovers: HandoverDraft[];
  /** Called with the new rows when one is added, removed or changed. */
  readonly onHandoversChange: (next: HandoverDraft[]) => void;
  /** The emergency contact number as typed; "" when left empty. */
  readonly emergencyContact: string;
  /** Called with the new number as it is typed. */
  readonly onEmergencyContactChange: (next: string) => void;
  /**
   * Email of the employee the leave is for, left out of the person picker.
   * When absent (not loaded yet), no one is left out.
   */
  readonly applicantEmail: string | null | undefined;
  /** First day of the leave (yyyy-mm-dd), for the on-leave check. */
  readonly startDate: string;
  /** Last day of the leave (yyyy-mm-dd), for the on-leave check. */
  readonly endDate: string;
  /** Only a valid range is checked for people on leave. */
  readonly rangeValid: boolean;
  /**
   * Who the details reach, for the note under the section: the team ("team"),
   * only the lead deciding Other Authorized leave ("lead"), or the sabbatical
   * application email ("sabbatical").
   */
  readonly sharedWith?: "team" | "lead" | "sabbatical";
  /** Show what is missing, once the user has tried to submit. */
  readonly showErrors?: boolean;
  /** Turn off every input, for example while the leave is being submitted. */
  readonly disabled?: boolean;
}) {
  const employees = useLeaveEmployees();
  const applicant = (applicantEmail ?? "").toLowerCase();

  // Anyone still employed, minus the applicant. Leavers who have gone can't
  // take anything over.
  const offerable = useMemo(
    () =>
      (employees.data ?? []).filter(
        (e) => e.workEmail && e.employeeStatus !== "Left" && e.workEmail.toLowerCase() !== applicant,
      ),
    [employees.data, applicant],
  );
  const byEmail = useMemo(() => new Map(offerable.map((e) => [e.workEmail, e])), [offerable]);
  // The same people keyed in lowercase, to match the emails the backend returns
  // whatever their case.
  const byEmailLower = useMemo(
    () => new Map(offerable.map((e) => [e.workEmail.toLowerCase(), e])),
    [offerable],
  );
  const allOptions = useMemo(() => offerable.map((e) => e.workEmail), [offerable]);

  const chosen = chosenHandoverEmails(handovers);
  const availability = useHandoverAvailability(chosen, startDate, endDate, rangeValid);
  // Who is away, to mark on their own row as well as in the warning below.
  // Compared in lowercase, so the row marker and the warning always agree.
  const onLeaveSet = new Set((availability.data?.onLeave ?? []).map((email) => email.toLowerCase()));
  const chosenLower = new Set(chosen.map((email) => email.toLowerCase()));
  const onLeaveNames = (availability.data?.onLeave ?? [])
    .filter((email) => chosenLower.has(email.toLowerCase()))
    .map((email) => {
      const employee = byEmailLower.get(email.toLowerCase());
      return employee ? employeeDisplayName(employee) : email;
    });
  // A failed check must not read as "nobody is on leave", so it says so. It
  // only warns, so the leave can still be submitted.
  const availabilityFailed = availability.isError && rangeValid && chosen.length > 0;
  // Record the failure, once per failure. Only the kind of error and the HTTP
  // status: never the emails, the URL (which holds them) or the response body.
  const availabilityError = availability.error;
  useEffect(() => {
    if (!availabilityError) return;
    console.warn("Leave: the handover availability check failed", {
      error: availabilityError.name,
      status: availabilityError instanceof HttpError ? availabilityError.status : undefined,
    });
  }, [availabilityError]);

  const problem = showErrors ? handoverProblem(handovers, applicantEmail) : "";
  const contactProblem = emergencyContactProblem(emergencyContact);

  const update = (index: number, patch: Partial<HandoverDraft>) =>
    onHandoversChange(handovers.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const remove = (index: number) => onHandoversChange(handovers.filter((_, i) => i !== index));
  const add = () => onHandoversChange([...handovers, { ...EMPTY_HANDOVER }]);

  return (
    <Box>
      <Typography sx={LABEL_SX}>{HANDOVER_COPY.title}</Typography>
      <Typography sx={{ fontSize: 12, color: "text.secondary", mb: 1.25 }}>{HANDOVER_COPY.help}</Typography>

      <Stack spacing={1.25}>
        {handovers.map((row, index) => {
          // A person already chosen on another row isn't offered again.
          const takenElsewhere = new Set(
            handovers.filter((_, i) => i !== index).map((r) => (r.email ?? "").toLowerCase()),
          );
          const options = allOptions.filter((o) => !takenElsewhere.has(o.toLowerCase()));
          const employee = row.email ? byEmail.get(row.email) : undefined;
          return (
            <Box
              key={index}
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr auto", sm: "minmax(220px, 2fr) 3fr auto" },
                gap: 1,
                alignItems: "start",
              }}
            >
              <Autocomplete
                size="small"
                options={options}
                value={row.email}
                onChange={(_e, v) => update(index, { email: (v as string | null) ?? null })}
                loading={employees.isLoading}
                disabled={disabled || employees.isLoading}
                loadingText="Loading employees…"
                noOptionsText={employees.isError ? "Couldn't load employees" : "No employees found"}
                disableListWrap
                ListboxComponent={VirtualizedListbox}
                getOptionLabel={(option) => {
                  const e = byEmail.get(option);
                  return e ? employeeDisplayName(e) : option;
                }}
                renderOption={(props, option) => {
                  const e = byEmail.get(option);
                  return e ? (
                    <EmployeeOption key={option} employee={e} props={props} />
                  ) : (
                    <li {...props} key={option}>
                      {option}
                    </li>
                  );
                }}
                filterOptions={(opts, { inputValue }) => {
                  const q = inputValue.trim().toLowerCase();
                  if (!q) return opts;
                  return opts.filter((o) => {
                    const e = byEmail.get(o);
                    return o.toLowerCase().includes(q) || (e ? employeeDisplayName(e).toLowerCase().includes(q) : false);
                  });
                }}
                renderInput={(params) => (
                  <TextField
                    {...withLoadingAdornment(params, employees.isLoading)}
                    placeholder={HANDOVER_COPY.personPlaceholder}
                    inputProps={{
                      ...params.inputProps,
                      "aria-label": `Person taking over, row ${index + 1}`,
                      "aria-required": true,
                    }}
                    helperText={
                      row.email && onLeaveSet.has(row.email.toLowerCase()) ? (
                        <Box component="span" sx={{ color: "warning.main", fontWeight: 600 }}>
                          {HANDOVER_COPY.onLeaveRow}
                        </Box>
                      ) : employee && employee.workEmail !== employeeDisplayName(employee) ? (
                        employee.workEmail
                      ) : (
                        " "
                      )
                    }
                  />
                )}
                sx={{ gridColumn: { xs: "1 / 2", sm: "auto" } }}
              />
              <TextField
                size="small"
                value={row.note}
                onChange={(e) => update(index, { note: e.target.value })}
                placeholder={HANDOVER_COPY.notePlaceholder}
                disabled={disabled}
                inputProps={{
                  maxLength: HANDOVER_NOTE_MAX,
                  "aria-label": `${HANDOVER_COPY.noteLabel}, row ${index + 1}`,
                  "aria-required": true,
                }}
                helperText={`${row.note.length}/${HANDOVER_NOTE_MAX}`}
                FormHelperTextProps={{ sx: { textAlign: "right", mr: 0 } }}
                sx={{ gridColumn: { xs: "1 / 2", sm: "auto" }, gridRow: { xs: "auto", sm: "auto" } }}
              />
              <Tooltip title={HANDOVER_COPY.remove}>
                {/* A span so the tooltip still works on the disabled button. */}
                <span>
                  <IconButton
                    aria-label={`${HANDOVER_COPY.remove}, row ${index + 1}`}
                    onClick={() => remove(index)}
                    disabled={disabled || handovers.length <= 1}
                    size="small"
                    sx={{ mt: 0.5 }}
                  >
                    <Trash2Icon size={16} />
                  </IconButton>
                </span>
              </Tooltip>
            </Box>
          );
        })}
      </Stack>

      <Button
        size="small"
        startIcon={<PlusIcon size={14} />}
        onClick={add}
        disabled={disabled || handovers.length >= MAX_HANDOVERS}
        sx={{ mt: 0.5, textTransform: "none", fontWeight: 600 }}
      >
        {HANDOVER_COPY.add}
      </Button>

      {employees.isError && (
        <Alert
          severity="error"
          sx={{ mt: 1.25 }}
          action={
            <Button color="inherit" size="small" onClick={() => void employees.refetch()}>
              {HANDOVER_COPY.retry}
            </Button>
          }
        >
          {HANDOVER_COPY.employeesFailed}
        </Alert>
      )}
      {problem && (
        <Typography role="alert" sx={{ fontSize: 12, color: "error.main", mt: 0.75 }}>
          {problem}
        </Typography>
      )}
      {onLeaveNames.length > 0 && (
        <Alert severity="warning" sx={{ mt: 1.25 }}>
          {HANDOVER_COPY.onLeaveWarning(joinNames(onLeaveNames), onLeaveNames.length)}
        </Alert>
      )}
      {availabilityFailed && (
        <Alert
          severity="info"
          sx={{ mt: 1.25 }}
          action={
            <Button color="inherit" size="small" onClick={() => void availability.refetch()}>
              {HANDOVER_COPY.retry}
            </Button>
          }
        >
          {HANDOVER_COPY.availabilityFailed}
        </Alert>
      )}

      <Box sx={{ mt: 2, maxWidth: 360 }}>
        <TextField
          fullWidth
          size="small"
          type="tel"
          label={HANDOVER_COPY.emergencyContactLabel}
          placeholder={HANDOVER_COPY.emergencyContactPlaceholder}
          value={emergencyContact}
          onChange={(e) => onEmergencyContactChange(e.target.value)}
          disabled={disabled}
          error={Boolean(contactProblem)}
          helperText={contactProblem || " "}
          inputProps={{ maxLength: EMERGENCY_CONTACT_MAX, inputMode: "tel", autoComplete: "tel" }}
        />
      </Box>

      <Typography sx={{ fontSize: 11, color: "text.disabled", mt: 0.25 }}>
        {sharedWith === "sabbatical"
          ? HANDOVER_COPY.whereSabbatical
          : sharedWith === "lead"
            ? HANDOVER_COPY.whereLeadApproval
            : HANDOVER_COPY.where}
      </Typography>
    </Box>
  );
}

const LABEL_SX = {
  fontSize: 10.5,
  textTransform: "uppercase",
  letterSpacing: "0.05em",
  color: "text.disabled",
  fontWeight: 600,
  mb: 0.5,
} as const;
