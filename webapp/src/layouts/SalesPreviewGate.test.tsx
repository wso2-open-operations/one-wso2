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
import { getSalesPreviewMembership, setSalesPreviewMembership } from "@config/salesPreview";
import { useSalesPreviewMembership } from "@hooks/usePreviewEnabled";
import {
  ANALYTICS_VIEWER_PRIVILEGE,
  SALES_ADMIN_PRIVILEGE,
  SALES_PREVIEW_PRIVILEGE,
} from "@features/sales/flight-deck/admin/adminPaths";

type SubState = { status: "loading" } | { status: "ready"; sub: string } | { status: "error"; message: string };

// What the mocked identity and privileges hooks report. They re-render on a change, as the real ones do.
interface Privileges {
  privileges: number[] | undefined;
  isResolving: boolean;
  isError: boolean;
}
interface Session {
  subState: SubState;
  result: Privileges;
}
const pending: Privileges = { privileges: undefined, isResolving: true, isError: false };
const signedOut: Session = { subState: { status: "loading" }, result: pending };
let session = signedOut;
let backendConfigured = true;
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
const asked = { sub: 0, privileges: 0 };

vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => {
    asked.sub += 1;
    return { state: useSession().subState, retry: () => {} };
  },
}));
vi.mock("@features/sales/flight-deck/admin/useEmployeePrivileges", () => ({
  useEmployeePrivileges: () => {
    asked.privileges += 1;
    return { ...useSession().result, retry: () => {} };
  },
}));
// The session-expired state, as authBridge reports it: one-way, announced to subscribers.
let expired = false;
const expiryListeners = new Set<() => void>();
function expireSession() {
  act(() => {
    expired = true;
    for (const listener of expiryListeners) listener();
  });
}
vi.mock("@api/authBridge", () => ({
  getSessionExpiredSnapshot: () => expired,
  subscribeSessionExpiry: (listener: () => void) => {
    expiryListeners.add(listener);
    return () => expiryListeners.delete(listener);
  },
}));
vi.mock("@config/apiConfig", () => ({ isSmartSearchBackendConfigured: () => backendConfigured }));

const { default: SalesPreviewGate } = await import("./SalesPreviewGate");

const original = window.config;

function configure(salesDashboard: PreviewFeatureValue | undefined) {
  window.config = {
    ...(original ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: { salesDashboard },
  } as Window["config"];
}

/** Signs a person in, with the privileges the backend gave them, or still being asked when left out. */
function signIn(sub: string, privileges?: number[]) {
  setSession({
    subState: { status: "ready", sub },
    result: privileges ? { privileges, isResolving: false, isError: false } : pending,
  });
}

beforeEach(() => {
  session = signedOut;
  asked.sub = 0;
  asked.privileges = 0;
  backendConfigured = true;
  expired = false;
});

afterEach(() => {
  window.config = original;
  setSalesPreviewMembership(null);
});

describe("SalesPreviewGate", () => {
  it("renders straight away, asking no one, when no Sales feature is set to \"preview\"", () => {
    configure(true);
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(asked).toEqual({ sub: 0, privileges: 0 });
  });

  it("holds the app while the privileges are fetched", () => {
    configure("preview");
    signIn("user-1");
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.queryByText("app")).toBeNull();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("opens the preview to a member given the preview privilege", () => {
    configure("preview");
    signIn("user-1", [1, SALES_PREVIEW_PRIVILEGE]);
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(true);
  });

  it("keeps it closed to someone without the preview privilege", () => {
    configure("preview");
    signIn("user-1", [1]);
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("keeps it closed, and lets the app in, when the request fails", () => {
    configure("preview");
    setSession({ subState: { status: "ready", sub: "user-1" }, result: { privileges: undefined, isResolving: false, isError: true } });
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("keeps it closed, and lets the app in, when who the person is cannot be worked out", () => {
    configure("preview");
    setSession({ subState: { status: "error", message: "no identity" }, result: { privileges: undefined, isResolving: false, isError: true } });
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("lets the app in, as not a member, without waiting for the identity, when the backend is not configured", () => {
    configure("preview");
    backendConfigured = false;
    setSession({ subState: { status: "loading" }, result: { privileges: undefined, isResolving: false, isError: false } });
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("lets the app in, as not a member, when the session has already expired and the identity never resolves", () => {
    configure("preview");
    expired = true;
    setSession({ subState: { status: "loading" }, result: pending });
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("stops waiting when the session expires while it is waiting on the identity", () => {
    configure("preview");
    setSession({ subState: { status: "loading" }, result: pending });
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expireSession();
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("does not make an admin a member: only the preview privilege counts", () => {
    configure("preview");
    signIn("user-1", [SALES_ADMIN_PRIVILEGE, ANALYTICS_VIEWER_PRIVILEGE]);
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("forgets the previous person's answer when a different person signs in", () => {
    configure("preview");
    signIn("user-1", [SALES_PREVIEW_PRIVILEGE]);
    render(<SalesPreviewGate>app</SalesPreviewGate>);
    expect(isPreviewEnabled("salesDashboard")).toBe(true);

    signIn("user-2");
    expect(screen.queryByText("app")).toBeNull();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);

    signIn("user-2", [1]);
    expect(screen.getByText("app")).toBeInTheDocument();
    expect(isPreviewEnabled("salesDashboard")).toBe(false);
  });

  it("forgets the answer on sign-out, which unmounts it", () => {
    configure("preview");
    signIn("user-1", [SALES_PREVIEW_PRIVILEGE]);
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
  it("waits on the spinner while the privileges are fetched, instead of going to the landing", () => {
    configure("preview");
    signIn("user-1");
    openOverview();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByText("Landing")).toBeNull();
  });

  it("opens the page for a member once the privileges are known", async () => {
    configure("preview");
    signIn("user-1");
    openOverview();
    signIn("user-1", [SALES_PREVIEW_PRIVILEGE]);
    expect(await screen.findByText("Sales Overview")).toBeInTheDocument();
  });

  it("goes to the landing for someone without the privilege", async () => {
    configure("preview");
    signIn("user-1", [1]);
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
