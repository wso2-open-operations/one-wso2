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
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.

import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CircularProgress,
  DataGrid,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { useQueryClient } from "@tanstack/react-query";
import { PlusIcon, SearchIcon } from "@wso2/oxygen-ui-icons-react";
import ExistingRepoAccessForm from "../access-request/ExistingRepoAccessForm";
import NewRepositoryForm from "../new-repository/NewRepositoryForm";
import { dialogBackdropSx, dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import { describeError } from "@api/errors";
import { INFRA_EYEBROW } from "@constants/infraApps";
import InfraShell from "../components/InfraShell";
import { useInfraGate } from "../api/useInfraGate";
import { useInfraUserInfo } from "../api/useInfraUserInfo";
import { useMyAccessRequests, useMyCreationRequests } from "../api/useInfraRequests";
import type { InfraAccessRequest, InfraRepositoryRequest } from "../api/infraTypes";
import CreationRequestDialog, { formatRequestDateTime } from "../my-requests/CreationRequestDialog";
import {
  CountChip,
  RequestRowActions,
  StateChip,
} from "../my-requests/requestTableUi";
import { visitRepository } from "../my-requests/requestTableUtils";
import { primaryBtnSx } from "../components/infraUi";
import { PERMISSION_LABELS } from "../access-request/accessRequestStep";

const PAGE_SIZE = 10;

export default function InfraMyRequestsPage() {
  const gate = useInfraGate();

  return (
    <InfraShell
      eyebrow={INFRA_EYEBROW.github}
      title="My Requests"
      subtitle="View, edit and resubmit your pending requests, and track their decisions."
    >
      {gate.isEmployee ? (
        <CreationTab />
      ) : (
        <Alert severity="warning">Only employees can view their requests.</Alert>
      )}
    </InfraShell>
  );
}

/** Shared paper and backdrop styling for the create and edit request dialogs. */
const REQUEST_DIALOG_SLOT_PROPS = {
  paper: { sx: dialogPaperSx },
  backdrop: { sx: dialogBackdropSx },
};

function CreationTab() {
  const queryClient = useQueryClient();
  const userInfo = useInfraUserInfo();
  const email = userInfo.data?.workEmail ?? "";
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  const [searchInput, setSearchInput] = useState("");
  const [repoName, setRepoName] = useState("");
  const [viewing, setViewing] = useState<InfraRepositoryRequest | null>(null);
  const [editing, setEditing] = useState<InfraRepositoryRequest | null>(null);
  const [creating, setCreating] = useState(false);
  const [requestingAccess, setRequestingAccess] = useState(false);
  const refreshRequests = () => {
    void queryClient.invalidateQueries({ queryKey: ["infra-my-creation-requests"] });
    void queryClient.invalidateQueries({ queryKey: ["infra-my-access-requests"] });
  };
  const requests = useMyCreationRequests(email, { limit: pageSize, offset: page * pageSize, repoName });
  const accessRequests = useMyAccessRequests();

  const applySearch = () => {
    setPage(0);
    setRepoName(searchInput.trim());
  };

  const rows = requests.data?.repositoryRequests ?? [];
  const columns = useMemo<DataGrid.GridColDef<InfraRepositoryRequest>[]>(
    () => [
      { field: "id", headerName: "Id", width: 70 },
      { field: "repoName", headerName: "Repository Name", flex: 1.4, minWidth: 160 },
      { field: "organizationName", headerName: "GitHub Organization", flex: 1, minWidth: 140 },
      { field: "repoType", headerName: "Visibility", width: 110 },
      { field: "requirement", headerName: "Requirement", flex: 1.4, minWidth: 160 },
      {
        field: "timestamp",
        headerName: "Created On",
        width: 170,
        valueFormatter: (value) => formatRequestDateTime(value as string),
      },
      {
        field: "updatedAt",
        headerName: "Updated On",
        width: 170,
        valueFormatter: (value) => formatRequestDateTime(value as string | null),
      },
      {
        field: "state",
        headerName: "Decision",
        width: 120,
        renderCell: (params) => <StateChip state={params.row.state} />,
      },
      {
        field: "actions",
        headerName: "Actions",
        width: 130,
        sortable: false,
        filterable: false,
        renderCell: (params) => (
          <RequestRowActions
            onView={() => setViewing(params.row)}
            onEdit={params.row.state === "Pending" ? () => setEditing(params.row) : undefined}
            onVisit={
              params.row.state === "Approved"
                ? () => visitRepository(params.row.organizationName, params.row.repoName)
                : undefined
            }
          />
        ),
      },
    ],
    [],
  );

  const accessRows = accessRequests.data ?? [];
  const accessColumns = useMemo<DataGrid.GridColDef<InfraAccessRequest>[]>(
    () => [
      { field: "id", headerName: "Id", width: 70 },
      { field: "repoName", headerName: "Repository Name", flex: 1.4, minWidth: 160 },
      { field: "orgName", headerName: "GitHub Organization", flex: 1, minWidth: 140 },
      {
        field: "permission",
        headerName: "Permission",
        width: 110,
        valueFormatter: (value) =>
          PERMISSION_LABELS[value as InfraAccessRequest["permission"]] ?? String(value),
      },
      {
        field: "timestamp",
        headerName: "Created On",
        width: 170,
        valueFormatter: (value) => formatRequestDateTime(value as string),
      },
      {
        field: "updatedAt",
        headerName: "Updated On",
        width: 170,
        valueFormatter: (value) => formatRequestDateTime(value as string | null),
      },
      {
        field: "state",
        headerName: "Decision",
        width: 120,
        renderCell: (params) => <StateChip state={params.row.state} />,
      },
      {
        field: "actions",
        headerName: "Actions",
        width: 90,
        sortable: false,
        filterable: false,
        renderCell: (params) => (
          <RequestRowActions
            onVisit={
              params.row.state === "Approved"
                ? () => visitRepository(params.row.orgName, params.row.repoName)
                : undefined
            }
          />
        ),
      },
    ],
    [],
  );

  if (userInfo.isLoading) return <CircularProgress size={24} />;
  if (userInfo.isError) return <Alert severity="error">{describeError(userInfo.error)}</Alert>;

  const counts = requests.data;

  return (
    <Stack spacing={1.5}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: "100%" }}>
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", alignItems: "center" }}>
          <CountChip label="Total" count={counts?.totalCount ?? 0} color="info" />
          <CountChip label="Pending" count={counts?.pendingCount ?? 0} color="warning" />
          <CountChip label="Approved" count={counts?.approvedCount ?? 0} color="success" />
          <CountChip label="Rejected" count={counts?.rejectedCount ?? 0} color="error" />
        </Stack>
        <Stack spacing={1} sx={{ ml: "auto", flexShrink: 0, alignItems: "flex-end" }}>
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<PlusIcon size={14} />}
              sx={primaryBtnSx}
              onClick={() => setCreating(true)}
            >
              New Repo
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<PlusIcon size={14} />}
              sx={primaryBtnSx}
              onClick={() => setRequestingAccess(true)}
            >
              Access Repo
            </Button>
          </Stack>
          <TextField
            size="small"
            label="Search by Repository Name"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") applySearch();
            }}
            sx={{ width: 320 }}
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton aria-label="Search" onClick={applySearch} edge="end">
                      <SearchIcon size={16} />
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
        </Stack>
      </Box>
      {requests.isError && <Alert severity="error">{describeError(requests.error)}</Alert>}
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
        New repository requests
      </Typography>
      <Card variant="outlined">
        <DataGrid.DataGrid
          rows={rows}
          columns={columns}
          getRowId={(row) => row.id}
          loading={requests.isFetching}
          rowCount={counts?.totalCount ?? 0}
          paginationMode="server"
          paginationModel={{ page, pageSize }}
          onPaginationModelChange={(model) => {
            setPage(model.page);
            setPageSize(model.pageSize);
          }}
          pageSizeOptions={[10, 25, 50]}
          disableRowSelectionOnClick
          rowHeight={47}
          sx={{ border: "none", height: 560 }}
        />
      </Card>
      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
        Repository access requests
      </Typography>
      {accessRequests.isError && (
        <Alert severity="error">{describeError(accessRequests.error)}</Alert>
      )}
      <Card variant="outlined">
        <DataGrid.DataGrid
          rows={accessRows}
          columns={accessColumns}
          getRowId={(row) => row.id}
          loading={accessRequests.isFetching}
          disableRowSelectionOnClick
          rowHeight={47}
          hideFooter={accessRows.length <= 10}
          sx={{ border: "none", height: 360 }}
        />
      </Card>
      {viewing && <CreationRequestDialog request={viewing} onClose={() => setViewing(null)} />}
      {creating && (
        <Dialog
          open
          onClose={() => setCreating(false)}
          maxWidth="lg"
          fullWidth
          slotProps={REQUEST_DIALOG_SLOT_PROPS}
        >
          <DialogTitle sx={{ fontSize: 17, fontWeight: 700 }}>New Repository</DialogTitle>
          <DialogContent dividers>
            <NewRepositoryForm
              onSaved={() => {
                setCreating(false);
                refreshRequests();
              }}
            />
          </DialogContent>
        </Dialog>
      )}
      {requestingAccess && (
        <Dialog
          open
          onClose={() => setRequestingAccess(false)}
          maxWidth="lg"
          fullWidth
          slotProps={REQUEST_DIALOG_SLOT_PROPS}
        >
          <DialogTitle sx={{ fontSize: 17, fontWeight: 700 }}>
            Request access to an existing repository
          </DialogTitle>
          <DialogContent dividers>
            <ExistingRepoAccessForm
              onSaved={() => {
                setRequestingAccess(false);
                refreshRequests();
              }}
            />
          </DialogContent>
        </Dialog>
      )}
      {editing && (
        <Dialog
          open
          onClose={() => setEditing(null)}
          fullWidth
          maxWidth="lg"
          slotProps={REQUEST_DIALOG_SLOT_PROPS}
        >
          <DialogTitle sx={{ fontSize: 17, fontWeight: 700 }}>Edit Repository Request</DialogTitle>
          <DialogContent dividers>
            <NewRepositoryForm
              key={editing.id}
              request={editing}
              onSaved={() => {
                setEditing(null);
                refreshRequests();
              }}
            />
          </DialogContent>
        </Dialog>
      )}
    </Stack>
  );
}
