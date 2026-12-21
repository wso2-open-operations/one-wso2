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

import { describe, expect, it, vi } from "vitest";
import { render, renderHook, screen } from "@testing-library/react";

const access = vi.hoisted(() => ({ hasAccess: false, isResolving: false, error: undefined as string | undefined }));

vi.mock("../api/useAmplifyEditorAccess", () => ({
  useAmplifyAdminAccess: () => ({ ...access, retry: () => undefined }),
}));
vi.mock("./AdminSettingsSections", () => ({ default: () => <div>admin form</div> }));

import { AMPLIFY_SETTINGS_PATH } from "@constants/perspectives";
import AmplifySettingsSection, {
  AMPLIFY_SETTINGS_SECTION_ID,
  AMPLIFY_SETTINGS_SUBTITLE,
  useAmplifySettingsVisible,
} from "./AmplifySettingsSection";

describe("Amplify settings on Settings", () => {
  it("shows to CAN_POINT_RULES or CAN_ADMIN once /me has answered", () => {
    Object.assign(access, { hasAccess: true, isResolving: false });
    expect(renderHook(() => useAmplifySettingsVisible()).result.current).toBe(true);
  });

  it("stays hidden while /me loads and for everyone else", () => {
    Object.assign(access, { hasAccess: true, isResolving: true });
    expect(renderHook(() => useAmplifySettingsVisible()).result.current).toBe(false);
    Object.assign(access, { hasAccess: false, isResolving: false });
    expect(renderHook(() => useAmplifySettingsVisible()).result.current).toBe(false);
  });

  it("stays hidden when /me fails, even with a cached grant", () => {
    Object.assign(access, { hasAccess: true, isResolving: false, error: "Couldn't reach Amplify." });
    expect(renderHook(() => useAmplifySettingsVisible()).result.current).toBe(false);
    access.error = undefined;
  });

  it("renders the subtitle and the settings form", () => {
    render(<AmplifySettingsSection />);
    expect(screen.getByText(AMPLIFY_SETTINGS_SUBTITLE)).toBeTruthy();
    expect(screen.getByText("admin form")).toBeTruthy();
  });

  it("is where the old Amplify Admin address and the page sign-in land", () => {
    expect(AMPLIFY_SETTINGS_PATH).toBe(`/settings#${AMPLIFY_SETTINGS_SECTION_ID}`);
  });
});
