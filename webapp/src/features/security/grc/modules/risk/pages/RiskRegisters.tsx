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

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  IconButton,
  InputAdornment,
  InputLabel,
  Link,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { Download, Eye, RefreshCw, Search, Upload, X } from "@wso2/oxygen-ui-icons-react";
import type { JSX } from "react";
import type * as React from "react";
import { useSearchParams } from "react-router";
import { isPlainLeftClick } from "../isPlainLeftClick";
import {
  approveRisk,
  cancelRisk,
  closeRisk,
  completeActionPlan,
  completeActionStep,
  completeRisk,
  createAssessment,
  createActionPlan,
  commentOnEscalation,
  fetchEscalations,
  fetchRiskHistory,
  escalateRisk,
  fetchActionPlanSteps,
  fetchActionPlans,
  fetchAssignmentTeams,
  fetchComplianceReferences,
  fetchLookupOptions,
  fetchRiskCategories,
  fetchRiskDetail,
  exportRisks,
  fetchRisks,
  fetchRiskScores,
  fetchSourceRegisterTeams,
  fetchUsers,
  managementApproveRisk,
  ownerApproveRisk,
  rejectRisk,
  resubmitRisk,
  updateRisk,
  updateRiskAssignees,
} from "../api/riskApi";
import type {
  ComplianceReference,
  Escalation,
  HistoryEntry,
  ListRisksParams,
  LookupOption,
  RiskCategory,
  RiskEnvironment,
  RiskDetail,
  RiskListItem,
  RiskScore,
  RiskTeam,
  UpdateAssigneesPayload,
  UpdateRiskPayload,
  UserOption,
} from "../api/riskApi";
import { useAuthApiClient } from "@features/security/grc/shim/useAuthApiClient";
import { BACKEND_BASE_URL } from "@features/security/grc/shim/apiConfig";
import { darkCardSx } from "./cardStyles";
import RiskDetailDrawer from "./risk-registers/RiskDetailDrawer";
import type { ActionPlanWithSteps } from "./risk-registers/RiskDetailDrawer";
import RejectDialog from "./risk-registers/RejectDialog";
import ReassessmentDialog from "./risk-registers/ReassessmentDialog";
import EditRiskDialog from "./risk-registers/EditRiskDialog";
import UpdateAssigneesDialog from "./risk-registers/UpdateAssigneesDialog";
import ActionPlanDialog from "./risk-registers/ActionPlanDialog";
import BulkImportDialog from "./risk-registers/BulkImportDialog";
import ReviewCompletionButton from "./risk-registers/ReviewCompletionButton";
import type { ActionPlanPayload } from "./risk-registers/ActionPlanDialog";
import EscalationCommentDialog from "./risk-registers/EscalationCommentDialog";
import ColumnFilter from "./risk-registers/ColumnFilter";
import { ENVIRONMENTS, templateInView } from "./add-risk/templates";
import DateRangeFilter from "./risk-registers/DateRangeFilter";
import {
  ALL_OPEN_STATUSES,
  APPROVED_ALL_STATUSES,
  OVERDUE_STATUSES,
  PENDING_COMPLIANCE_STATUSES,
  PENDING_MANAGEMENT_STATUSES,
  PENDING_OWNER_STATUSES,
  PENDING_REVISION_STATUSES,
  STATUS_CONFIG,
  calcDue,
  downloadBlob,
  formatDate,
  riskRoles,
} from "./risk-registers/utils";
import { RiskPrivilege } from "../privileges";
import { useRiskPrivileges } from "../hooks/useRiskPrivileges";
import { LEVEL_LABELS, LEVEL_ORDER, TREATMENT_LABELS, TREATMENT_ORDER } from "./dashboard/constants";

// ── Tab definitions ────────────────────────────────────────────────────────────

type TabKey = "approved" | "pending-owner" | "pending-management" | "pending-compliance" | "pending-revision" | "overdue";

interface TabDef {
  key: TabKey;
  label: string;
  statuses: string[];
  showRiskType: boolean;
  // When set, the tab's membership comes from the open_escalation filter
  // rather than from `statuses` — see OVERDUE_STATUSES. `statuses` then only
  // populates the Status column filter's options.
  openEscalationOnly?: boolean;
}

const TABS: TabDef[] = [
  { key: "approved",            label: "Approved Risks",              statuses: APPROVED_ALL_STATUSES,        showRiskType: false },
  { key: "pending-owner",       label: "Pending Risk Owner Approval", statuses: PENDING_OWNER_STATUSES,       showRiskType: true },
  { key: "pending-management",  label: "Pending Management Approval", statuses: PENDING_MANAGEMENT_STATUSES,  showRiskType: true },
  { key: "pending-compliance",  label: "Pending Compliance Approval", statuses: PENDING_COMPLIANCE_STATUSES,  showRiskType: true },
  { key: "pending-revision",    label: "Pending Revision",            statuses: PENDING_REVISION_STATUSES,    showRiskType: true },
  { key: "overdue",             label: "Overdue Risks",               statuses: OVERDUE_STATUSES,             showRiskType: false, openEscalationOnly: true },
];

// ── Chips ──────────────────────────────────────────────────────────────────────

// Matches OutlinedStatusChip's displayed text, so the Status column filter's
// checkbox labels read the same as what's actually shown in that column.
// activeTab matters only for ESCALATED: in the Approved Risks tab it reads
// "Open" (an escalated risk is still just an open remediation to the
// assigner); the Overdue Risks tab is the only place it shows as "Escalated".
function statusLabel(status: string, activeTab?: TabKey): string {
  if (status === "APPROVED") return "Open";
  if (status === "CLOSED") return "Closed";
  if (status === "ESCALATED" && activeTab === "approved") return "Open";
  return STATUS_CONFIG[status]?.label ?? status;
}

function OutlinedStatusChip({ status, activeTab }: { status: string; activeTab?: TabKey }): JSX.Element {
  if (status === "APPROVED") return <Chip label="Open" color="info" size="small" variant="outlined" />;
  if (status === "CLOSED") return <Chip label="Closed" color="success" size="small" variant="outlined" />;
  if (status === "ESCALATED" && activeTab === "approved") {
    return <Chip label="Open" color="info" size="small" variant="outlined" />;
  }
  const cfg = STATUS_CONFIG[status] ?? { label: status, color: "default" as const };
  return <Chip label={cfg.label} color={cfg.color} size="small" variant="outlined" />;
}

function LevelChip({ level, color }: { level: string; color: string }): JSX.Element {
  if (!level) return <Typography variant="body2">—</Typography>;
  return (
    <Chip
      label={level}
      size="small"
      sx={{ bgcolor: color || undefined, color: color ? "#fff" : undefined, fontWeight: 700 }}
    />
  );
}

const RISK_CLOSURE_STATUSES = new Set([
  "PENDING_OWNER_COMPLETION_APPROVAL",
  "PENDING_MANAGEMENT_CLOSURE_APPROVAL",
  "PENDING_COMPLIANCE_CLOSURE",
]);

// Rejection stages that mean "this was rejected on the way out, not on the way
// in" — a risk sent back from either closure approval is still closure work.
const RISK_CLOSURE_REJECTION_STAGES = new Set(["COMPLETION_OWNER", "COMPLETION_MANAGEMENT"]);

function RiskTypeChip({ riskType, workflowStatus, rejectionStage }: { riskType: string; workflowStatus: string; rejectionStage?: string | null }): JSX.Element {
  const isRiskClosure =
    RISK_CLOSURE_STATUSES.has(workflowStatus) ||
    (workflowStatus === "PENDING_REVISION" &&
      !!rejectionStage &&
      RISK_CLOSURE_REJECTION_STAGES.has(rejectionStage));
  if (isRiskClosure) {
    return <Chip label="Risk Closure" color="success" size="small" variant="outlined" />;
  }
  return (
    <Chip
      label={riskType === "UPDATED" ? "Updated Risk" : "New Risk"}
      color={riskType === "UPDATED" ? "warning" : "info"}
      size="small"
      variant="outlined"
    />
  );
}

// ── Filters ────────────────────────────────────────────────────────────────────

// Every multi-value field is shared between the top FilterBar (which writes
// a single-element array through its classic single-select UI) and the new
// per-column checkbox filters (which can add more values to the same array)
// — matching the Audit module's FilterPanel + ColumnFilter precedent, where
// both surfaces read/write one shared filter state.
interface Filters {
  search: string;
  teamId: number[];
  level: string[];
  status: string[];
  riskType: string[];
  treatmentStrategy: string[];
  ownerId: number[];
  // Set only by a dashboard drill-down (no filter-bar control): its chip shows
  // above the table and removes it.
  categoryId: number[];
  // Register-template columns' filters. Only meaningful while the matching
  // column is shown (see templateInView), and cleared when it is hidden.
  customerId: number[];
  environment: RiskEnvironment[];
  platformId: number[];
  submittedFrom: string;
  submittedTo: string;
  dueFrom: string;
  dueTo: string;
  dueOverdueOnly: boolean;
}

// A comma-separated list of positive integer ids from the URL; anything else is
// dropped, as ids start at 1 and a bad value must not become a filter that
// silently matches nothing.
function parseIds(raw: string | null): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map(Number)
    .filter((n) => Number.isSafeInteger(n) && n > 0);
}

const EMPTY_FILTERS: Filters = {
  search: "",
  teamId: [],
  level: [],
  status: [],
  riskType: [],
  treatmentStrategy: [],
  ownerId: [],
  categoryId: [],
  customerId: [],
  environment: [],
  platformId: [],
  submittedFrom: "",
  submittedTo: "",
  dueFrom: "",
  dueTo: "",
  dueOverdueOnly: false,
};

function FilterBar({
  filters,
  teams,
  showApprovedFilter,
  approvedFilter,
  onApprovedFilterChange,
  showRiskTypeFilter,
  onChange,
  onRefresh,
}: {
  filters: Filters;
  teams: RiskTeam[];
  showApprovedFilter: boolean;
  approvedFilter: "" | "open" | "closed";
  onApprovedFilterChange: (val: "" | "open" | "closed") => void;
  showRiskTypeFilter: boolean;
  onChange: (f: Filters) => void;
  onRefresh: () => void;
}): JSX.Element {
  return (
    <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
      <TextField
        size="small"
        placeholder="Search risk code or title..."
        value={filters.search}
        onChange={(e) => onChange({ ...filters, search: e.target.value })}
        sx={{ minWidth: 240 }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <Search size={16} />
            </InputAdornment>
          ),
          endAdornment: filters.search ? (
            <InputAdornment position="end">
              <IconButton size="small" aria-label="Clear search" onClick={() => onChange({ ...filters, search: "" })}>
                <X size={14} />
              </IconButton>
            </InputAdornment>
          ) : undefined,
        }}
      />

      <FormControl sx={{ minWidth: 160 }}>
        <InputLabel>Register</InputLabel>
        <Select
          label="Register"
          value={filters.teamId[0] ?? ""}
          onChange={(e) => onChange({ ...filters, teamId: e.target.value ? [Number(e.target.value)] : [] })}
        >
          <MenuItem value="">All Registers</MenuItem>
          {teams.map((t) => (
            <MenuItem key={t.id} value={t.id}>
              {t.name}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {/* Wide enough for the unshrunk "Residual Level" label to clear the
          select's dropdown arrow — at 130 the two overlapped. */}
      <FormControl sx={{ minWidth: 170 }}>
        <InputLabel>Residual Level</InputLabel>
        <Select
          label="Residual Level"
          value={filters.level[0] ?? ""}
          onChange={(e) => onChange({ ...filters, level: e.target.value ? [e.target.value as string] : [] })}
        >
          <MenuItem value="">All Levels</MenuItem>
          <MenuItem value="LOW">Low</MenuItem>
          <MenuItem value="MEDIUM">Medium</MenuItem>
          <MenuItem value="HIGH">High</MenuItem>
        </Select>
      </FormControl>

      <FormControl sx={{ minWidth: 170 }}>
        <InputLabel>Treatment Strategy</InputLabel>
        <Select
          label="Treatment Strategy"
          value={filters.treatmentStrategy[0] ?? ""}
          onChange={(e) =>
            onChange({ ...filters, treatmentStrategy: e.target.value ? [e.target.value as string] : [] })
          }
        >
          <MenuItem value="">All Strategies</MenuItem>
          {TREATMENT_ORDER.map((strategy) => (
            <MenuItem key={strategy} value={strategy}>
              {TREATMENT_LABELS[strategy]}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {showRiskTypeFilter && (
        <FormControl sx={{ minWidth: 150 }}>
          <InputLabel>Risk Type</InputLabel>
          <Select
            label="Risk Type"
            value={filters.riskType[0] ?? ""}
            onChange={(e) => onChange({ ...filters, riskType: e.target.value ? [e.target.value as string] : [] })}
          >
            <MenuItem value="">All Types</MenuItem>
            <MenuItem value="NEW">New Risk</MenuItem>
            <MenuItem value="UPDATED">Updated Risk</MenuItem>
          </Select>
        </FormControl>
      )}

      {showApprovedFilter && (
        <FormControl sx={{ minWidth: 140 }}>
          <InputLabel>Status</InputLabel>
          <Select
            label="Status"
            value={approvedFilter}
            onChange={(e) => onApprovedFilterChange(e.target.value as "" | "open" | "closed")}
          >
            <MenuItem value="">All Risks</MenuItem>
            <MenuItem value="open">Open</MenuItem>
            <MenuItem value="closed">Closed</MenuItem>
          </Select>
        </FormControl>
      )}

      <Tooltip title="Refresh">
        <IconButton size="small" aria-label="Refresh list" onClick={onRefresh}>
          <RefreshCw size={16} />
        </IconButton>
      </Tooltip>
    </Stack>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function RiskRegisters(): JSX.Element {
  const authFetch = useAuthApiClient();
  // The Registers list needs no privilege: the server returns exactly the rows
  // this caller may see, so there is nothing to hide client-side (the detail
  // drawer gates on the risk's own effective_privileges). The one exception is
  // Report Download, which is for Compliance Admin, Compliance Team
  // (RISK_VIEW_ALL_RISKS) and Risk Assigners (RISK_CREATE) — the same two
  // privileges the export endpoint itself accepts, so the button never shows
  // for a caller it would refuse. Compliance gets the list's rows; a Risk Assigner
  // (without RISK_VIEW_ALL_RISKS) gets only the risks raised in the registers
  // where they hold RISK_CREATE, which can be fewer than the list shows.
  const { can } = useRiskPrivileges();
  const canExport = can(RiskPrivilege.ViewAllRisks) || can(RiskPrivilege.CreateRisk);
  const exportIsAssignerScoped = !can(RiskPrivilege.ViewAllRisks);
  // Import risks is for the Compliance Admin alone (RISK_BULK_UPLOAD). The
  // backend refuses everyone else, and refuses a register-scoped holder too, so
  // this only keeps the button from showing to people it would never work for.
  const canBulkImport = can(RiskPrivilege.BulkUploadRisks);
  const [importOpen, setImportOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<TabKey>("approved");
  const [approvedFilter, setApprovedFilter] = useState<"" | "open" | "closed">("");
  // Set only via a dashboard chart deep-link for an "open" segment: replaces
  // the tab bar with a filter-summary bar and widens getStatuses() to every
  // non-closed/non-cancelled status, because the clicked bar's count spans
  // every approval stage, not just one tab. See ALL_OPEN_STATUSES.
  const [allStagesView, setAllStagesView] = useState(false);
  const [risks, setRisks] = useState<RiskListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(50);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState("");

  const [sourceTeams, setSourceTeams] = useState<RiskTeam[]>([]);
  const [assignmentTeams, setAssignmentTeams] = useState<RiskTeam[]>([]);
  const [riskScores, setRiskScores] = useState<RiskScore[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [riskCategories, setRiskCategories] = useState<RiskCategory[]>([]);
  const [complianceRefs, setComplianceRefs] = useState<ComplianceReference[]>([]);

  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  // Every customer / platform, inactive included: an older risk may still
  // carry one that has since been deactivated, and must stay filterable.
  const [customerFilterOptions, setCustomerFilterOptions] = useState<LookupOption[]>([]);
  const [platformFilterOptions, setPlatformFilterOptions] = useState<LookupOption[]>([]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerDetail, setDrawerDetail] = useState<RiskDetail | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState("");
  const [actionPlans, setActionPlans] = useState<ActionPlanWithSteps[]>([]);
  const [actionPlansError, setActionPlansError] = useState("");

  const [editDetail, setEditDetail] = useState<RiskDetail | null>(null);
  const [assigneesDetail, setAssigneesDetail] = useState<RiskDetail | null>(null);
  const [assessOpen, setAssessOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [actionPlanOpen, setActionPlanOpen] = useState(false);
  const [escalationCommentOpen, setEscalationCommentOpen] = useState(false);
  // Escalation history for the open risk. Drives the drawer's escalation
  // banner and identifies which escalation a comment applies to.
  const [escalations, setEscalations] = useState<Escalation[]>([]);
  // Full risk history for the open risk, behind the drawer's History tab.
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyError, setHistoryError] = useState("");

  // Resolves "who am I" as this platform's internal user id — for isRiskOwner
  // /isRiskAssigner/isManagementApprover and "am I this plan's
  // action_owner_id" in the drawer below. From GET /me/profile, resolved
  // server-side by uuid (the same resolution grants use), not by decoding the
  // ID token and matching its email against the fetched users list: that
  // match silently fails whenever the platform's stored email is stale, absent
  // (this identity is moving to uuid-only), or simply doesn't exist — mock-auth
  // mode has no real Asgardeo session to decode a token from at all. See
  // BasicInformationStep.tsx's identical fetch for the Add Risk flow.
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  useEffect(() => {
    authFetch(`${BACKEND_BASE_URL}/api/v1/me/profile`)
      .then((res) => (res.ok ? (res.json() as Promise<{ user_id?: number }>) : null))
      .then((profile) => setCurrentUserId(profile?.user_id ?? null))
      .catch(() => setCurrentUserId(null));
  }, [authFetch]);
  // id → display_name, passed to the drawer so it can resolve action-owner
  // names at render time — reactive to `users` loading, unlike baking the name
  // into fetched plan state (which froze "Unassigned" on a pre-load open).
  const userNames = useMemo(() => new Map(users.map((u) => [u.id, u.display_name])), [users]);

  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  // Bumped to make the quarterly-review button reload its state.
  const [reviewRefresh, setReviewRefresh] = useState(0);
  const [actionInFlight, setActionInFlight] = useState(false);

  const loadSeqRef = useRef(0);

  const activeTabDef = TABS.find((t) => t.key === activeTab)!;

  // The tab (and, within "Approved Risks", the approvedFilter select) already
  // scope which statuses are in play; the Status column filter narrows that
  // further (AND), same as every other column filter.
  const getStatuses = useCallback((): string[] => {
    const tabStatuses = (() => {
      // A dashboard chart's "open" bar counts risks across every approval
      // stage at once — no single tab's status list matches that population,
      // so this bypasses the tab partition entirely rather than picking one.
      if (allStagesView) return ALL_OPEN_STATUSES;
      if (activeTab === "approved") {
        if (approvedFilter === "open") return ["APPROVED", "ESCALATED"];
        if (approvedFilter === "closed") return ["CLOSED"];
        return APPROVED_ALL_STATUSES;
      }
      return activeTabDef.statuses;
    })();
    // An escalation-scoped tab is defined by the escalation, not the status, so
    // it contributes no status constraint of its own — but a Status column
    // filter must still narrow it. Returning the user's selection directly
    // (rather than intersecting with the tab's list) is what makes that work;
    // intersecting against an empty tab scope would blank the table.
    if (activeTabDef.openEscalationOnly) return filters.status;
    if (filters.status.length === 0) return tabStatuses;
    return tabStatuses.filter((s) => filters.status.includes(s));
  }, [activeTab, activeTabDef.statuses, activeTabDef.openEscalationOnly, approvedFilter, filters.status, allStagesView]);

  // Full pool of statuses the Status column filter can offer, independent of
  // approvedFilter's own narrowing — so e.g. "Closed" is always selectable
  // even while approvedFilter is currently set to "Open".
  const statusOptions = allStagesView
    ? ALL_OPEN_STATUSES
    : activeTab === "approved"
      ? APPROVED_ALL_STATUSES
      : activeTabDef.statuses;

  function setColumnFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  const registerOptions = sourceTeams.map((t) => ({ label: t.name, value: String(t.id) }));
  const ownerOptions = users.map((u) => ({ label: u.display_name, value: String(u.id) }));
  const levelOptions = [
    { label: "Low", value: "LOW" },
    { label: "Medium", value: "MEDIUM" },
    { label: "High", value: "HIGH" },
  ];
  const riskTypeOptions = [
    { label: "New Risk", value: "NEW" },
    { label: "Updated Risk", value: "UPDATED" },
  ];
  // Deliberately not passing activeTab here: in the Approved tab this would
  // otherwise render two checkboxes both labeled "Open" (APPROVED and
  // ESCALATED as separate filter values) — confusing for a secondary,
  // power-user filter. ESCALATED keeps its own "Escalated" checkbox label;
  // only the primary table chip and the Open/Closed/All dropdown get the
  // "looks like Open" treatment.
  const statusColumnOptions = statusOptions.map((s) => ({ label: statusLabel(s), value: s }));

  // The register-template columns the table shows: only when the Register
  // filter narrows to registers sharing one non-Standard template — otherwise
  // there is nothing sensible to put in them and the table is as it always was.
  const viewTemplate = templateInView(filters.teamId, sourceTeams);
  useEffect(() => {
    if (viewTemplate === "MANAGED_SERVICES") {
      fetchLookupOptions(authFetch, "customers", "ALL").then(setCustomerFilterOptions).catch(console.error);
    } else if (viewTemplate === "AGGREGATED") {
      fetchLookupOptions(authFetch, "platforms", "ALL").then(setPlatformFilterOptions).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per template coming into view
  }, [viewTemplate]);

  // A filter on a column that is no longer shown would keep hiding rows with
  // nothing on screen to show why, so it is cleared with the column.
  useEffect(() => {
    setFilters((prev) => {
      const dropManagedServices =
        viewTemplate !== "MANAGED_SERVICES" && (prev.customerId.length > 0 || prev.environment.length > 0);
      const dropAggregated = viewTemplate !== "AGGREGATED" && prev.platformId.length > 0;
      if (!dropManagedServices && !dropAggregated) return prev;
      return {
        ...prev,
        customerId: dropManagedServices ? [] : prev.customerId,
        environment: dropManagedServices ? [] : prev.environment,
        platformId: dropAggregated ? [] : prev.platformId,
      };
    });
  }, [viewTemplate]);

  useEffect(() => {
    fetchSourceRegisterTeams(authFetch, true).then(setSourceTeams).catch(console.error);
    fetchAssignmentTeams(authFetch).then(setAssignmentTeams).catch(console.error);
    fetchRiskScores(authFetch).then(setRiskScores).catch(console.error);
    fetchUsers(authFetch).then(setUsers).catch(console.error);
    fetchRiskCategories(authFetch).then(setRiskCategories).catch(console.error);
    fetchComplianceReferences(authFetch).then(setComplianceRefs).catch(console.error);
  }, []);

  // Reset to page 0 whenever the tab or filters change so the user never lands
  // on a page that doesn't exist for the new result set.
  useEffect(() => {
    setPage(0);
  }, [activeTab, filters, allStagesView]);

  // The filter half of the list request — everything the table is narrowed by,
  // but no paging. loadRisks adds offset/limit; the CSV export sends it as-is,
  // so for Compliance what is downloaded is exactly the set the filters select
  // (an assigner's file is further limited to their RISK_CREATE registers).
  const buildFilterParams = useCallback(
    (): ListRisksParams => ({
      statuses: getStatuses(),
      team_id: filters.teamId.length ? filters.teamId : undefined,
      level: filters.level.length ? filters.level : undefined,
      search: filters.search || undefined,
      risk_type: filters.riskType.length ? filters.riskType : undefined,
      treatment_strategy: filters.treatmentStrategy.length ? filters.treatmentStrategy : undefined,
      owner_id: filters.ownerId.length ? filters.ownerId : undefined,
      category_id: filters.categoryId.length ? filters.categoryId : undefined,
      customer_id: filters.customerId.length ? filters.customerId : undefined,
      environment: filters.environment.length ? filters.environment : undefined,
      platform_id: filters.platformId.length ? filters.platformId : undefined,
      submitted_from: filters.submittedFrom || undefined,
      submitted_to: filters.submittedTo || undefined,
      due_from: filters.dueFrom || undefined,
      due_to: filters.dueTo || undefined,
      due_overdue: filters.dueOverdueOnly || undefined,
      open_escalation: activeTabDef.openEscalationOnly || undefined,
    }),
    [filters, getStatuses, activeTabDef.openEscalationOnly],
  );

  // getStatuses() returns [] both when no Status filter is selected (no
  // restriction) and when the selected Status values are disjoint from the
  // current tab/approvedFilter scope (genuinely zero matches). The list and
  // export treat an empty array as "no filter" and omit the statuses param
  // entirely, which the backend then reads as "no restriction" — silently
  // returning risks from every workflow status instead of none. So the
  // disjoint case is short-circuited rather than sent to the server.
  const matchesNothing = buildFilterParams().statuses?.length === 0 && filters.status.length > 0;

  const loadRisks = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    if (matchesNothing) {
      setRisks([]);
      setTotal(0);
      setListError("");
      setLoading(false);
      return;
    }
    setLoading(true);
    setListError("");
    try {
      const result = await fetchRisks(authFetch, {
        ...buildFilterParams(),
        offset: page * rowsPerPage,
        limit: rowsPerPage,
      });
      if (seq !== loadSeqRef.current) return;
      setRisks(result.items ?? []);
      setTotal(result.total);
    } catch (e: unknown) {
      if (seq !== loadSeqRef.current) return;
      setListError(e instanceof Error ? e.message : "Failed to load risks.");
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [activeTab, buildFilterParams, matchesNothing, page, rowsPerPage]);

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  // Report Download: every risk the current tab and filters select, as CSV —
  // all pages, not just the one on screen. For a Risk Assigner the server
  // additionally limits it to risks raised in registers where they hold
  // RISK_CREATE.
  const handleExport = async () => {
    setExporting(true);
    setExportError("");
    try {
      const { blob, fileName } = await exportRisks(authFetch, buildFilterParams());
      downloadBlob(blob, fileName);
    } catch (e: unknown) {
      setExportError(e instanceof Error ? e.message : "Failed to download the report.");
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    loadRisks();
  }, [loadRisks]);

  // Action plans aren't embedded in RiskDetail — and steps aren't embedded in
  // the plan list either — so this is its own
  // fetch-then-fan-out, reused both on drawer open and after any action-plan
  // action so the drawer reflects the latest state without closing.
  const loadActionPlans = async (riskId: number) => {
    const plans = await fetchActionPlans(authFetch, riskId);
    const withSteps = await Promise.all(
      plans.map(async (plan) => ({
        ...plan,
        steps: await fetchActionPlanSteps(authFetch, riskId, plan.id),
      })),
    );
    setActionPlans(withSteps);
  };

  // The risk detail and its action plans are fetched independently (not
  // Promise.all'd together) so a failure in one doesn't hide the other — a
  // transient error fetching one plan's steps used to blank out the entire
  // drawer, discarding a risk detail that had already loaded fine.
  const [searchParams, setSearchParams] = useSearchParams();
  // syncUrl keeps ?riskId=N in the address bar while a drawer is open, so the
  // URL can be copied and shared; the deep-link effect passes false because
  // the param is already there.
  const openDrawer = async (id: number, syncUrl = true) => {
    if (syncUrl) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("riskId", String(id));
          return next;
        },
        { replace: true },
      );
    }
    setDrawerOpen(true);
    setDrawerDetail(null);
    setActionPlans([]);
    setEscalations([]);
    setHistory([]);
    setHistoryError("");
    setDrawerError("");
    setActionPlansError("");
    setDrawerLoading(true);
    try {
      const detail = await fetchRiskDetail(authFetch, id);
      setDrawerDetail(detail);
    } catch (e: unknown) {
      setDrawerError(e instanceof Error ? e.message : "Failed to load risk details.");
    } finally {
      setDrawerLoading(false);
    }
    try {
      await loadActionPlans(id);
    } catch (e: unknown) {
      setActionPlansError(e instanceof Error ? e.message : "Failed to load action plans.");
    }
    // Fetched separately and failure-tolerantly: a risk that has never been
    // escalated is the common case, and an error here should cost the banner,
    // not the drawer.
    try {
      setEscalations(await fetchEscalations(authFetch, id));
    } catch {
      setEscalations([]);
    }
    // Fetched independently of the detail for the same reason action plans are:
    // a history failure should cost the History tab, not the whole drawer.
    try {
      setHistory(await fetchRiskHistory(authFetch, id));
    } catch (e: unknown) {
      setHistoryError(e instanceof Error ? e.message : "Failed to load history.");
    }
  };

  const closeDrawer = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("riskId");
        return next;
      },
      { replace: true },
    );
    setDrawerOpen(false);
    setDrawerDetail(null);
    setActionPlans([]);
    setEscalations([]);
    setHistory([]);
    setHistoryError("");
    setDrawerError("");
    setActionPlansError("");
  };

  // Deep link to a single risk (?riskId=N): opens that risk's drawer on load.
  // The param stays in the URL while the drawer is open (openDrawer/closeDrawer
  // keep it in sync) so the address bar is always a shareable link to the risk.
  useEffect(() => {
    const riskId = searchParams.get("riskId");
    if (!riskId) return;
    const id = Number(riskId);
    if (Number.isSafeInteger(id) && id > 0) {
      openDrawer(id, false);
    } else {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete("riskId");
          return next;
        },
        { replace: true },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deep link from a dashboard chart click: level/team/treatment scope the
  // list to what the clicked bar/slice counted, using the same query params
  // fetchRisks already accepts. Two shapes:
  //   - view=all-stages: an "open" bar/slice — its count spans every
  //     approval stage, so this switches into the cross-tab view rather than
  //     picking one tab (see allStagesView / ALL_OPEN_STATUSES above).
  //   - tab=approved&approved=closed: a "closed" bar/slice — CLOSED is a
  //     single unambiguous status, so the existing Approved tab already
  //     shows exactly this population.
  // Applied once, then stripped, same as the riskId effect above.
  useEffect(() => {
    const view = searchParams.get("view");
    const tab = searchParams.get("tab");
    const approved = searchParams.get("approved");
    const level = searchParams.get("level");
    const team = searchParams.get("team");
    const treatment = searchParams.get("treatment");
    const category = searchParams.get("category");
    if (!view && !tab && !approved && !level && !team && !treatment && !category) return;

    // level/treatment come straight from the URL — a stale bookmark or typo
    // must not become a filter chip that silently matches nothing; dropping
    // an unrecognised value lands on the unfiltered list instead.
    const validLevel = level && (LEVEL_ORDER as readonly string[]).includes(level) ? level : null;
    const validTreatment =
      treatment && (TREATMENT_ORDER as readonly string[]).includes(treatment) ? treatment : null;

    setFilters({
      ...EMPTY_FILTERS,
      level: validLevel ? [validLevel] : [],
      // > 0 as well as an integer, matching the riskId check above: ids start
      // at 1, and RiskDashboard uses 0 for "all registers", so team=0 would
      // otherwise reach the API as a filter that matches nothing.
      // team and category take a comma-separated list: a Common Open Category
      // row spans several registers.
      teamId: parseIds(team),
      categoryId: parseIds(category),
      treatmentStrategy: validTreatment ? [validTreatment] : [],
    });
    if (view === "all-stages") {
      setAllStagesView(true);
    } else {
      setAllStagesView(false);
      setActiveTab("approved");
      setApprovedFilter(approved === "closed" || approved === "open" ? approved : "");
    }

    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        ["view", "tab", "approved", "level", "team", "treatment", "category"].forEach((k) => next.delete(k));
        return next;
      },
      { replace: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Returns to normal tab browsing from the cross-tab dashboard-filter view.
  const clearDashboardFilterView = () => {
    setAllStagesView(false);
    setFilters(EMPTY_FILTERS);
    setActiveTab("approved");
    setApprovedFilter("");
  };

  const runAction = async (fn: () => Promise<void>, successMsg: string) => {
    if (actionInFlight) return;
    setActionInFlight(true);
    setActionError("");
    setActionSuccess("");
    try {
      await fn();
      setActionSuccess(successMsg);
      closeDrawer();
      loadRisks();
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setActionInFlight(false);
    }
  };

  const drawerActions = {
    onOwnerApprove: () =>
      runAction(
        () => ownerApproveRisk(authFetch, drawerDetail!.id),
        "Owner approved.",
      ),

    onManagementApprove: () =>
      runAction(
        () => managementApproveRisk(authFetch, drawerDetail!.id),
        "Management approved. Risk moved to Pending Compliance Approval.",
      ),

    onApprove: () =>
      runAction(
        () => approveRisk(authFetch, drawerDetail!.id),
        "Risk approved. It has been moved to Approved Risks.",
      ),

    onReject: () => setRejectOpen(true),

    onComplete: () =>
      runAction(
        () => completeRisk(authFetch, drawerDetail!.id),
        "Risk submitted for completion approval by risk owner.",
      ),

    onResubmit: () =>
      runAction(
        () => resubmitRisk(authFetch, drawerDetail!.id),
        "Risk resubmitted and sent for owner approval.",
      ),

    onCloseRisk: () =>
      runAction(
        () => closeRisk(authFetch, drawerDetail!.id),
        "Risk closed successfully.",
      ),

    onEdit: () => setEditDetail(drawerDetail),
    onUpdateAssignees: () => setAssigneesDetail(drawerDetail),
    onAssess: () => setAssessOpen(true),
    onCancel: () => setCancelConfirmOpen(true),
    onAddActionPlan: () => setActionPlanOpen(true),
    onCommentEscalation: () => setEscalationCommentOpen(true),

    // Manual jump-the-queue trigger — same outcome as the daily job, just
    // immediate. Closes the drawer and reloads like any other
    // workflow-changing action, since the risk moves to the Overdue tab.
    onEscalate: () =>
      runAction(
        () => escalateRisk(authFetch, drawerDetail!.id).then(() => undefined),
        "Risk escalated.",
      ),
  };

  const handleCreateActionPlan = async (payload: ActionPlanPayload) => {
    if (!drawerDetail) return;
    // Plan and its steps are created in a single atomic backend call — a
    // failure rolls back both, so a retry can never orphan a stepless plan or
    // duplicate one.
    await createActionPlan(authFetch, drawerDetail.id, {
      description: payload.description,
      action_owner_id: payload.actionOwnerId,
      steps: payload.steps,
      ai_action_plan_suggestion: payload.aiActionPlanSuggestion
        ? {
            description: payload.aiActionPlanSuggestion.description,
            reason: payload.aiActionPlanSuggestion.reason,
            confidence: payload.aiActionPlanSuggestion.confidence,
            used: payload.aiActionPlanSuggestion.used,
          }
        : undefined,
    });
    await loadActionPlans(drawerDetail.id);
    setActionSuccess("Action plan added.");
  };

  // Commenting returns the risk to its assigner (ESCALATED → APPROVED),
  // so this closes the drawer and reloads like any other workflow-changing
  // action. The risk stays in the Overdue tab — the escalation is still open —
  // but its status has changed, so the list must refresh.
  //
  // Deliberately not routed through runAction: it swallows the error into
  // setActionError rather than rethrowing, so EscalationCommentDialog's own
  // await onConfirm(...) would always resolve — the dialog would close as if
  // the comment saved, discarding what the user typed, even on a 403. The
  // Comment button only checks whether an open escalation exists, not
  // identity (the server does that — only the Management Approver or the
  // frozen lead emails may comment, never the assigner or action owner
  // themselves), so this is not a rare edge case: they hit it every time.
  // handleRejectConfirm already gets this right below — mirror it.
  const handleEscalationComment = async (comment: string) => {
    if (!drawerDetail) return;
    const open = escalations.find((e) => e.status === "OPEN");
    if (!open) {
      throw new Error("This risk has no open escalation to comment on.");
    }
    await commentOnEscalation(authFetch, drawerDetail.id, open.id, comment);
    setActionSuccess("Comment submitted. The risk has been returned to its assigner.");
    closeDrawer();
    loadRisks();
  };

  // Step completion keeps the drawer open — the user very likely has more
  // steps to mark, or is about to click "Complete Action Plan" next.
  const handleCompleteStep = async (planId: number, stepId: number) => {
    if (!drawerDetail || actionInFlight) return;
    setActionInFlight(true);
    setActionError("");
    try {
      await completeActionStep(authFetch, drawerDetail.id, planId, stepId, new Date().toISOString().slice(0, 10));
      await loadActionPlans(drawerDetail.id);
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Unable to mark the step complete.");
    } finally {
      setActionInFlight(false);
    }
  };

  // Completing a MANAGEMENT plan reverts the risk to APPROVED
  // server-side, moving it out of the Overdue tab — so, unlike step
  // completion, this closes the drawer and reloads the list like any other
  // workflow-changing action.
  const handleCompletePlan = (planId: number) =>
    runAction(async () => {
      await completeActionPlan(authFetch, drawerDetail!.id, planId);
    }, "Action plan completed.");

  const handleRejectConfirm = async (comment: string) => {
    if (!drawerDetail) return;
    await rejectRisk(authFetch, drawerDetail.id, comment);
    setActionSuccess("Risk rejected and returned for revision.");
    closeDrawer();
    loadRisks();
  };

  const handleEditSave = async (payload: UpdateRiskPayload) => {
    if (!editDetail) return;
    const savedId = editDetail.id;
    const isPendingRevision = editDetail.workflow_status === "PENDING_REVISION";
    await updateRisk(authFetch, savedId, payload);
    setEditDetail(null);
    loadRisks();
    if (isPendingRevision) {
      openDrawer(savedId);
    } else {
      const willMove = editDetail.workflow_status === "APPROVED";
      setActionSuccess(
        willMove
          ? "Risk updated. It has been moved for Risk Owner Approval."
          : "Risk updated successfully.",
      );
      closeDrawer();
    }
  };

  // A correction never moves the workflow, so the risk stays where it is: reopen
  // the drawer on it to show the new names rather than closing it like Edit.
  const handleAssigneesSave = async (payload: UpdateAssigneesPayload) => {
    if (!assigneesDetail) return;
    const savedId = assigneesDetail.id;
    await updateRiskAssignees(authFetch, savedId, payload);
    setAssigneesDetail(null);
    setActionSuccess("Assignees updated.");
    loadRisks();
    openDrawer(savedId);
  };

  const handleAssessSubmit = async (payload: Parameters<typeof createAssessment>[2]) => {
    if (!drawerDetail) return;
    await createAssessment(authFetch, drawerDetail.id, payload);
    setActionSuccess("Assessment saved.");
    // The first reassessment of a quarter is what enables the review button.
    setReviewRefresh((n) => n + 1);
    setAssessOpen(false);
    openDrawer(drawerDetail.id);
    loadRisks();
  };

  const handleTabChange = (_: React.SyntheticEvent, val: TabKey) => {
    setActiveTab(val);
    // Filters carry across tabs. Only the tab-scoped ones are reset: Status
    // options differ per tab, and Risk Type has no column (so no way to see or
    // clear it) on tabs that hide it — leaving either set would silently blank
    // or narrow the new tab.
    const nextTabShowsRiskType = TABS.find((t) => t.key === val)?.showRiskType ?? false;
    setFilters((prev) => ({
      ...prev,
      status: [],
      riskType: nextTabShowsRiskType ? prev.riskType : [],
    }));
    setApprovedFilter("");
    setAllStagesView(false);
  };

  const showStatusCol = activeTab === "approved" || activeTab === "overdue" || allStagesView;
  const showRiskTypeCol = activeTabDef.showRiskType || allStagesView;
  const templateColumns = viewTemplate === "MANAGED_SERVICES" ? 2 : viewTemplate === "AGGREGATED" ? 1 : 0;
  const colSpan = 8 + (showStatusCol ? 1 : 0) + (showRiskTypeCol ? 1 : 0) + templateColumns;

  // Human-readable summary of the applied dashboard filter, e.g.
  // "Medium · To be Remediated · Asgardeo".
  const dashboardFilterSummary = [
    filters.level[0] && (LEVEL_LABELS[filters.level[0]] ?? filters.level[0]),
    filters.treatmentStrategy[0] && (TREATMENT_LABELS[filters.treatmentStrategy[0]] ?? filters.treatmentStrategy[0]),
    filters.teamId.length > 0 &&
      filters.teamId.map((id) => sourceTeams.find((t) => t.id === id)?.name).filter(Boolean).join(", "),
    filters.categoryId.length > 0 &&
      filters.categoryId.map((id) => riskCategories.find((c) => c.id === id)?.name).filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Box sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="flex-start"
        flexWrap="wrap"
        gap={2}
        sx={{ mb: 3 }}
      >
        <Typography variant="h4" fontWeight={700}>
          Risk Registers
        </Typography>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <ReviewCompletionButton onCompleted={setActionSuccess} refreshSignal={reviewRefresh} />
          {canBulkImport && (
            <Button variant="outlined" size="small" startIcon={<Upload size={16} />} onClick={() => setImportOpen(true)}>
              Import risks
            </Button>
          )}
          {canExport && (
            <Tooltip
              title={
                exportIsAssignerScoped
                  ? "Includes only risks raised in the registers you assign for"
                  : ""
              }
            >
              <span>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={exporting ? <CircularProgress size={14} /> : <Download size={16} />}
                  disabled={exporting || loading || matchesNothing || total === 0}
                  onClick={() => void handleExport()}
                >
                  Report Download
                </Button>
              </span>
            </Tooltip>
          )}
        </Stack>
      </Stack>
      {canBulkImport && (
        <BulkImportDialog open={importOpen} onClose={() => setImportOpen(false)} onImported={loadRisks} />
      )}
      {exportError && (
        <Alert severity="error" onClose={() => setExportError("")} sx={{ mb: 2 }}>
          {exportError}
        </Alert>
      )}

      {allStagesView ? (
        <Paper
          variant="outlined"
          sx={{
            px: 2,
            py: 1.5,
            mb: 3,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 1,
            ...darkCardSx,
          }}
        >
          <Typography variant="body2">
            <Search size={14} style={{ verticalAlign: "text-bottom", marginRight: 6 }} />
            <strong>Showing:</strong> {dashboardFilterSummary || "risks matching the dashboard filter"} · all stages
          </Typography>
          <Button size="small" onClick={clearDashboardFilterView}>
            Clear filter
          </Button>
        </Paper>
      ) : (
        <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 3 }}>
          <Tabs value={activeTab} onChange={handleTabChange}>
            {TABS.map((tab) => (
              <Tab key={tab.key} label={tab.label} value={tab.key} />
            ))}
          </Tabs>
        </Box>
      )}

      {filters.categoryId.length > 0 && (
        <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 2 }}>
          <Typography variant="body2" color="text.secondary">
            Risk Category:
          </Typography>
          <Chip
            size="small"
            label={
              filters.categoryId.map((id) => riskCategories.find((c) => c.id === id)?.name ?? `#${id}`).join(", ")
            }
            onDelete={() => setFilters({ ...filters, categoryId: [] })}
          />
        </Stack>
      )}

      <Paper variant="outlined" sx={{ p: 2, mb: 2, ...darkCardSx }}>
        <FilterBar
          filters={filters}
          teams={sourceTeams}
          showApprovedFilter={activeTab === "approved" && !allStagesView}
          approvedFilter={approvedFilter}
          onApprovedFilterChange={setApprovedFilter}
          showRiskTypeFilter={activeTabDef.showRiskType || allStagesView}
          onChange={setFilters}
          onRefresh={() => {
            loadRisks();
            setReviewRefresh((n) => n + 1);
          }}
        />
      </Paper>

      {actionError && (
        <Alert severity="error" onClose={() => setActionError("")} sx={{ mb: 2 }}>
          {actionError}
        </Alert>
      )}
      {actionSuccess && (
        <Alert severity="success" onClose={() => setActionSuccess("")} sx={{ mb: 2 }}>
          {actionSuccess}
        </Alert>
      )}

      <Paper variant="outlined" sx={darkCardSx}>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 700 }}>Risk Code</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>Title</TableCell>
                <TableCell sx={{ fontWeight: 700 }}>
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    Register
                    <ColumnFilter
                      label="Register"
                      options={registerOptions}
                      selected={filters.teamId.map(String)}
                      onChange={(v) => setColumnFilter("teamId", v.map(Number))}
                      searchable
                    />
                  </Box>
                </TableCell>
                {viewTemplate === "MANAGED_SERVICES" && (
                  <>
                    <TableCell sx={{ fontWeight: 700 }}>
                      <Box sx={{ display: "flex", alignItems: "center" }}>
                        Customer
                        <ColumnFilter
                          label="Customer"
                          options={customerFilterOptions.map((c) => ({ label: c.name, value: String(c.id) }))}
                          selected={filters.customerId.map(String)}
                          onChange={(v) => setColumnFilter("customerId", v.map(Number))}
                          searchable
                        />
                      </Box>
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>
                      <Box sx={{ display: "flex", alignItems: "center" }}>
                        Environment
                        <ColumnFilter
                          label="Environment"
                          options={ENVIRONMENTS.map((e) => ({ label: e.label, value: e.value }))}
                          selected={filters.environment}
                          onChange={(v) => setColumnFilter("environment", v as RiskEnvironment[])}
                        />
                      </Box>
                    </TableCell>
                  </>
                )}
                {viewTemplate === "AGGREGATED" && (
                  <TableCell sx={{ fontWeight: 700 }}>
                    <Box sx={{ display: "flex", alignItems: "center" }}>
                      Platform
                      <ColumnFilter
                        label="Platform"
                        options={platformFilterOptions.map((p) => ({ label: p.name, value: String(p.id) }))}
                        selected={filters.platformId.map(String)}
                        onChange={(v) => setColumnFilter("platformId", v.map(Number))}
                        searchable
                      />
                    </Box>
                  </TableCell>
                )}
                <TableCell sx={{ fontWeight: 700 }}>
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    Residual Level
                    <ColumnFilter
                      label="Residual Level"
                      options={levelOptions}
                      selected={filters.level}
                      onChange={(v) => setColumnFilter("level", v)}
                    />
                  </Box>
                </TableCell>
                <TableCell sx={{ fontWeight: 700 }}>
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    Owner
                    <ColumnFilter
                      label="Owner"
                      options={ownerOptions}
                      selected={filters.ownerId.map(String)}
                      onChange={(v) => setColumnFilter("ownerId", v.map(Number))}
                      searchable
                    />
                  </Box>
                </TableCell>
                <TableCell sx={{ fontWeight: 700 }}>
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    Submitted
                    <DateRangeFilter
                      label="Submitted"
                      from={filters.submittedFrom}
                      to={filters.submittedTo}
                      onChange={(from, to) => setFilters((prev) => ({ ...prev, submittedFrom: from, submittedTo: to }))}
                    />
                  </Box>
                </TableCell>
                {showStatusCol && (
                  <TableCell sx={{ fontWeight: 700 }}>
                    <Box sx={{ display: "flex", alignItems: "center" }}>
                      Status
                      <ColumnFilter
                        label="Status"
                        options={statusColumnOptions}
                        selected={filters.status}
                        onChange={(v) => setColumnFilter("status", v)}
                      />
                    </Box>
                  </TableCell>
                )}
                {showRiskTypeCol && (
                  <TableCell sx={{ fontWeight: 700 }}>
                    <Box sx={{ display: "flex", alignItems: "center" }}>
                      Risk Type
                      <ColumnFilter
                        label="Risk Type"
                        options={riskTypeOptions}
                        selected={filters.riskType}
                        onChange={(v) => setColumnFilter("riskType", v)}
                      />
                    </Box>
                  </TableCell>
                )}
                <TableCell sx={{ fontWeight: 700 }}>
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    Due
                    <DateRangeFilter
                      label="Due"
                      from={filters.dueFrom}
                      to={filters.dueTo}
                      onChange={(from, to) => setFilters((prev) => ({ ...prev, dueFrom: from, dueTo: to }))}
                      overdueOnly={filters.dueOverdueOnly}
                      onOverdueOnlyChange={(v) => setColumnFilter("dueOverdueOnly", v)}
                    />
                  </Box>
                </TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={colSpan} align="center" sx={{ py: 6 }}>
                    <CircularProgress size={28} />
                  </TableCell>
                </TableRow>
              ) : listError ? (
                <TableRow>
                  <TableCell colSpan={colSpan} align="center" sx={{ py: 4 }}>
                    <Typography color="error">{listError}</Typography>
                  </TableCell>
                </TableRow>
              ) : risks.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={colSpan} align="center" sx={{ py: 6 }}>
                    <Typography color="text.secondary">No risks found.</Typography>
                  </TableCell>
                </TableRow>
              ) : (
                risks.map((risk) => (
                  <TableRow
                    key={risk.id}
                    hover
                    sx={{ cursor: "pointer" }}
                    onClick={() => openDrawer(risk.id)}
                  >
                    <TableCell>
                      {/* A real anchor so the risk can be copied via right-click →
                          Copy link, or opened in a new tab; a plain click still
                          opens the drawer in place. */}
                      <Link
                        href={`/security/risk/registers?riskId=${risk.id}`}
                        variant="body2"
                        fontWeight={600}
                        underline="hover"
                        onClick={(e) => {
                          // Never let the click reach the row, which would also open
                          // the drawer here while the browser opens the new tab.
                          e.stopPropagation();
                          if (!isPlainLeftClick(e)) return;
                          e.preventDefault();
                          openDrawer(risk.id);
                        }}
                      >
                        {risk.risk_code}
                      </Link>
                    </TableCell>
                    <TableCell sx={{ maxWidth: 220 }}>
                      <Typography
                        variant="body2"
                        sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                      >
                        {risk.risk_title}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{risk.source_register_name}</Typography>
                    </TableCell>
                    {viewTemplate === "MANAGED_SERVICES" && (
                      <>
                        <TableCell>
                          <Typography variant="body2">{risk.customer_name || "—"}</Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">
                            {risk.environments.length > 0
                              ? risk.environments.map((e) => ENVIRONMENTS.find((o) => o.value === e)?.label ?? e).join(", ")
                              : "—"}
                          </Typography>
                        </TableCell>
                      </>
                    )}
                    {viewTemplate === "AGGREGATED" && (
                      <TableCell>
                        <Typography variant="body2">
                          {risk.platform_names.length > 0 ? risk.platform_names.join(", ") : "—"}
                        </Typography>
                      </TableCell>
                    )}
                    <TableCell>
                      <LevelChip level={risk.risk_level} color={risk.risk_level_color} />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{risk.owner_name || "—"}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{formatDate(risk.created_at)}</Typography>
                    </TableCell>
                    {showStatusCol && (
                      <TableCell>
                        <OutlinedStatusChip status={risk.workflow_status} activeTab={allStagesView ? undefined : activeTab} />
                      </TableCell>
                    )}
                    {showRiskTypeCol && (
                      <TableCell>
                        <RiskTypeChip riskType={risk.risk_type} workflowStatus={risk.workflow_status} rejectionStage={risk.rejection_stage} />
                      </TableCell>
                    )}
                    <TableCell>
                      {/* Nothing is "due" on a closed risk — showing an ever-growing
                          "Overdue Nd" against today's date would be misleading.
                          "—" matches calcDue's own no-date fallback. */}
                      {risk.workflow_status === "CLOSED" ? (
                        <Typography variant="body2" fontWeight={600} color="text.secondary">
                          —
                        </Typography>
                      ) : (
                        (() => {
                          const due = calcDue(risk.implementation_date);
                          return (
                            <Typography variant="body2" fontWeight={600} sx={{ color: due.color }}>
                              {due.label}
                            </Typography>
                          );
                        })()
                      )}
                    </TableCell>
                    <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                      <Tooltip title="View Details">
                        <IconButton size="small" aria-label={`View details for ${risk.risk_code}`} onClick={() => openDrawer(risk.id)}>
                          <Eye size={16} />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={total}
          page={page}
          rowsPerPage={rowsPerPage}
          rowsPerPageOptions={[25, 50, 100]}
          onPageChange={(_, newPage) => setPage(newPage)}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
        />
      </Paper>

      <RiskDetailDrawer
        open={drawerOpen}
        detail={drawerDetail}
        loading={drawerLoading}
        error={drawerError}
        actionsDisabled={actionInFlight}
        onClose={closeDrawer}
        actionPlans={actionPlans}
        actionPlansError={actionPlansError}
        escalations={escalations}
        history={history}
        historyError={historyError}
        currentUserId={currentUserId}
        userNames={userNames}
        onCompleteStep={handleCompleteStep}
        onCompletePlan={handleCompletePlan}
        {...drawerActions}
      />

      {drawerDetail && (
        <ActionPlanDialog
          open={actionPlanOpen}
          onClose={() => setActionPlanOpen(false)}
          onConfirm={handleCreateActionPlan}
          riskDetail={drawerDetail}
        />
      )}

      <EscalationCommentDialog
        open={escalationCommentOpen}
        riskCode={drawerDetail?.risk_code ?? ""}
        onClose={() => setEscalationCommentOpen(false)}
        onConfirm={handleEscalationComment}
      />

      <RejectDialog
        open={rejectOpen}
        title="Reject Risk"
        description="Provide a rejection reason. The risk will be returned for revision."
        onClose={() => setRejectOpen(false)}
        onConfirm={handleRejectConfirm}
      />

      {drawerDetail && (
        <ReassessmentDialog
          open={assessOpen}
          riskCode={drawerDetail.risk_code}
          detail={drawerDetail}
          users={users}
          canEditRiskDetails={
            riskRoles(
              drawerDetail,
              currentUserId,
              drawerDetail.effective_privileges.includes(RiskPrivilege.ComplianceApproveRisk),
            ).isRiskAssigner
          }
          isRiskAssigner={drawerDetail.assigner_id === currentUserId}
          riskScores={riskScores}
          previousScore={drawerDetail.effective_score ?? drawerDetail.gross_score}
          previousIsInitial={!drawerDetail.assessments.some((a) => !a.is_initial)}
          onClose={() => setAssessOpen(false)}
          onSubmit={handleAssessSubmit}
        />
      )}

      {editDetail && (() => {
        const isFullMode =
          editDetail.owner_first_approved_at === null &&
          (editDetail.workflow_status === "PENDING_RISK_OWNER_APPROVAL" ||
           editDetail.workflow_status === "PENDING_REVISION");
        return (
          <EditRiskDialog
            open
            detail={editDetail}
            mode={isFullMode ? "full" : "restricted"}
            assignmentTeams={assignmentTeams}
            users={isFullMode ? users : undefined}
            riskScores={isFullMode ? riskScores : undefined}
            complianceRefs={isFullMode ? complianceRefs : undefined}
            onClose={() => setEditDetail(null)}
            onSave={handleEditSave}
          />
        );
      })()}

      {assigneesDetail && (
        <UpdateAssigneesDialog
          open
          detail={assigneesDetail}
          assignmentTeams={assignmentTeams}
          users={users}
          onClose={() => setAssigneesDetail(null)}
          onSave={handleAssigneesSave}
        />
      )}

      <Dialog open={cancelConfirmOpen} onClose={() => setCancelConfirmOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Cancel Risk</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Are you sure you want to cancel this risk? It will be removed from the pending queue and cannot be resubmitted.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCancelConfirmOpen(false)} color="inherit">
            Go Back
          </Button>
          <Button
            color="error"
            variant="contained"
            disabled={actionInFlight}
            onClick={() => {
              setCancelConfirmOpen(false);
              runAction(
                () => cancelRisk(authFetch, drawerDetail!.id),
                "Risk cancelled successfully.",
              );
            }}
          >
            Cancel Risk
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
