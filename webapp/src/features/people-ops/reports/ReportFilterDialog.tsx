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

import { useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { XIcon } from "@wso2/oxygen-ui-icons-react";
import { useOrgReference, type OrgSelection } from "@features/my/api/useOrgReference";
import { EMPLOYEE_GENDERS, EmployeeStatus } from "../api/peopleOpsTypes";
import type { Filters, OrgOption } from "../api/peopleOpsTypes";
import { useLeadershipGroups } from "../api/useLeadershipGroups";

// The report's filter panel. People App calls this a "drawer" and renders it
// as a centred dialog; kept as a dialog here for the same reason — it holds
// three columns of controls that a side sheet would force into a long scroll.
//
// Everything is edited as a DRAFT and committed on Apply. Live-applying each
// control would refire the search (and the count) on every keystroke of an
// autocomplete, which is both wasteful and visually unstable.
//
// Each org list narrows by the level directly above it, when that level is
// chosen in the draft — Team by Business unit, Sub team by Team, Unit by Sub
// team — using the same lists as My Team; in the People
// App they never narrowed. With the level directly above left empty, a list
// offers the whole organisation, on purpose: a sub team or unit can sit under
// several teams, so "a business unit's Sales sub team, in any team" is a
// filter people use. (The backend's lists narrow only by their direct parent.)
// The dialog fetches them itself, keyed on the draft, so choosing a parent and
// then cancelling leaves nothing narrowed behind.

export interface ReportFilterDialogProps {
  open: boolean;
  onClose: () => void;
  /** Currently applied filters — reseeds the draft each time the dialog opens. */
  applied: Filters;
  /** Commit. Receives the complete filter set, not a patch. */
  onApply: (next: Filters) => void;
  /** Reset to the report's baseline (its fixed status + default toggles). */
  onClearAll: () => void;
  /** Status is fixed by the report itself, so it is hidden by default. */
  showEmployeeStatusFilter?: boolean;
  /**
   * The All Employees list's status filter: several at once, from every
   * status (New joiner and Left included). An empty choice means any status.
   */
  showStatusesFilter?: boolean;
  /** Employment type as several at once (employmentTypeIds), as the list has it. */
  multipleEmploymentTypes?: boolean;
  /** The reports filter on leadership attributes; the All Employees list doesn't. */
  showLeadershipFilter?: boolean;
  showExcludeFutureFilter?: boolean;
  showIncludeMarkedLeaversFilter?: boolean;
  /**
   * Wording for the marked-leavers toggle. It widens the status filter to
   * "Marked leaver" either way, but what that MEANS depends on the report:
   * on Active it keeps people serving notice in the headcount, on
   * Resignations it pulls in resignations that haven't taken effect yet.
   */
  markedLeaversLabel?: string;
}

// One id-valued dropdown. Options arrive pre-sorted and normalised to
// {id, label} by useOrgReference, so every org filter is identical apart
// from its label and which key it writes.
//
// Defined at module scope, not inside ReportFilterDialog: a component
// declared during render is a new type on every render, so React unmounts and
// remounts it — which in an Autocomplete means losing focus and the open
// listbox on each keystroke.
function OrgSelect({
  label,
  options,
  value,
  loading,
  onChange,
}: {
  label: string;
  options: OrgOption[];
  value: number | undefined;
  loading: boolean;
  onChange: (id: number | undefined) => void;
}) {
  return (
    <Autocomplete<OrgOption, false, false, false>
      options={options}
      getOptionLabel={(o) => o.label}
      isOptionEqualToValue={(opt, val) => opt.id === val.id}
      value={options.find((o) => o.id === value) ?? null}
      onChange={(_, selected) => onChange(selected?.id)}
      loading={loading}
      autoHighlight
      size="small"
      slotProps={{ listbox: { style: { maxHeight: 240 } } }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          slotProps={{
            input: {
              ...params.InputProps,
              endAdornment: (
                <>
                  {loading ? <CircularProgress size={14} /> : null}
                  {params.InputProps.endAdornment}
                </>
              ),
            },
          }}
        />
      )}
    />
  );
}

// The statuses the All Employees list can filter on, current ones first.
const STATUS_OPTIONS: EmployeeStatus[] = [
  EmployeeStatus.Active,
  EmployeeStatus.MarkedLeaver,
  EmployeeStatus.NewJoiner,
  EmployeeStatus.Left,
];

type OrgFilterKey =
  | "businessUnitId"
  | "teamId"
  | "subTeamId"
  | "unitId"
  | "careerFunctionId"
  | "designationId"
  | "companyId"
  | "officeId";

/** What each parent invalidates when it changes. */
const ORG_CHILDREN: Partial<Record<OrgFilterKey, OrgFilterKey[]>> = {
  businessUnitId: ["teamId", "subTeamId", "unitId"],
  teamId: ["subTeamId", "unitId"],
  subTeamId: ["unitId"],
  careerFunctionId: ["designationId"],
  companyId: ["officeId"],
};

// Mounts the body only while open, so the draft is seeded from `applied` by
// useState on mount and thrown away on close. Same wrapper pattern as
// CcEditDialog — it replaces reseeding via an effect, which both lints as a
// cascading render and leaves a stale draft on screen for one frame.
export default function ReportFilterDialog(props: ReportFilterDialogProps) {
  return props.open ? <ReportFilterDialogBody {...props} /> : null;
}

function ReportFilterDialogBody({
  open,
  onClose,
  applied,
  onApply,
  onClearAll,
  showEmployeeStatusFilter = false,
  showStatusesFilter = false,
  multipleEmploymentTypes = false,
  showLeadershipFilter = true,
  showExcludeFutureFilter = true,
  showIncludeMarkedLeaversFilter = false,
  markedLeaversLabel = "Include marked leavers",
}: ReportFilterDialogProps) {
  const [draft, setDraft] = useState<Filters>(applied);

  const set = (patch: Partial<Filters>) => setDraft((prev) => ({ ...prev, ...patch }));

  // Setting a parent clears whatever sat under it, since the old child may not
  // belong to the new parent. Re-picking the same parent changes nothing.
  const setOrg = (key: OrgFilterKey, id: number | undefined) =>
    setDraft((prev) => {
      if (prev[key] === id) return prev;
      const next: Filters = { ...prev, [key]: id };
      for (const child of ORG_CHILDREN[key] ?? []) next[child] = undefined;
      return next;
    });

  const selection: OrgSelection = {
    businessUnitId: draft.businessUnitId ?? null,
    teamId: draft.teamId ?? null,
    subTeamId: draft.subTeamId ?? null,
    careerFunctionId: draft.careerFunctionId ?? null,
    companyId: draft.companyId ?? null,
  };
  const lists = useOrgReference(selection, open);
  const leadership = useLeadershipGroups(open && showLeadershipFilter);
  const leadershipOptions = leadership.data ?? [];
  const managerEmails = lists.managers.map((m) => m.email);

  const switchSx = { mr: 0 };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle
        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pb: 1 }}
      >
        <Typography component="span" variant="h6">
          Filters
        </Typography>
        <IconButton size="small" onClick={onClose} aria-label="Close">
          <XIcon size={18} />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers>
        {(lists.isError || leadership.isError) && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Some filter options couldn't be loaded. The filters below still
            work; a dropdown with no options is one that failed to load.
          </Typography>
        )}

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" },
            gap: 3,
            alignItems: "start",
          }}
        >
          {/* Column 1 — Organisation, each list narrowed by the level directly above once it's chosen. */}
          <Stack spacing={2}>
            <Typography variant="overline" color="text.secondary">
              Organisation
            </Typography>
            <OrgSelect
              label="Product group"
              options={lists.businessUnits}
              value={draft.businessUnitId}
              loading={lists.isLoading}
              onChange={(id) => setOrg("businessUnitId", id)}
            />
            <OrgSelect
              label="Team"
              options={lists.teams}
              value={draft.teamId}
              loading={lists.isLoading}
              onChange={(id) => setOrg("teamId", id)}
            />
            <OrgSelect
              label="Sub team"
              options={lists.subTeams}
              value={draft.subTeamId}
              loading={lists.isLoading}
              onChange={(id) => setOrg("subTeamId", id)}
            />
            <OrgSelect
              label="Unit"
              options={lists.units}
              value={draft.unitId}
              loading={lists.isLoading}
              onChange={(id) => setOrg("unitId", id)}
            />
          </Stack>

          {/* Column 2 — Career & Location */}
          <Stack spacing={2}>
            <Typography variant="overline" color="text.secondary">
              Career
            </Typography>
            <OrgSelect
              label="Career function"
              options={lists.careerFunctions}
              value={draft.careerFunctionId}
              loading={lists.isLoading}
              onChange={(id) => setOrg("careerFunctionId", id)}
            />
            <OrgSelect
              label="Designation"
              options={lists.designations}
              value={draft.designationId}
              loading={lists.isLoading}
              onChange={(id) => setOrg("designationId", id)}
            />
            <Typography variant="overline" color="text.secondary" sx={{ pt: 1 }}>
              Location
            </Typography>
            <OrgSelect
              label="Company"
              options={lists.companies}
              value={draft.companyId}
              loading={lists.isLoading}
              onChange={(id) => setOrg("companyId", id)}
            />
            <OrgSelect
              label="Office"
              options={lists.offices}
              value={draft.officeId}
              loading={lists.isLoading}
              onChange={(id) => setOrg("officeId", id)}
            />
          </Stack>

          {/* Column 3 — Everything else */}
          <Stack spacing={2}>
            <Typography variant="overline" color="text.secondary">
              Other
            </Typography>
            {multipleEmploymentTypes ? (
              <Autocomplete<OrgOption, true, false, false>
                multiple
                options={lists.employmentTypes}
                getOptionLabel={(o) => o.label}
                isOptionEqualToValue={(opt, val) => opt.id === val.id}
                value={lists.employmentTypes.filter((o) => (draft.employmentTypeIds ?? []).includes(o.id))}
                onChange={(_, selected) =>
                  // The plural key, with the singular cleared: the backend
                  // treats the two as alternatives.
                  set({
                    employmentTypeIds: selected.length > 0 ? selected.map((o) => o.id) : undefined,
                    employmentTypeId: undefined,
                  })
                }
                loading={lists.isLoading}
                size="small"
                slotProps={{ listbox: { style: { maxHeight: 240 } } }}
                renderInput={(params) => <TextField {...params} label="Employment type" />}
              />
            ) : (
              <OrgSelect
                label="Employment type"
                options={lists.employmentTypes}
                value={draft.employmentTypeId}
                loading={lists.isLoading}
                onChange={(id) =>
                  // Clear the plural sibling: the backend treats
                  // employmentTypeId and employmentTypeIds as alternatives, and
                  // sending both is undefined behaviour.
                  set({ employmentTypeId: id, employmentTypeIds: undefined })
                }
              />
            )}

            <Autocomplete<string, false, false, false>
              options={managerEmails}
              value={managerEmails.find((e) => e === draft.managerEmail) ?? null}
              onChange={(_, selected) => set({ managerEmail: selected ?? undefined })}
              autoHighlight
              size="small"
              slotProps={{ listbox: { style: { maxHeight: 240 } } }}
              renderInput={(params) => <TextField {...params} label="Manager email" />}
            />

            <Autocomplete<string, false, false, false>
              options={[...EMPLOYEE_GENDERS]}
              value={EMPLOYEE_GENDERS.find((g) => g === draft.gender) ?? null}
              onChange={(_, selected) => set({ gender: selected ?? undefined })}
              autoHighlight
              size="small"
              renderInput={(params) => <TextField {...params} label="Gender" />}
            />

            {/* The People App's "Leadership Attribute (has all selected)": the
                backend keeps only people holding every one chosen. */}
            {showLeadershipFilter && (
              <Autocomplete<OrgOption, true, false, false>
                multiple
                options={leadershipOptions}
                getOptionLabel={(o) => o.label}
                isOptionEqualToValue={(opt, val) => opt.id === val.id}
                value={leadershipOptions.filter((o) =>
                  (draft.leadershipGroupIds ?? []).includes(o.id),
                )}
                onChange={(_, selected) =>
                  // Absent when empty, so an untouched filter isn't counted.
                  set({ leadershipGroupIds: selected.length > 0 ? selected.map((o) => o.id) : undefined })
                }
                loading={leadership.isLoading}
                size="small"
                slotProps={{ listbox: { style: { maxHeight: 240 } } }}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Leadership attributes"
                    helperText="People who hold all of the ones chosen"
                  />
                )}
              />
            )}

            {showStatusesFilter && (
              <Autocomplete<EmployeeStatus, true, false, false>
                multiple
                options={STATUS_OPTIONS}
                value={draft.employeeStatuses ?? []}
                onChange={(_, selected) =>
                  // Empty is a real choice — any status, Left included — so
                  // it's kept as [] rather than dropped, and the single
                  // status is cleared: the backend takes one or the other.
                  set({ employeeStatuses: selected, employeeStatus: undefined })
                }
                size="small"
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Employee status"
                    helperText={(draft.employeeStatuses ?? []).length === 0 ? "Any status, Left included" : undefined}
                  />
                )}
              />
            )}

            {showEmployeeStatusFilter && (
              <Autocomplete<EmployeeStatus, false, false, false>
                options={Object.values(EmployeeStatus)}
                value={
                  Object.values(EmployeeStatus).find((s) => s === draft.employeeStatus) ?? null
                }
                onChange={(_, selected) =>
                  set({ employeeStatus: selected ?? undefined, employeeStatuses: undefined })
                }
                autoHighlight
                size="small"
                renderInput={(params) => <TextField {...params} label="Employee status" />}
              />
            )}

            {showExcludeFutureFilter && (
              <FormControlLabel
                sx={switchSx}
                control={
                  <Switch
                    checked={draft.excludeFutureStartDate === true}
                    onChange={(e) =>
                      // undefined rather than false when off: an absent key
                      // means "don't filter", and it keeps the active-filter
                      // badge from counting a switch that isn't doing anything.
                      set({ excludeFutureStartDate: e.target.checked ? true : undefined })
                    }
                  />
                }
                label={<Typography variant="body2">Exclude future joiners</Typography>}
              />
            )}

            {showIncludeMarkedLeaversFilter && (
              <FormControlLabel
                sx={switchSx}
                control={
                  <Switch
                    // Reflects the actual value rather than treating absent as
                    // on: the two reports default this differently, and the
                    // switch has to show which one it is currently in.
                    checked={draft.includeMarkedLeavers === true}
                    onChange={(e) =>
                      // undefined when off, so an untouched toggle doesn't
                      // count toward the active-filter badge.
                      set({ includeMarkedLeavers: e.target.checked ? true : undefined })
                    }
                  />
                }
                label={
                  <Typography variant="body2">{markedLeaversLabel}</Typography>
                }
              />
            )}
          </Stack>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
        <Button variant="text" color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="outlined"
          onClick={() => {
            onClearAll();
            onClose();
          }}
        >
          Clear all
        </Button>
        <Button
          variant="contained"
          onClick={() => {
            onApply(draft);
            onClose();
          }}
        >
          Apply
        </Button>
      </DialogActions>
    </Dialog>
  );
}
