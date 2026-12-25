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

// Master Data → Onboarding Emails: the email each new joiner gets, for each
// country and employment type, and the pairs new joiners are waiting on that
// have none yet. Admin only.

import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router";
import {
  Box,
  Button,
  Card,
  Link,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { PlusIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import PeopleOpsShell from "../components/PeopleOpsShell";
import { useOnboardingEmailTemplateChoices, useOnboardingEmailTemplates } from "../api/useOnboardingEmailTemplates";
import { countryLabel } from "../masterdata/countryLabel";
import { dayLabel } from "../onboarding/onboardingEmail";
import NewTemplateDialog, { ONBOARDING_EMAILS_PATH } from "../masterdata/NewTemplateDialog";

type DialogState = { countryCode: string; employmentType: string } | "blank" | null;

export default function OnboardingEmailTemplatesPage() {
  return (
    <PeopleOpsShell
      title="Onboarding Emails"
      subtitle="The email each new joiner gets, for each country and employment type."
    >
      <OnboardingEmailTemplates />
    </PeopleOpsShell>
  );
}

const joiners = (n: number) => `${n} new ${n === 1 ? "joiner" : "joiners"}`;

function OnboardingEmailTemplates() {
  const templates = useOnboardingEmailTemplates();
  const choices = useOnboardingEmailTemplateChoices();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<DialogState>(null);

  const rows = templates.data ?? [];
  const failed = templates.isError ? templates : choices.isError ? choices : null;
  const missing = choices.data?.missing ?? [];
  const unplaced = choices.data?.unplaced ?? 0;

  return (
    <>
      {failed && (
        <ErrorNotice error={failed.error} onRetry={() => void failed.refetch()} sx={{ mb: 1.5 }}>
          Couldn&apos;t load the onboarding emails.
        </ErrorNotice>
      )}

      {choices.data && (
        <Card variant="outlined" sx={{ mb: 2, p: 2 }}>
          <Typography sx={{ fontWeight: 700, fontSize: 14, mb: 1 }}>Waiting on a template</Typography>
          {missing.map((m) => (
            <Box
              key={`${m.countryCode}/${m.employmentType}`}
              sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, py: 0.5 }}
            >
              <Typography>
                {countryLabel(m.countryCode, choices.data?.countries)} · {m.employmentType} — {joiners(m.waiting)} waiting
              </Typography>
              <Tooltip title={m.hasLocation ? "" : `${m.countryCode} isn't a hiring location in the People App yet.`}>
                <span>
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={!m.hasLocation}
                    onClick={() => setDialog({ countryCode: m.countryCode, employmentType: m.employmentType })}
                  >
                    Create
                  </Button>
                </span>
              </Tooltip>
            </Box>
          ))}
          {unplaced > 0 && (
            <Typography color="text.secondary" sx={{ py: 0.5 }}>
              {joiners(unplaced)} {unplaced === 1 ? "has" : "have"} no country or employment type in the ATS
            </Typography>
          )}
          {missing.length === 0 && unplaced === 0 && (
            <Typography color="text.secondary">Every new joiner has an onboarding email template.</Typography>
          )}
        </Card>
      )}

      <Card variant="outlined" sx={{ overflow: "hidden" }}>
        <Box sx={{ display: "flex", justifyContent: "flex-end", p: 1.5, borderBottom: 1, borderColor: "divider" }}>
          <Button
            variant="contained"
            size="small"
            startIcon={<PlusIcon size={16} />}
            disabled={!choices.data}
            onClick={() => setDialog("blank")}
          >
            New template
          </Button>
        </Box>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Country</TableCell>
                <TableCell>Employment type</TableCell>
                <TableCell>Subject</TableCell>
                <TableCell>Recruiter</TableCell>
                <TableCell align="right">Files</TableCell>
                <TableCell>Updated</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {templates.isPending ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Skeleton />
                  </TableCell>
                </TableRow>
              ) : templates.isError ? null : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} align="center" sx={{ color: "text.secondary", py: 4 }}>
                    No onboarding email templates yet.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((t) => (
                  <TableRow
                    key={t.id}
                    hover
                    sx={{ cursor: "pointer" }}
                    onClick={() => void navigate(`${ONBOARDING_EMAILS_PATH}/${t.id}`)}
                  >
                    <TableCell>{countryLabel(t.countryCode, choices.data?.countries)}</TableCell>
                    <TableCell>{t.employmentType}</TableCell>
                    <TableCell>
                      {/* A real link, so the row opens by keyboard and in a new tab too. */}
                      <Link
                        component={RouterLink}
                        to={`${ONBOARDING_EMAILS_PATH}/${t.id}`}
                        underline="hover"
                        color="inherit"
                        onClick={(e: React.MouseEvent) => e.stopPropagation()}
                      >
                        {t.subject}
                      </Link>
                    </TableCell>
                    <TableCell>{t.recruiter || "—"}</TableCell>
                    <TableCell align="right">{t.fileCount}</TableCell>
                    <TableCell>
                      {dayLabel(t.updatedOn)} · {t.updatedBy}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {dialog && choices.data && (
        <NewTemplateDialog
          open
          initial={dialog === "blank" ? null : dialog}
          choices={choices.data}
          templates={rows}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}
