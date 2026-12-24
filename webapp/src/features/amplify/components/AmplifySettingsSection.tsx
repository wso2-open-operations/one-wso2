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

import { Box, Typography } from "@wso2/oxygen-ui";
import { useAmplifyAdminAccess } from "../api/useAmplifyEditorAccess";
import { amplifyRadiusSx } from "../util/radius";
import AdminSettingsForm from "./AdminSettingsSections";

/** The section's anchor on Settings; `/amplify/admin` and the page-connect sign-in land here. */
export const AMPLIFY_SETTINGS_SECTION_ID = "amplify-admin";

/** The line under the section's title. */
export const AMPLIFY_SETTINGS_SUBTITLE =
  "Amplify's rules and switches, for the PO team and admins. Coins changes apply from the next run, point values to " +
  "new activity, and every change is recorded in the audit log.";

/**
 * Whether Settings shows the Amplify settings: `CAN_POINT_RULES` or `CAN_ADMIN` (GET /me). Hidden while /me loads
 * and when it fails, including a failed refetch that still holds a cached grant, so it never shows on an answer that
 * can't be trusted. amplify-api checks the grant on every call.
 */
export function useAmplifySettingsVisible(): boolean {
  const access = useAmplifyAdminAccess();
  return access.hasAccess && !access.isResolving && !access.error;
}

/**
 * Amplify's settings on the Settings page: Coins, point values and own posts for the PO team, and the page
 * connection, sync, reach, posting and deletion check for admins. Each card checks its own grant.
 */
export default function AmplifySettingsSection() {
  return (
    <Box sx={amplifyRadiusSx}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2, maxWidth: "80ch" }}>
        {AMPLIFY_SETTINGS_SUBTITLE}
      </Typography>
      <AdminSettingsForm />
    </Box>
  );
}
