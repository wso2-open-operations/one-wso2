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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { HttpError } from "@api/http";
import type { AmplifySetting, PointRule } from "../api/amplifyTypes";

type Query<T> = {
  data: T | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => void;
};

const h = vi.hoisted(() => ({
  grants: [] as string[],
  scopes: [] as string[],
  settings: undefined as unknown as Query<AmplifySetting[]>,
  rules: undefined as unknown as Query<PointRule[]>,
  values: undefined as unknown as Query<Record<string, number>>,
  walletsOn: undefined as boolean | undefined,
  // The settings query is a store the form subscribes to, so a refetch re-renders it as React Query would.
  listeners: new Set<() => void>(),
  saveSettings: vi.fn(),
  setRule: vi.fn(),
  showSuccess: vi.fn(),
  showError: vi.fn(),
  coinsService: null as { connected: boolean; breaker: string } | null,
}));

vi.mock("../api/useAmplifyData", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (listener: () => void) => {
    h.listeners.add(listener);
    return () => void h.listeners.delete(listener);
  };
  return {
    useAmplifySettings: (scope: string) => {
      h.scopes.push(scope);
      return useSyncExternalStore(subscribe, () => h.settings);
    },
    useCoinsServiceStatus: () => ({ data: h.coinsService }),
    usePointRules: () => h.rules,
    usePointValues: () => h.values,
    useMyPoints: () => ({ data: h.walletsOn === undefined ? undefined : { coins: { walletsEnabled: h.walletsOn } } }),
  };
});
vi.mock("../api/useAmplifyEditorAccess", () => ({
  useAmplifyGrant: (grant: string) => ({ hasAccess: h.grants.includes(grant), isResolving: false, retry: () => undefined }),
}));
vi.mock("../api/useAmplifyMutations", () => ({
  useSaveSettings: () => ({ mutateAsync: h.saveSettings, isPending: false }),
  useSetPointRule: () => ({ mutateAsync: h.setRule, isPending: false }),
}));
vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showSuccess: h.showSuccess, showError: h.showError }),
}));
vi.mock("./LinkedInPageConnection", () => ({ default: () => <div>page connection panel</div> }));

import AdminSettingsForm, {
  FEATURED_TOTAL_ERROR,
  FEATURED_NEEDS_APPROVAL,
  COINS_NOT_CONNECTED,
  MANAGED_BY_ADMINS,
  MIXED_SAVED_MESSAGE,
  NEW_ACTIVITY_ONLY_NOTE,
  POINT_VALUES_SAVED_MESSAGE,
  PARTLY_SAVED_MESSAGE,
  POSTING_HELP,
  PER_PERSON_CAP_LABEL,
  PER_RUN_CAP_LABEL,
  SAVED_MESSAGE,
  WALLETS_HELP,
  WALLETS_ON_HELP,
  WALLETS_UNKNOWN_HELP,
  pointValueChanges,
} from "./AdminSettingsSections";
import { SETTINGS_CONFLICT_MESSAGE } from "../util/amplifyError";

const setting = (key: string, value: unknown, version: number): AmplifySetting => ({
  key,
  value,
  version,
  updatedBy: "po-1",
  updatedAt: "2026-11-01T00:00:00Z",
});

const poSettings = (): AmplifySetting[] => [
  setting("coin.block_points", 100, 3),
  setting("coin.block_coins", 10, 2),
  setting("coin.schedule", "MONTHLY", 1),
  setting("external_share.daily_limit", 3, 5),
];

const adminSettings = (): AmplifySetting[] => [...poSettings(), setting("coin.wallets_enabled", false, 4)];

const rule = (action: PointRule["action"], points: number, inForce = true): PointRule => ({
  id: `${action}-${points}`,
  action,
  points,
  effectiveFrom: "2026-10-01T00:00:00Z",
  createdBy: "po-1",
  createdAt: "2026-10-01T00:00:00Z",
  inForce,
});

const ok = <T,>(data: T): Query<T> => ({ data, isPending: false, isError: false, isFetching: false, error: null, refetch: vi.fn() });

function load(data: AmplifySetting[] | undefined) {
  h.settings = ok(data as AmplifySetting[]);
  for (const listener of h.listeners) listener();
}

beforeEach(() => {
  h.grants = ["CAN_POINT_RULES"];
  h.scopes.length = 0;
  load(poSettings());
  h.rules = ok([
    rule("REPOST", 1, false),
    rule("REPOST", 2),
    rule("REPOST_COMMENTARY", 5),
    rule("OWN_POST", 10),
    rule("OWN_POST_AMPLIFIED", 25),
  ]);
  h.values = ok({ REPOST: 2, REPOST_COMMENTARY: 5, OWN_POST: 10, OWN_POST_AMPLIFIED: 25 });
  h.saveSettings.mockReset().mockResolvedValue({});
  h.setRule.mockReset().mockResolvedValue({});
  h.showSuccess.mockClear();
  h.showError.mockClear();
  h.walletsOn = undefined;
  h.coinsService = null;
});

const field = (name: string) => screen.getByRole("spinbutton", { name }) as HTMLInputElement;
const saveButton = () => screen.getByRole("button", { name: "Save changes" }) as HTMLButtonElement;
const discard = () => screen.getByRole("button", { name: "Discard" }) as HTMLButtonElement;
const example = () => screen.getByRole("status");

describe("Coins", () => {
  it("reads /po/settings for the PO team and shows the rate, the schedule and a worked example", () => {
    render(<AdminSettingsForm />);
    expect(h.scopes.at(-1)).toBe("po");
    const coins = screen.getByRole("region", { name: "Coins" });
    expect(within(coins).getByText("Conversion rate")).toBeTruthy();
    expect(within(coins).getByText("Points turn into Coins in whole blocks; the rest carries over.")).toBeTruthy();
    expect(field("Points").value).toBe("100");
    expect(field("Coins").value).toBe("10");
    const schedule = screen.getByRole("combobox", { name: "Convert automatically" }) as HTMLSelectElement;
    expect(schedule.value).toBe("MONTHLY");
    expect([...schedule.options].map((o) => o.textContent)).toEqual(["Monthly, on the 1st", "Weekly, on Mondays", "Daily"]);
    expect(example().textContent).toBe(
      "Example at this rate: 1,240 points → 120 Coins, 40 points carry over to the next run.",
    );
  });

  it("works the example out again from the inputs", () => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Points"), { target: { value: "250" } });
    fireEvent.change(field("Coins"), { target: { value: "30" } });
    expect(example().textContent).toContain("3,100 points → 360 Coins, 100 points carry over");
  });

  it("shows the PO team the wallet switch, off and managed by admins", () => {
    h.walletsOn = false;
    render(<AdminSettingsForm />);
    const toggle = screen.getByRole("switch", { name: "Send Coins to wallets" }) as HTMLInputElement;
    expect(toggle.disabled).toBe(true);
    expect(screen.getByText(`Off · ${MANAGED_BY_ADMINS}`)).toBeTruthy();
    expect(screen.getByText(WALLETS_HELP)).toBeTruthy();
  });

  it.each(["0", "", "2.5", "100001"])("won't save a block of %j and has no example for it", (value) => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Coins"), { target: { value } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("Use whole numbers from 1 to 100,000.")).toBeTruthy();
  });

  it("shows the PO team the real wallet state from GET /me/points once admins turn it on", () => {
    h.walletsOn = true;
    render(<AdminSettingsForm />);
    expect((screen.getByRole("switch", { name: "Send Coins to wallets" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(`On · ${MANAGED_BY_ADMINS}`)).toBeTruthy();
    expect(screen.getByText(WALLETS_ON_HELP)).toBeTruthy();
  });

  it("says it is checking the wallet state until GET /me/points answers, not Off", () => {
    render(<AdminSettingsForm />);
    expect(screen.getByText(`Checking… · ${MANAGED_BY_ADMINS}`)).toBeTruthy();
    expect(screen.getByText(WALLETS_UNKNOWN_HELP)).toBeTruthy();
  });

  it("offers a retry when the settings fail to load", () => {
    h.settings = { ...h.settings, data: undefined, isError: true, error: new Error("down") };
    render(<AdminSettingsForm />);
    expect(screen.getByText(/Couldn't load the settings/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(h.settings.refetch).toHaveBeenCalled();
  });
});

describe("the Coins service beside Send Coins to wallets", () => {
  it("tells an admin the switch is off and the Coins service isn't connected", () => {
    h.grants = ["CAN_ADMIN"];
    h.coinsService = { connected: false, breaker: "NOT_CONFIGURED" };
    load(adminSettings());
    render(<AdminSettingsForm />);
    expect(screen.getByText(`Off · ${COINS_NOT_CONNECTED}`)).toBeTruthy();
  });

  it("shows only On or Off once the service is connected", () => {
    h.grants = ["CAN_ADMIN"];
    h.coinsService = { connected: true, breaker: "CLOSED" };
    load([...poSettings(), setting("coin.wallets_enabled", true, 4)]);
    render(<AdminSettingsForm />);
    expect(screen.getByText("On")).toBeTruthy();
    expect(screen.queryByText(new RegExp(COINS_NOT_CONNECTED))).toBeNull();
  });
});

describe("Coins limits", () => {
  const withCaps = (): AmplifySetting[] => [
    ...adminSettings(),
    setting("coin.max_coins_per_person", 500, 6),
    setting("coin.max_coins_per_run", 50000, 7),
  ];

  it("shows an admin the per-person and per-run Coins limits", () => {
    h.grants = ["CAN_ADMIN"];
    load(withCaps());
    render(<AdminSettingsForm />);
    expect(field(PER_PERSON_CAP_LABEL).value).toBe("500");
    expect(field(PER_RUN_CAP_LABEL).value).toBe("50000");
  });

  it("leaves them out for the PO team, whose settings don't list them", () => {
    load([...poSettings(), setting("coin.max_coins_per_person", 500, 6), setting("coin.max_coins_per_run", 50000, 7)]);
    render(<AdminSettingsForm />);
    expect(screen.queryByRole("spinbutton", { name: PER_PERSON_CAP_LABEL })).toBeNull();
    expect(screen.queryByRole("spinbutton", { name: PER_RUN_CAP_LABEL })).toBeNull();
  });

  it("saves changed limits to /admin/settings with their versions", async () => {
    h.grants = ["CAN_ADMIN"];
    load(withCaps());
    render(<AdminSettingsForm />);
    fireEvent.change(field(PER_PERSON_CAP_LABEL), { target: { value: "200" } });
    fireEvent.change(field(PER_RUN_CAP_LABEL), { target: { value: "20000" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0]).toEqual({
      scope: "admin",
      changes: [
        { key: "coin.max_coins_per_person", value: 200, version: 6 },
        { key: "coin.max_coins_per_run", value: 20000, version: 7 },
      ],
    });
  });

  it("won't save a limit below 1", () => {
    h.grants = ["CAN_ADMIN"];
    load(withCaps());
    render(<AdminSettingsForm />);
    fireEvent.change(field(PER_PERSON_CAP_LABEL), { target: { value: "0" } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText("Use a whole number of at least 1.")).toBeTruthy();
  });
});

describe("Point values", () => {
  it("shows the six values, the featured one as the extra over approval", () => {
    render(<AdminSettingsForm />);
    expect(field("Repost").value).toBe("2");
    expect(field("Repost with your own thoughts").value).toBe("5");
    expect(field("Reaction on LinkedIn").value).toBe("");
    expect(field("Comment on LinkedIn").value).toBe("");
    expect(field("Own post approved").value).toBe("10");
    expect(field("Own post featured (extra)").value).toBe("15");
    expect(screen.getByText(NEW_ACTIVITY_ONLY_NOTE)).toBeTruthy();
  });

  it("works out which rules to save", () => {
    const saved = { REPOST: 2, OWN_POST: 10, OWN_POST_AMPLIFIED: 25 };
    const texts = {
      REPOST: "3",
      REPOST_COMMENTARY: "",
      REACTION: "1",
      COMMENT: "",
      OWN_POST: "12",
      FEATURED_EXTRA: "15",
      CHALLENGE_WINNER: "",
    };
    expect(pointValueChanges(saved, texts)).toEqual([
      { action: "OWN_POST_AMPLIFIED", points: 27 },
      { action: "REPOST", points: 3 },
      { action: "REACTION", points: 1 },
      { action: "OWN_POST", points: 12 },
    ]);
    // A total that covers the old approval is saved before approval, so featured never drops below it.
    expect(pointValueChanges(saved, { ...texts, REPOST: "2", REACTION: "", OWN_POST: "30", FEATURED_EXTRA: "15" })).toEqual([
      { action: "OWN_POST_AMPLIFIED", points: 45 },
      { action: "OWN_POST", points: 30 },
    ]);
    // A lower total than the old approval goes after approval.
    expect(pointValueChanges(saved, { ...texts, REPOST: "2", REACTION: "", OWN_POST: "4", FEATURED_EXTRA: "4" })).toEqual([
      { action: "OWN_POST", points: 4 },
      { action: "OWN_POST_AMPLIFIED", points: 8 },
    ]);
    // A saved featured total below approval isn't saved again unless approval or the extra was edited.
    const low = { OWN_POST: 30, OWN_POST_AMPLIFIED: 25 };
    expect(pointValueChanges(low, { REPOST: "", REPOST_COMMENTARY: "", REACTION: "", COMMENT: "", OWN_POST: "30", FEATURED_EXTRA: "0", CHALLENGE_WINNER: "" })).toEqual([]);
    // A value that exists can't be blanked, and a fraction is refused.
    expect(pointValueChanges(saved, { ...texts, REPOST: "" })).toBeNull();
    expect(pointValueChanges(saved, { ...texts, REACTION: "1.5" })).toBeNull();
  });

  it("marks the extra when approval plus the extra is over 10,000", () => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Own post approved"), { target: { value: "6000" } });
    fireEvent.change(field("Own post featured (extra)"), { target: { value: "5000" } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText(FEATURED_TOTAL_ERROR)).toBeTruthy();
    expect(field("Own post featured (extra)").getAttribute("aria-invalid")).toBe("true");
  });

  it("won't save a featured extra with no approval value to add it to", () => {
    h.rules = ok([rule("REPOST", 2)]);
    render(<AdminSettingsForm />);
    fireEvent.change(field("Own post featured (extra)"), { target: { value: "5" } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText(FEATURED_NEEDS_APPROVAL)).toBeTruthy();
  });

  it("shows an in-force Challenge winner value and saves a change to it", async () => {
    h.rules = ok([rule("REPOST", 2), rule("OWN_POST", 10), rule("OWN_POST_AMPLIFIED", 25), rule("CHALLENGE_WINNER", 50)]);
    render(<AdminSettingsForm />);
    expect(field("Challenge winner").value).toBe("50");
    fireEvent.change(field("Challenge winner"), { target: { value: "60" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.showSuccess).toHaveBeenCalledWith(POINT_VALUES_SAVED_MESSAGE));
    expect(h.setRule).toHaveBeenCalledWith({ action: "CHALLENGE_WINNER", points: 60 });
  });

  it("keeps the Coins settings usable when the point values can't load", () => {
    h.grants = ["CAN_ADMIN"];
    load(adminSettings());
    h.values = { ...ok(undefined as unknown as Record<string, number>), isError: true, error: new Error("down") };
    render(<AdminSettingsForm />);
    expect(screen.getByText(/load the point values/)).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Send Coins to wallets" })).toBeTruthy();
    expect(field("Points").value).toBe("100");
  });

  it("is read-only for an admin without CAN_POINT_RULES, from GET /point-values", () => {
    h.grants = ["CAN_ADMIN"];
    load(adminSettings());
    render(<AdminSettingsForm />);
    expect(field("Repost").disabled).toBe(true);
    expect(field("Own post featured (extra)").value).toBe("15");
  });
});

describe("Own posts", () => {
  it("shows the daily limit", () => {
    render(<AdminSettingsForm />);
    expect(field("Own posts one person can submit a day").value).toBe("3");
    expect(screen.getByText("0 means no limit.")).toBeTruthy();
  });

  it("won't save a limit above 50", () => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Own posts one person can submit a day"), { target: { value: "51" } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText("Use a whole number from 0 to 50.")).toBeTruthy();
  });

  it("leaves the section out when the server doesn't list the limit", () => {
    load(poSettings().filter((s) => s.key !== "external_share.daily_limit"));
    render(<AdminSettingsForm />);
    expect(screen.queryByRole("region", { name: "Own posts" })).toBeNull();
  });
});

describe("Save changes and Discard", () => {
  it("are off until something changes", () => {
    render(<AdminSettingsForm />);
    expect(saveButton().disabled).toBe(true);
    expect(discard().disabled).toBe(true);
  });

  it("save the changed settings with their versions, then each changed point value", async () => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Points"), { target: { value: "200" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Convert automatically" }), { target: { value: "WEEKLY" } });
    fireEvent.change(field("Own posts one person can submit a day"), { target: { value: "0" } });
    fireEvent.change(field("Repost"), { target: { value: "3" } });
    fireEvent.change(field("Own post featured (extra)"), { target: { value: "20" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.showSuccess).toHaveBeenCalledWith(MIXED_SAVED_MESSAGE));
    expect(h.saveSettings).toHaveBeenCalledWith({
      scope: "po",
      changes: [
        { key: "coin.block_points", value: 200, version: 3 },
        { key: "coin.schedule", value: "WEEKLY", version: 1 },
        { key: "external_share.daily_limit", value: 0, version: 5 },
      ],
    });
    expect(h.setRule.mock.calls.map((c) => c[0])).toEqual([
      { action: "OWN_POST_AMPLIFIED", points: 30 },
      { action: "REPOST", points: 3 },
    ]);
  });

  it("save an admin's wallet switch to /admin/settings", async () => {
    h.grants = ["CAN_ADMIN"];
    load(adminSettings());
    render(<AdminSettingsForm />);
    expect(h.scopes.at(-1)).toBe("admin");
    fireEvent.click(screen.getByRole("switch", { name: "Send Coins to wallets" }));
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0]).toEqual({
      scope: "admin",
      changes: [{ key: "coin.wallets_enabled", value: true, version: 4 }],
    });
    expect(h.setRule).not.toHaveBeenCalled();
    await waitFor(() => expect(h.showSuccess).toHaveBeenCalledWith(SAVED_MESSAGE));
  });

  it("Discard is on for an invalid edit, and puts the saved value back", () => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Own posts one person can submit a day"), { target: { value: "51" } });
    expect(saveButton().disabled).toBe(true);
    expect(discard().disabled).toBe(false);
    fireEvent.click(discard());
    expect(field("Own posts one person can submit a day").value).toBe("3");
  });

  it("don't send a setting someone else changed meanwhile when retrying a save", async () => {
    h.saveSettings.mockImplementation(async () => {
      // Someone else moved the schedule to WEEKLY just before the refetch.
      load([setting("coin.block_points", 200, 4), setting("coin.block_coins", 10, 2), setting("coin.schedule", "WEEKLY", 2), setting("external_share.daily_limit", 4, 6)]);
      return {};
    });
    h.setRule.mockRejectedValue(new HttpError("/po/point-rules", 422, JSON.stringify({ status: 422, code: "INVALID_SETTING" })));
    render(<AdminSettingsForm />);
    fireEvent.change(field("Own posts one person can submit a day"), { target: { value: "4" } });
    fireEvent.change(field("Repost"), { target: { value: "3" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.showError).toHaveBeenCalled());
    h.saveSettings.mockClear();
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.setRule).toHaveBeenCalledTimes(2));
    // The limit was stored by the first save and the schedule was never edited: nothing goes to /po/settings.
    expect(h.saveSettings).not.toHaveBeenCalled();
  });

  it("Discard puts the saved values back", () => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Repost"), { target: { value: "9" } });
    fireEvent.click(discard());
    expect(field("Repost").value).toBe("2");
    expect(saveButton().disabled).toBe(true);
  });

  it("say someone else changed the settings on a 409, and start again from the refreshed values", async () => {
    h.saveSettings.mockRejectedValue(
      new HttpError("/po/settings", 409, JSON.stringify({ status: 409, code: "VERSION_CONFLICT" })),
    );
    render(<AdminSettingsForm />);
    fireEvent.change(field("Points"), { target: { value: "200" } });
    fireEvent.change(field("Repost"), { target: { value: "3" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.showError).toHaveBeenCalledWith(SETTINGS_CONFLICT_MESSAGE));
    expect(h.setRule).not.toHaveBeenCalled();

    // The mutation refetched the settings: someone else had set 150 points (version 4).
    act(() => load([setting("coin.block_points", 150, 4), ...poSettings().slice(1)]));
    expect(field("Points").value).toBe("150");
    expect(saveButton().disabled).toBe(true);
  });

  it("explain a refused point value", async () => {
    h.setRule.mockRejectedValue(new HttpError("/po/point-rules", 422, JSON.stringify({ status: 422, code: "INVALID_SETTING" })));
    render(<AdminSettingsForm />);
    fireEvent.change(field("Repost"), { target: { value: "3" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.showError).toHaveBeenCalledWith("Check the values and try again."));
    expect(h.showSuccess).not.toHaveBeenCalled();
  });

  it("keep what was typed when a save stops partway, and say some of it was saved", async () => {
    h.saveSettings.mockImplementation(async () => {
      // The settings refetch lands while the point values are still saving.
      load([setting("coin.block_points", 200, 4), ...poSettings().slice(1)]);
      return {};
    });
    h.setRule.mockRejectedValue(new HttpError("/po/point-rules", 422, JSON.stringify({ status: 422, code: "INVALID_SETTING" })));
    render(<AdminSettingsForm />);
    fireEvent.change(field("Points"), { target: { value: "200" } });
    fireEvent.change(field("Repost"), { target: { value: "3" } });
    fireEvent.click(saveButton());
    await waitFor(() =>
      expect(h.showError).toHaveBeenCalledWith(`${PARTLY_SAVED_MESSAGE} Check the values and try again.`),
    );
    expect(field("Points").value).toBe("200");
    expect(field("Repost").value).toBe("3");
    // Only the point value is still a change; a second refusal still keeps it.
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.setRule).toHaveBeenCalledTimes(2));
    expect(h.saveSettings).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(saveButton().disabled).toBe(false));
    expect(field("Repost").value).toBe("3");
  });
});

describe("who sees it", () => {
  it("shows nothing to a caller with neither grant", () => {
    h.grants = [];
    const { container } = render(<AdminSettingsForm />);
    expect(container.textContent).toBe("");
  });

  it("offers a retry when the point values fail to load", () => {
    h.rules = { ...h.rules, data: undefined, isError: true, error: new Error("down") };
    render(<AdminSettingsForm />);
    expect(screen.getByText(/Couldn't load the point values/)).toBeTruthy();
  });
});

describe("admin-only sections", () => {
  it("shows the PO team neither the page connection nor the posting switch", () => {
    load([...poSettings(), setting("sharing.enabled", true, 7)]);
    render(<AdminSettingsForm />);
    expect(screen.queryByRole("region", { name: "LinkedIn page connection" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "Amplify posting" })).toBeNull();
  });

  it("shows an admin the page connection panel", () => {
    h.grants = ["CAN_ADMIN"];
    load(adminSettings());
    render(<AdminSettingsForm />);
    const region = screen.getByRole("region", { name: "LinkedIn page connection" });
    expect(within(region).getByText("page connection panel")).toBeTruthy();
  });

  it("leaves the posting card out when the server doesn't list sharing.enabled", () => {
    h.grants = ["CAN_ADMIN"];
    load(adminSettings());
    render(<AdminSettingsForm />);
    expect(screen.queryByRole("region", { name: '"Post it for me" posting' })).toBeNull();
  });

  it("saves the Amplify posting switch to /admin/settings", async () => {
    h.grants = ["CAN_ADMIN"];
    load([...adminSettings(), setting("sharing.enabled", true, 7)]);
    render(<AdminSettingsForm />);
    const region = screen.getByRole("region", { name: '"Post it for me" posting' });
    expect(within(region).getByText(POSTING_HELP)).toBeTruthy();
    expect(within(region).getByText("On")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Amplify posting" }));
    expect(within(region).getByText("Off")).toBeTruthy();
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0]).toEqual({
      scope: "admin",
      changes: [{ key: "sharing.enabled", value: false, version: 7 }],
    });
  });
});

describe("posting limits", () => {
  const limits = () => [
    ...adminSettings(),
    setting("sharing.enabled", true, 7),
    setting("sharing.max_posts_per_day", 450, 1),
    setting("sharing.max_posts_per_hour", 60, 1),
    setting("sharing.publish_gap_minutes", 10, 1),
    setting("sharing.spread_minutes", 120, 1),
  ];

  it("shows an admin the four limits, the spread in hours", () => {
    h.grants = ["CAN_ADMIN"];
    load(limits());
    render(<AdminSettingsForm />);
    expect(field("Posts a day, all employees").value).toBe("450");
    expect(field("Posts an hour, all employees").value).toBe("60");
    expect(field("Gap between one person's posts").value).toBe("10");
    expect(field("Spread each post's reposts over").value).toBe("2");
    expect(screen.getByText("LinkedIn allows 500 for the app; keep a margin.")).toBeTruthy();
  });

  it("saves changed limits, the spread back in minutes", async () => {
    h.grants = ["CAN_ADMIN"];
    load(limits());
    render(<AdminSettingsForm />);
    fireEvent.change(field("Posts a day, all employees"), { target: { value: "400" } });
    fireEvent.change(field("Spread each post's reposts over"), { target: { value: "3" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0]).toEqual({
      scope: "admin",
      changes: [
        { key: "sharing.max_posts_per_day", value: 400, version: 1 },
        { key: "sharing.spread_minutes", value: 180, version: 1 },
      ],
    });
  });

  it("won't save a limit out of range or a spread over a day", () => {
    h.grants = ["CAN_ADMIN"];
    load(limits());
    render(<AdminSettingsForm />);
    fireEvent.change(field("Gap between one person's posts"), { target: { value: "2000" } });
    expect(saveButton().disabled).toBe(true);
    fireEvent.change(field("Gap between one person's posts"), { target: { value: "15" } });
    expect(saveButton().disabled).toBe(false);
    fireEvent.change(field("Spread each post's reposts over"), { target: { value: "25" } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText("Use whole hours from 0 to 24.")).toBeTruthy();
  });

  it("keeps a spread that isn't whole hours until it is changed", () => {
    h.grants = ["CAN_ADMIN"];
    load([...adminSettings(), setting("sharing.spread_minutes", 90, 1)]);
    render(<AdminSettingsForm />);
    expect(field("Spread each post's reposts over").value).toBe("1.5");
    expect(saveButton().disabled).toBe(true);
  });

  it("shows the PO team none of them", () => {
    load([...poSettings(), setting("sharing.max_posts_per_day", 450, 1)]);
    render(<AdminSettingsForm />);
    expect(screen.queryByLabelText("Posts a day, all employees")).toBeNull();
  });
});
