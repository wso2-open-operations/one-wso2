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

// Onboarding's last step: everything that will be created, by name, before
// it is. Also what the People App's review left out — a fixed-term contract's
// Employee ID, the relocation link and the internship's length.

import { Box, Card, Typography } from "@wso2/oxygen-ui";
import { formatProfileDate } from "@features/my/api/derive";
import FieldGrid, { type FieldDef } from "@features/my/components/FieldGrid";
import { employmentKind } from "../employees/generalInfo";
import type { GeneralEditorData } from "../employees/useGeneralEditorData";
import type { JobDraft, PersonalDraft } from "./onboarding";

const DASH = "—";
const show = (value: string | null | undefined) => (value && value.trim() ? value.trim() : DASH);
const day = (value: string) => formatProfileDate(value, DASH);

export default function ReviewStep({
  personal,
  job,
  internshipMonths,
  data,
}: {
  personal: PersonalDraft;
  job: JobDraft;
  internshipMonths: number;
  data: GeneralEditorData;
}) {
  const kind = employmentKind(data.nameOfEmploymentType(job.employmentTypeId));
  const name = (field: Parameters<GeneralEditorData["names"]["of"]>[0], id: number) =>
    id > 0 ? (data.names.of(field, id) ?? DASH) : DASH;
  const careerFunction = data.options.careerFunctions.find((c) => c.id === job.careerFunctionId)?.label;
  const linked = data.priorEmployments.find((r) => r.id === job.continuousServiceRecord);

  const personalFields: FieldDef[] = [
    { label: "Title", value: show(personal.title) },
    { label: "First name", value: show(personal.firstName) },
    { label: "Last name", value: show(personal.lastName) },
    { label: "NIC/Passport", value: show(personal.nicOrPassport) },
    { label: "Full name", value: show(personal.fullName), span: 2 },
    { label: "Date of birth", value: day(personal.dob) },
    { label: "Gender", value: show(personal.gender) },
    { label: "Nationality", value: show(personal.nationality) },
    { label: "Personal email", value: show(personal.personalEmail) },
    { label: "Personal phone", value: show(personal.personalPhone) },
    { label: "Resident number", value: show(personal.residentNumber) },
    { label: "Address line 1", value: show(personal.addressLine1), span: 2 },
    { label: "Address line 2", value: show(personal.addressLine2), span: 2 },
    { label: "City", value: show(personal.city) },
    { label: "State / province", value: show(personal.stateOrProvince) },
    { label: "Postal code", value: show(personal.postalCode) },
    { label: "Country", value: show(personal.country) },
  ];

  const jobFields: FieldDef[] = [
    // A joiner may not have their account yet.
    { label: "Work email", value: job.workEmail.trim() || "Not created yet — added later" },
    { label: "EPF", value: show(job.epf) },
    { label: "Employment type", value: name("employmentTypeId", job.employmentTypeId) },
    ...(kind.isFixedTerm ? [{ label: "Employee ID", value: show(job.employeeId) }] : []),
    { label: "Start date", value: day(job.startDate) },
    { label: "Probation end date", value: day(job.probationEndDate) },
    ...(kind.isInternship && internshipMonths ? [{ label: "Internship duration", value: `${internshipMonths} months` }] : []),
    ...(kind.hasAgreementEndDate ? [{ label: "Agreement end date", value: day(job.agreementEndDate) }] : []),
    ...(linked
      ? [{ label: "Relocation", value: `Continues ${linked.employeeId} (started ${formatProfileDate(linked.startDate)})`, span: 2 as const }]
      : []),
    { label: "Company", value: name("companyId", job.companyId) },
    { label: "Office", value: name("officeId", job.officeId) },
    { label: "Work location", value: show(job.workLocation) },
    { label: "Product group", value: name("businessUnitId", job.businessUnitId) },
    { label: "Team", value: name("teamId", job.teamId) },
    { label: "Sub team", value: name("subTeamId", job.subTeamId) },
    { label: "Unit", value: name("unitId", job.unitId) },
    { label: "Career function", value: show(careerFunction) },
    { label: "Designation", value: name("designationId", job.designationId) },
    { label: "Secondary job title", value: show(job.secondaryJobTitle) },
    { label: "Job role", value: show(job.jobRole) },
    { label: "External designation", value: show(job.externalDesignation) },
    { label: "Lead", value: show(job.managerEmail) },
    { label: "Additional leads", value: show(job.additionalManagerEmails.join(", ")), span: 2 },
  ];

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Section title="Personal information">
        <FieldGrid fields={personalFields} />
      </Section>
      <Section title="Emergency contacts">
        {personal.emergencyContacts.length === 0 ? (
          <Typography sx={{ fontSize: 13, color: "text.secondary" }}>None added.</Typography>
        ) : (
          <FieldGrid
            fields={personal.emergencyContacts.flatMap((c, i) => [
              { label: `Contact ${i + 1}`, value: show(c.name) },
              { label: "Relationship", value: show(c.relationship) },
              { label: "Mobile", value: show(c.mobile) },
              { label: "Telephone", value: show(c.telephone) },
            ])}
          />
        )}
      </Section>
      <Section title="Job information">
        <FieldGrid fields={jobFields} />
      </Section>
    </Box>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card variant="outlined" sx={{ p: 2 }}>
      <Typography
        sx={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary", mb: 1.5 }}
      >
        {title}
      </Typography>
      {children}
    </Card>
  );
}
