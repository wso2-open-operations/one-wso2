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

// People Ops → All Employees: the People App's Employees › All list.
//
// The whole organisation for admin, Employee View and Resignation — the roles
// the backend lets read any employee — searchable, filterable, sortable and
// paged on the server, each row opening that person's record.
//
// Its state is the address (see directoryState), so Back from a record lands
// on the same list. The search box holds what's typed; the address only takes
// it once typing pauses and only if the backend would accept it.

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import {
  Badge,
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  TextField,
  Tooltip,
} from "@wso2/oxygen-ui";
import { FilterIcon, SearchIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useOrgReference } from "@features/my/api/useOrgReference";
import type { OrgOption } from "@features/my/api/orgTypes";
import {
  searchProblemMessage,
  validateSearchInput,
  type SortableField,
} from "@features/my/my-team/util/teamSearch";
import PeopleOpsShell from "../components/PeopleOpsShell";
import CountChip from "@components/count-chip/CountChip";
import { lastRealPage } from "../components/paging";
import { useEmployeeSearch } from "../api/useEmployeeReport";
import type { Filters } from "../api/peopleOpsTypes";
import ReportFilterDialog from "../reports/ReportFilterDialog";
import EmployeeDirectoryTable from "../employees/EmployeeDirectoryTable";
import {
  DEFAULT_DIRECTORY_STATE,
  DEFAULT_DIRECTORY_STATUSES,
  activeDirectoryFilterCount,
  directorySearchPayload,
  readDirectoryState,
  recallSearch,
  rememberSearch,
  withoutFilter,
  writeDirectoryParams,
  type DirectoryState,
} from "../employees/directoryState";

const SEARCH_DEBOUNCE_MS = 300;

export default function AllEmployeesPage() {
  return (
    <PeopleOpsShell
      access="readAnyEmployee"
      title="All Employees"
      subtitle="Everyone in the organisation. Search, filter and sort the list, and select someone to open their record."
    >
      <Directory />
    </PeopleOpsShell>
  );
}

function Directory() {
  const [params, setParams] = useSearchParams();
  // The search is kept in memory, not the address — see directoryState.
  const [search, setSearch] = useState(recallSearch);
  const state = useMemo(() => ({ ...readDirectoryState(params), search }), [params, search]);

  // Replaced, not pushed: every keystroke, filter and page would otherwise be
  // its own Back step. Back from a record still lands here, on the latest.
  const update = (patch: Partial<DirectoryState>, keepPage = false) => {
    if (patch.search !== undefined) {
      rememberSearch(patch.search);
      setSearch(patch.search);
    }
    setParams(writeDirectoryParams({ ...state, ...patch, page: keepPage ? (patch.page ?? state.page) : 0 }), {
      replace: true,
    });
  };

  // An old link's `q` is never read; take it out of the address too.
  useEffect(() => {
    if (params.has("q")) setParams(writeDirectoryParams(readDirectoryState(params)), { replace: true });
  }, [params, setParams]);

  // The box holds what's typed; the address takes it after the pause.
  const [searchInput, setSearchInput] = useState(state.search);
  const searchProblem = validateSearchInput(searchInput);
  useEffect(() => {
    if (searchProblem !== null || searchInput.trim() === state.search.trim()) return;
    const timer = setTimeout(() => update({ search: searchInput.trim() }), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // `update` closes over the state it was made with, so the wait starts over
    // whenever the list's state changes: a sort or filter chosen meanwhile is
    // kept when the search commits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput, searchProblem, state]);
  const clearSearch = () => {
    setSearchInput("");
    update({ search: "" });
  };

  const payload = useMemo(() => directorySearchPayload(state), [state]);
  const list = useEmployeeSearch(payload);

  // A page past the end — an old link, or a list that shrank while a record
  // was open — moves to the last page with rows, as Org Structure's tables do,
  // and shows as loading meanwhile rather than as an empty list.
  const listTotal = list.data?.totalCount;
  const realPage = listTotal === undefined ? state.page : lastRealPage(state.page, listTotal, state.pageSize);
  const pastTheEnd = realPage !== state.page;
  useEffect(() => {
    if (pastTheEnd) setParams(writeDirectoryParams({ ...state, page: realPage }), { replace: true });
  }, [pastTheEnd, realPage, state, setParams]);

  const filterCount = activeDirectoryFilterCount(state.filters);
  const searching = state.search.trim().length > 0;
  const narrowing = filterCount > 0 || searching;

  // "Total" is the whole organisation as the list opens, so it holds still
  // while the filters move — one row deep, only the count is wanted.
  const baselinePayload = useMemo(
    () => ({ ...directorySearchPayload(DEFAULT_DIRECTORY_STATE), pagination: { limit: 1, offset: 0 } }),
    [],
  );
  const baseline = useEmployeeSearch(baselinePayload, narrowing);
  const total = narrowing ? baseline.data?.totalCount : list.data?.totalCount;

  const [dialogOpen, setDialogOpen] = useState(false);

  const onSort = (field: SortableField) =>
    update({
      sort:
        state.sort.field === field
          ? { field, order: state.sort.order === "ASC" ? "DESC" : "ASC" }
          : { field, order: "ASC" },
    });

  const clearFilters = () => update({ filters: DEFAULT_DIRECTORY_STATE.filters });

  const emptyState = searching && filterCount === 0
    ? { message: "No one matches this search.", action: { label: "Clear search", onClick: clearSearch } }
    : narrowing
      ? { message: "No one matches these filters.", action: { label: "Clear filters", onClick: clearFilters } }
      : { message: "No employees found." };

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "flex-start", flexWrap: "wrap", gap: 1.5, mb: 1.5 }}>
        <TextField
          size="small"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search by name, ID, email or NIC"
          error={searchProblem !== null}
          helperText={searchProblemMessage(searchProblem)}
          sx={{ flex: "1 1 280px", maxWidth: 420 }}
          slotProps={{
            htmlInput: { "aria-label": "Search employees" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon size={16} />
                </InputAdornment>
              ),
              endAdornment: searchInput ? (
                <InputAdornment position="end">
                  <IconButton size="small" aria-label="Clear search" onClick={clearSearch}>
                    <XIcon size={14} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
        />

        <Tooltip title={filterCount > 0 ? `${filterCount} filter${filterCount === 1 ? "" : "s"} active` : "Open filters"}>
          <Badge badgeContent={filterCount} color="primary" invisible={filterCount === 0}>
            <Button variant="outlined" startIcon={<FilterIcon size={16} />} onClick={() => setDialogOpen(true)}>
              Filters
            </Button>
          </Badge>
        </Tooltip>

        <Box sx={{ flex: 1 }} />

        <Box role="group" aria-label="Counts" sx={{ display: "flex", gap: 1, alignItems: "center" }}>
          <CountChip label="Total" value={total} loading={narrowing ? baseline.isLoading : list.isLoading} />
          {narrowing && <CountChip label="Filtered" value={list.data?.totalCount} loading={list.isLoading} />}
        </Box>
      </Box>

      <FilterChips filters={state.filters} onRemove={(key) => update({ filters: withoutFilter(state.filters, key) })} onClear={clearFilters} />

      {list.isError ? (
        <ErrorNotice error={list.error} onRetry={() => void list.refetch()}>
          Couldn&apos;t load the employee list.
        </ErrorNotice>
      ) : (
        <EmployeeDirectoryTable
          rows={pastTheEnd ? [] : (list.data?.employees ?? [])}
          total={list.data?.totalCount ?? 0}
          page={realPage}
          pageSize={state.pageSize}
          sort={state.sort}
          isLoading={list.isLoading || pastTheEnd}
          emptyState={emptyState}
          onSort={onSort}
          onPageChange={(page) => update({ page }, true)}
          onPageSizeChange={(pageSize) => update({ pageSize })}
        />
      )}

      <ReportFilterDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        applied={state.filters}
        onApply={(next) =>
          // The dialog leaves the future-joiner switch absent when it's off;
          // here off means "include them", which the address has to record.
          update({ filters: { ...next, excludeFutureStartDate: next.excludeFutureStartDate === true } })
        }
        onClearAll={clearFilters}
        showStatusesFilter
        multipleEmploymentTypes
        showLeadershipFilter={false}
        showExcludeFutureFilter
      />
    </Box>
  );
}

// The filters in force, each removable. Names come from the same lists the
// dialog uses, fetched only while there's an org chip to name.
function FilterChips({
  filters,
  onRemove,
  onClear,
}: {
  filters: Filters;
  onRemove: (key: keyof Filters) => void;
  onClear: () => void;
}) {
  const needsNames =
    [
      filters.businessUnitId,
      filters.teamId,
      filters.subTeamId,
      filters.unitId,
      filters.careerFunctionId,
      filters.designationId,
      filters.companyId,
      filters.officeId,
    ].some((id) => id !== undefined) || Boolean(filters.employmentTypeIds?.length);

  const lists = useOrgReference(
    {
      businessUnitId: filters.businessUnitId ?? null,
      teamId: filters.teamId ?? null,
      subTeamId: filters.subTeamId ?? null,
      careerFunctionId: filters.careerFunctionId ?? null,
      companyId: filters.companyId ?? null,
    },
    needsNames,
  );
  const name = (options: OrgOption[], id: number) => options.find((o) => o.id === id)?.label ?? `#${id}`;

  const chips: { key: keyof Filters; label: string }[] = [];
  const org: [keyof Filters, string, OrgOption[]][] = [
    ["businessUnitId", "Product group", lists.businessUnits],
    ["teamId", "Team", lists.teams],
    ["subTeamId", "Sub team", lists.subTeams],
    ["unitId", "Unit", lists.units],
    ["careerFunctionId", "Career function", lists.careerFunctions],
    ["designationId", "Designation", lists.designations],
    ["companyId", "Company", lists.companies],
    ["officeId", "Office", lists.offices],
  ];
  for (const [key, label, options] of org) {
    const id = filters[key];
    if (typeof id === "number") chips.push({ key, label: `${label}: ${name(options, id)}` });
  }
  if (filters.employmentTypeIds?.length) {
    chips.push({
      key: "employmentTypeIds",
      label: `Employment type: ${filters.employmentTypeIds.map((id) => name(lists.employmentTypes, id)).join(", ")}`,
    });
  }
  if (filters.managerEmail) chips.push({ key: "managerEmail", label: `Manager: ${filters.managerEmail}` });
  if (filters.gender) chips.push({ key: "gender", label: `Gender: ${filters.gender}` });
  const statuses = filters.employeeStatuses ?? DEFAULT_DIRECTORY_STATUSES;
  if (activeDirectoryFilterCount({ employeeStatuses: statuses, excludeFutureStartDate: true }) > 0) {
    chips.push({ key: "employeeStatuses", label: statuses.length ? `Status: ${statuses.join(", ")}` : "Status: any" });
  }
  if (filters.excludeFutureStartDate === false) {
    chips.push({ key: "excludeFutureStartDate", label: "Including future joiners" });
  }

  if (chips.length === 0) return null;
  return (
    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, alignItems: "center", mb: 1.5 }}>
      {chips.map((chip) => (
        <Chip key={chip.key} size="small" label={chip.label} onDelete={() => onRemove(chip.key)} />
      ))}
      <Button size="small" onClick={onClear}>
        Clear filters
      </Button>
    </Box>
  );
}
