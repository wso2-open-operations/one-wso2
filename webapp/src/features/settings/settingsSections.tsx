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

import type { ReactNode } from "react";
import { isPreviewEnabled } from "@config/previewFeatures";
import { isAmplifyBackendConfigured } from "@config/apiConfig";
import MyConnectionsSection from "@features/amplify/components/MyConnectionsSection";
import AmplifySettingsSection, {
  AMPLIFY_SETTINGS_SECTION_ID,
  useAmplifySettingsVisible,
} from "@features/amplify/components/AmplifySettingsSection";
import { isAmplifyPhase3Enabled } from "@features/amplify/util/phase3";

/** Which column of Settings a section sits in: the person's own settings, or an app's settings for its admins. */
export type SettingsColumn = "personal" | "app";

/** A block a feature adds to the Settings page. */
export interface SettingsSection {
  /** Stable key, also the anchor id. */
  id: string;
  title: string;
  /** Hidden when false (feature flag off, backend not configured). */
  isAvailable: () => boolean;
  /** Where it sits; "personal" when left out. "app" sections fill the right-hand column on wide screens. */
  column?: SettingsColumn;
  /**
   * A hook that says whether this person may see it, e.g. from their grants. Called once per render of the section,
   * so it may use other hooks. Left out: everyone who has the feature sees it. Presentation only; the backend still
   * checks every call.
   */
  useVisible?: () => boolean;
  render: () => ReactNode;
}

/**
 * Sections features contribute to Settings, in the order shown. A feature adds one entry here and keeps
 * its UI in its own folder; SettingsPage doesn't know what is inside.
 */
export const settingsSections: readonly SettingsSection[] = [
  {
    id: "my-connections",
    title: "My Connections",
    isAvailable: () => isPreviewEnabled("amplify") && isAmplifyBackendConfigured(),
    render: () => <MyConnectionsSection />,
  },
  {
    id: AMPLIFY_SETTINGS_SECTION_ID,
    title: "Amplify settings",
    isAvailable: () => isAmplifyPhase3Enabled() && isAmplifyBackendConfigured(),
    column: "app",
    useVisible: useAmplifySettingsVisible,
    render: () => <AmplifySettingsSection />,
  },
];

/** The column a section sits in. */
export const columnOf = (s: SettingsSection): SettingsColumn => s.column ?? "personal";

/** The sections to show right now (before each one's own `useVisible`). */
export const availableSettingsSections = (all: readonly SettingsSection[] = settingsSections): SettingsSection[] =>
  all.filter((s) => s.isAvailable());
