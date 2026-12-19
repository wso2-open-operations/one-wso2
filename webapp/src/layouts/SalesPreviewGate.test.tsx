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

import { act, render, screen } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { MemoryRouter, Navigate, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isPreviewEnabled, type PreviewFeatureValue } from "@config/previewFeatures";
import { getSalesPreviewMembership } from "@config/salesPreview";
import { useSalesPreviewMembership } from "@hooks/usePreviewEnabled";
import type { AsgardeoGroups } from "@hooks/useAsgardeoGroups";

type SubState = { status: "loading" } | { status: "ready"; sub: string } | { status: "error"; message: string };

// The session the mocked identity hooks report. They re-render on a change, as the real ones do.
interface Session {
  subState: SubState;
  groups: AsgardeoGroups;
}
const signedOut: Session = { subState: { status: "loading" }, groups: { ready: false, groups: [], retry: () => {} } };
let session = signedOut;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const useSession = () => useSyncExternalStore(subscribe, () => session);
function setSession(next: Partial<Session>) {
  act(() => {
    session = { ...session, ...next };
    for (const listener of listeners) listener();
  });
}
const asked = { sub: 0, groups: 0 };

vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => {
    asked.sub += 1;
    return { state: useSession().subState, retry: () => {} };
  },
}));
vi.mock("@hooks/useAsgardeoGroups", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoGroups")>()),
  useAsgardeoGroups: () => {
    asked.groups += 1;
    return useSession().groups;
  },
}));

const { default: SalesPreviewGate } = await import("./SalesPreviewGate");

const PREVIEW_GROUP = "example-sales-preview";
const original = window.config;

function configure(salesDashboard: PreviewFeatureValue | undefined) {
  window.config = {
    ...(original ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: { salesDashboard },
    ONE_WSO2_SALES_PREVIEW_GROUPS: [PREVIEW_GROUP],
  } as Window["config"];
}

/** Signs a person in, with their groups read, or still being read when `memberOf` is left out. */
function signIn(sub: string, memberOf?: string[]) {
  setSession({
    subState: { status: "ready", sub },
    groups: memberOf ? { ready: true, groups: memberOf, retry: () => {} } : { ready: false, groups: [], retry: () => {} },
  });
}

beforeEach(() => {
  session = signedOut;
  asked.sub = 0;
  asked.groups = 0;
});

afterEach(() => {
  window.config = original;
});

describe("SalesPreviewGate", () => {
  it("renders straight away, reading no groups, when no Sales feature is set to \"preview\"", () => {
    configure(true);
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(asked).toEqual({ sub: 0, groups: 0 });
  });

  it("holds the app while the groups are read", () => {
    configure("preview");
    signIn("user-1");
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.queryByText("app")).toBeNull();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("opens the preview to a member of a configured group", () => {
    configure("preview");
    signIn("user-1", ["employees", PREVIEW_GROUP]);
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(true);
  });

  it("keeps it closed to someone in no configured group", () => {
    configure("preview");
    signIn("user-1", ["employees"]);
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("keeps it closed, and lets the app in, when the groups cannot be read", () => {
    configure("preview");
    setSession({
      subState: { status: "ready", sub: "user-1" },
      groups: { ready: true, groups: [], error: "Couldn't read your group memberships.", retry: () => {} },
    });
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("forgets the previous person's answer when a different person signs in", () => {
    configure("preview");
    signIn("user-1", [PREVIEW_GROUP]);
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(isPreviewEnabled("salesDashboard")).toBe(true);

    signIn("user-2");
    expect(screen.queryByText("app")).toBeNull();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);

    signIn("user-2", ["employees"]);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("forgets the answer on sign-out, which unmounts it", () => {
    configure("preview");
    signIn("user-1", [PREVIEW_GROUP]);
    const { unmount } = render(<SalesPreviewGate>app</SalesPreviewGate>);
    unmount();
    expect(getSalesPreviewMembership()).toBeNull();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });
});

// A route table built the way App builds its own: a preview route exists only while its flag is
// on, and anything unknown goes to the landing. The gate stands where AuthGuard renders it.
function Routed() {
  "use no memo"; // as App is
  useSalesPreviewMembership();
  return (
    <Routes>
      <Route
        element={
          <SalesPreviewGate>
            <RoutesOutlet />
          </SalesPreviewGate>
        }
      >
        {isPreviewEnabled("salesDashboard") && <Route path="sales/overview" element={<p>Sales Overview</p>} />}
        <Route path="landing" element={<p>Landing</p>} />
        <Route path="*" element={<Navigate to="/landing" replace />} />
      </Route>
    </Routes>
  );
}

const { Outlet: RoutesOutlet } = await import("react-router");

function openOverview() {
  return render(
    <MemoryRouter initialEntries={["/sales/overview"]}>
      <Routed />
    </MemoryRouter>,
  );
}

describe("a deep link to a Sales preview route", () => {
  it("waits on the spinner while the groups are read, instead of going to the landing", () => {
    configure("preview");
    signIn("user-1");
    openOverview();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByText("Landing")).toBeNull();
  });

  it("opens the page for a member once the groups are known", async () => {
    configure("preview");
    signIn("user-1");
    openOverview();
    signIn("user-1", [PREVIEW_GROUP]);
    expect(await screen.findByText("Sales Overview")).toBeInTheDocument();
  });

  it("goes to the landing for someone outside the group", async () => {
    configure("preview");
    signIn("user-1", ["employees"]);
    openOverview();
    expect(await screen.findByText("Landing")).toBeInTheDocument();
  });

  it("opens the page for everyone, without waiting, when the flag is true", () => {
    configure(true);
    openOverview();
    expect(screen.getByText("Sales Overview")).toBeInTheDocument();
  });

  it("goes to the landing when the flag is absent", async () => {
    configure(undefined);
    openOverview();
    expect(await screen.findByText("Landing")).toBeInTheDocument();
  });
});
