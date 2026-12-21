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

import { COINS_NOT_CONNECTED } from "../util/coins";
import AdminSettingsForm, {
  CONVERSION_DAY_LABEL,
  MANAGED_BY_ADMINS,
  MONTH_TARGET_LABEL,
  MIXED_SAVED_MESSAGE,
  NEW_ACTIVITY_ONLY_NOTE,
  POINT_VALUES_SAVED_MESSAGE,
  PARTLY_SAVED_MESSAGE,
  POSTING_HELP,
  PER_PERSON_CAP_LABEL,
  PER_RUN_CAP_LABEL,
  SAVED_MESSAGE,
  WALLETS_HELP,
  VERIFICATION_HELP,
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
    expect(within(coins).getByText("Points turn into Coins in whole blocks; the rest carries over. Coins can have 2 decimal places, e.g. 1 point = 0.01 Coins.")).toBeTruthy();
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

  it.each(["0", "", "0.005", "1000.01"])("won't save a block of %j Coins and has no example for it", (value) => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Coins"), { target: { value } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.queryByRole("status")).toBeNull();
    expect(
      screen.getByText("Points: a whole number from 1 to 10,000. Coins: 0.01 to 1,000, with at most 2 decimal places."),
    ).toBeTruthy();
  });

  it("won't save a block of 10,001 points (the most is 10,000)", () => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Points"), { target: { value: "10001" } });
    expect(saveButton().disabled).toBe(true);
  });

  it("still saves other settings when a stored rate is outside today's ranges", async () => {
    load([setting("coin.block_points", 20000, 3), setting("coin.block_coins", 10, 2), setting("coin.schedule", "MONTHLY", 1),
      setting("external_share.daily_limit", 3, 5)]);
    render(<AdminSettingsForm />);
    expect(
      screen.getByText("Points: a whole number from 1 to 10,000. Coins: 0.01 to 1,000, with at most 2 decimal places."),
    ).toBeTruthy();
    fireEvent.change(field("Own posts one person can submit a day"), { target: { value: "4" } });
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0].changes).toEqual([{ key: "external_share.daily_limit", value: 4, version: 5 }]);
  });

  it("takes 1 point = 0.01 Coins and works out the example in cents", async () => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Points"), { target: { value: "1" } });
    fireEvent.change(field("Coins"), { target: { value: "0.01" } });
    expect(example().textContent).toContain("12 points → 0.12 Coins");
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0].changes).toEqual(
      expect.arrayContaining([
        { key: "coin.block_points", value: 1, version: expect.any(Number) },
        { key: "coin.block_coins", value: 0.01, version: expect.any(Number) },
      ]),
    );
  });

  it("won't save more than 1 Coin per point", () => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Points"), { target: { value: "1" } });
    fireEvent.change(field("Coins"), { target: { value: "1.5" } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText("At most 1 Coin per point.")).toBeTruthy();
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

describe("the monthly Coins rule", () => {
  // amplify-api V043: the target and the day replace how often points convert (coin.schedule is no longer listed).
  const monthly = (): AmplifySetting[] => [
    setting("coin.block_points", 100, 3),
    setting("coin.block_coins", 10, 2),
    setting("coin.wallets_enabled", false, 4),
    setting("coin.month_threshold_points", 100, 8),
    setting("coin.conversion_day", 5, 9),
  ];

  it("shows an admin the target, the day and an example, and no schedule", () => {
    h.grants = ["CAN_ADMIN"];
    load(monthly());
    render(<AdminSettingsForm />);
    expect(field(MONTH_TARGET_LABEL).value).toBe("100");
    expect(field(CONVERSION_DAY_LABEL).value).toBe("5");
    expect(screen.getByText("the 5th of the next month")).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: "Convert automatically" })).toBeNull();
    expect(example().textContent).toBe(
      "Example: 150 points in a month → 15 Coins; 60 points → no Coins. Nothing carries over to the next month.",
    );
    expect(screen.queryByText(/carry over to the next run/)).toBeNull();
  });

  it("saves a changed target and day to /admin/settings with their versions", async () => {
    h.grants = ["CAN_ADMIN"];
    load(monthly());
    render(<AdminSettingsForm />);
    fireEvent.change(field(MONTH_TARGET_LABEL), { target: { value: "200" } });
    fireEvent.change(field(CONVERSION_DAY_LABEL), { target: { value: "10" } });
    expect(example().textContent).toContain("300 points in a month → 30 Coins; 120 points → no Coins");
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0]).toEqual({
      scope: "admin",
      changes: [
        { key: "coin.month_threshold_points", value: 200, version: 8 },
        { key: "coin.conversion_day", value: 10, version: 9 },
      ],
    });
  });

  it("saves a rate change without a schedule the server no longer lists", async () => {
    h.grants = ["CAN_ADMIN"];
    load(monthly());
    render(<AdminSettingsForm />);
    fireEvent.change(field("Points"), { target: { value: "50" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0].changes).toEqual([{ key: "coin.block_points", value: 50, version: 3 }]);
  });

  it("won't save a day past the 28th", () => {
    h.grants = ["CAN_ADMIN"];
    load(monthly());
    render(<AdminSettingsForm />);
    fireEvent.change(field(CONVERSION_DAY_LABEL), { target: { value: "29" } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText("Target: a whole number from 1 to 100,000. Day: 1 to 28.")).toBeTruthy();
  });
});

describe("Point values", () => {
  it("shows the point values; the own-post featured extra is no longer offered", () => {
    render(<AdminSettingsForm />);
    expect(field("Repost").value).toBe("2");
    expect(field("Repost with your own thoughts").value).toBe("5");
    expect(field("Reaction on LinkedIn").value).toBe("");
    expect(field("Comment on LinkedIn").value).toBe("");
    expect(field("Own post").value).toBe("10");
    expect(screen.queryByRole("spinbutton", { name: "Own post featured (extra)" })).toBeNull();
    expect(screen.queryByText("Own post featured (extra)")).toBeNull();
    expect(screen.getByText(NEW_ACTIVITY_ONLY_NOTE)).toBeTruthy();
  });

  it("works out which rules to save, and never touches the retired featured total", () => {
    const saved = { REPOST: 2, OWN_POST: 10, OWN_POST_AMPLIFIED: 25 };
    const texts = {
      REPOST: "3",
      REPOST_COMMENTARY: "",
      REACTION: "1",
      COMMENT: "",
      OWN_POST: "12",
      CHALLENGE_WINNER: "",
    };
    expect(pointValueChanges(saved, texts)).toEqual([
      { action: "REPOST", points: 3 },
      { action: "REACTION", points: 1 },
      { action: "OWN_POST", points: 12 },
    ]);
    // The old featured extra (25 - 10) no longer limits Own post: 10,000 is allowed and saves alone.
    expect(pointValueChanges(saved, { ...texts, REPOST: "2", REACTION: "", OWN_POST: "10000" })).toEqual([
      { action: "OWN_POST", points: 10000 },
    ]);
    // A value that exists can't be blanked, and a fraction is refused.
    expect(pointValueChanges(saved, { ...texts, REPOST: "" })).toBeNull();
    expect(pointValueChanges(saved, { ...texts, REACTION: "1.5" })).toBeNull();
  });


  it("saves Own post at 10,000 even with a stored featured total", async () => {
    render(<AdminSettingsForm />);
    fireEvent.change(field("Own post"), { target: { value: "10000" } });
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.setRule).toHaveBeenCalled());
    expect(h.setRule.mock.calls.map((c) => c[0])).toEqual([{ action: "OWN_POST", points: 10000 }]);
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
    expect(field("Own post").value).toBe("10");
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

describe("Tagging", () => {
  const withTags = () => [...poSettings(), setting("mention.max_per_post", 5, 2)];

  it("shows the most people one post can tag, and saves a change with its version", async () => {
    load(withTags());
    render(<AdminSettingsForm />);
    expect(field("Most people one post can tag").value).toBe("5");
    fireEvent.change(field("Most people one post can tag"), { target: { value: "10" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls.at(-1)?.[0].changes).toEqual([{ key: "mention.max_per_post", value: 10, version: 2 }]);
  });

  it("won't save 0 or more than 20", () => {
    load(withTags());
    render(<AdminSettingsForm />);
    for (const bad of ["0", "21"]) {
      fireEvent.change(field("Most people one post can tag"), { target: { value: bad } });
      expect(saveButton().disabled).toBe(true);
      expect(screen.getByText("Use a whole number from 1 to 20.")).toBeTruthy();
    }
  });

  it("leaves the card out when the server doesn't list the setting", () => {
    render(<AdminSettingsForm />);
    expect(screen.queryByText("Most people one post can tag")).toBeNull();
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
    expect(h.setRule.mock.calls.map((c) => c[0])).toEqual([{ action: "REPOST", points: 3 }]);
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

describe("Amplify Admin: deletion check", () => {
  const withRecheck = (schedule = "@every 15m"): AmplifySetting[] => [
    ...adminSettings(),
    setting("engagement.recheck_enabled", true, 11),
    setting("engagement.recheck_schedule", schedule, 12),
    setting("engagement.recheck_interval_minutes", 30, 13),
    setting("engagement.recheck_window_days", 7, 14),
    setting("engagement.recheck_max_per_run", 40, 15),
    setting("engagement.recheck_daily_call_budget", 300, 16),
  ];

  it("shows an admin the switch, how often it runs and its limits", () => {
    h.grants = ["CAN_ADMIN"];
    load(withRecheck());
    render(<AdminSettingsForm />);
    const card = screen.getByRole("region", { name: "Deletion check" });
    expect(within(card).getByRole("switch", { name: "Deletion check" })).toHaveProperty("checked", true);
    expect(field("Check every").value).toBe("15");
    expect(field("Check one post at most every").value).toBe("30");
    expect(field("Look back").value).toBe("7");
    expect(field("Posts checked a run").value).toBe("40");
    expect(field("LinkedIn calls a day").value).toBe("300");
  });

  it("is left out for the PO team", () => {
    load([...poSettings(), setting("engagement.recheck_enabled", true, 11)]);
    render(<AdminSettingsForm />);
    expect(screen.queryByRole("region", { name: "Deletion check" })).toBeNull();
  });

  it("saves the switch, every N minutes as @every Nm, and changed limits", async () => {
    h.grants = ["CAN_ADMIN"];
    load(withRecheck());
    render(<AdminSettingsForm />);
    fireEvent.click(screen.getByRole("switch", { name: "Deletion check" }));
    fireEvent.change(field("Check every"), { target: { value: "1" } });
    fireEvent.change(field("Check one post at most every"), { target: { value: "1" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0]).toEqual({
      scope: "admin",
      changes: [
        { key: "engagement.recheck_enabled", value: false, version: 11 },
        { key: "engagement.recheck_schedule", value: "@every 1m", version: 12 },
        { key: "engagement.recheck_interval_minutes", value: 1, version: 13 },
      ],
    });
  });

  it("won't save out-of-range values", () => {
    h.grants = ["CAN_ADMIN"];
    load(withRecheck());
    render(<AdminSettingsForm />);
    fireEvent.change(field("Look back"), { target: { value: "91" } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText(/Use whole numbers: every 1 to 1,440 minutes/)).toBeTruthy();
  });

  it("shows a custom schedule as it is and leaves it alone", () => {
    h.grants = ["CAN_ADMIN"];
    load(withRecheck("0 */2 * * *"));
    render(<AdminSettingsForm />);
    expect(screen.queryByRole("spinbutton", { name: "Check every" })).toBeNull();
    expect(screen.getByText("0 */2 * * *")).toBeTruthy();
  });
});

describe("Amplify Admin: own-post rules", () => {
  const withOwnPostRules = (): AmplifySetting[] => [
    ...poSettings(),
    setting("own_post.weekly_limit", 3, 21),
    setting("own_post.min_length", 50, 22),
    setting("own_post.required_text", "", 23),
    setting("own_post.max_photos", 5, 24),
  ];

  it("shows the PO team the rules for posts written in Amplify, in the Own posts card", () => {
    load(withOwnPostRules());
    render(<AdminSettingsForm />);
    const card = screen.getByRole("region", { name: "Own posts" });
    expect(within(card).getByRole("spinbutton", { name: "Posts one person can write a week" })).toHaveProperty("value", "3");
    expect(field("Shortest post").value).toBe("50");
    expect((screen.getByRole("textbox", { name: "Text every post must include" }) as HTMLInputElement).value).toBe("");
    expect(field("Photos a post can have").value).toBe("5");
  });

  it("saves only the edited rules, the required text trimmed, to /po/settings", async () => {
    load(withOwnPostRules());
    render(<AdminSettingsForm />);
    fireEvent.change(field("Posts one person can write a week"), { target: { value: "5" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Text every post must include" }), { target: { value: " #WSO2 " } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0]).toEqual({
      scope: "po",
      changes: [
        { key: "own_post.weekly_limit", value: 5, version: 21 },
        { key: "own_post.required_text", value: "#WSO2", version: 23 },
      ],
    });
  });

  it("won't save a rule out of range or a required text over 100 characters", () => {
    load(withOwnPostRules());
    render(<AdminSettingsForm />);
    fireEvent.change(field("Photos a post can have"), { target: { value: "21" } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText("Use a whole number from 0 to 20.")).toBeTruthy();
    fireEvent.change(field("Photos a post can have"), { target: { value: "4" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Text every post must include" }), { target: { value: "x".repeat(101) } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText("Use at most 100 characters.")).toBeTruthy();
  });
});

describe("Amplify Admin: engagement sync, reach and the check before Coins", () => {
  const withSync = (reachSchedule = "30 3 * * *"): AmplifySetting[] => [
    ...adminSettings(),
    setting("engagement.sync_enabled", false, 31),
    setting("engagement.schedule", "0 */2 * * *", 32),
    setting("engagement.daily_call_budget", 450, 33),
    setting("reach.enabled", false, 34),
    setting("reach.schedule", reachSchedule, 35),
    setting("reach.window_days", 30, 36),
    setting("coin.verify_max_age_hours", 48, 37),
    setting("coin.verify_member_daily_call_budget", 1000, 38),
    setting("coin.verification_enabled", false, 39),
  ];

  it("shows an admin the three cards with the saved values", () => {
    h.grants = ["CAN_ADMIN"];
    load(withSync());
    render(<AdminSettingsForm />);
    const sync = screen.getByRole("region", { name: "Engagement sync" });
    expect(within(sync).getByRole("switch", { name: "Engagement sync" })).toHaveProperty("checked", false);
    expect((within(sync).getByRole("combobox", { name: "Run the sync" }) as HTMLSelectElement).value).toBe("0 */2 * * *");
    expect(field("LinkedIn calls a day, sync and reach").value).toBe("450");
    const reach = screen.getByRole("region", { name: "Reach" });
    expect(within(reach).getByRole("switch", { name: "Reach" })).toHaveProperty("checked", false);
    const read = within(reach).getByRole("combobox", { name: "Read reach" }) as HTMLSelectElement;
    expect(read.value).toBe("30 3 * * *");
    expect([...read.options].map((o) => o.textContent)).toEqual(["Every hour", "Every 6 hours", "Once a day (03:30 UTC)"]);
    expect(field("Reposts from the last").value).toBe("30");
    expect(screen.getByRole("region", { name: "Check before Coins" })).toBeTruthy();
    expect(field("A post converts if LinkedIn showed it within").value).toBe("48");
    expect(field("LinkedIn calls a day for the check").value).toBe("1000");
  });

  it("shows the check before Coins off, explains it, and saves turning it on with its version", async () => {
    h.grants = ["CAN_ADMIN"];
    load(withSync());
    render(<AdminSettingsForm />);
    const check = screen.getByRole("region", { name: "Check before Coins" });
    const toggle = within(check).getByRole("switch", { name: "Check posts on LinkedIn before Coins" });
    expect(toggle).toHaveProperty("checked", false);
    expect(within(check).getByText(VERIFICATION_HELP)).toBeTruthy();
    fireEvent.click(toggle);
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0].changes).toEqual([{ key: "coin.verification_enabled", value: true, version: 39 }]);
  });

  it("is left out for the PO team", () => {
    load([...poSettings(), setting("reach.enabled", false, 34), setting("engagement.sync_enabled", false, 31)]);
    render(<AdminSettingsForm />);
    expect(screen.queryByRole("region", { name: "Engagement sync" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Reach" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Check before Coins" })).toBeNull();
  });

  it("turns reach on hourly and the sync on every 15 minutes, with their versions", async () => {
    h.grants = ["CAN_ADMIN"];
    load(withSync());
    render(<AdminSettingsForm />);
    fireEvent.click(screen.getByRole("switch", { name: "Engagement sync" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Run the sync" }), { target: { value: "*/15 * * * *" } });
    fireEvent.click(screen.getByRole("switch", { name: "Reach" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Read reach" }), { target: { value: "0 * * * *" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0]).toEqual({
      scope: "admin",
      changes: [
        { key: "engagement.sync_enabled", value: true, version: 31 },
        { key: "engagement.schedule", value: "*/15 * * * *", version: 32 },
        { key: "reach.enabled", value: true, version: 34 },
        { key: "reach.schedule", value: "0 * * * *", version: 35 },
      ],
    });
  });

  it("keeps a custom schedule as a choice and doesn't send it back unchanged", async () => {
    h.grants = ["CAN_ADMIN"];
    load(withSync("15 4 * * 1"));
    render(<AdminSettingsForm />);
    const read = screen.getByRole("combobox", { name: "Read reach" }) as HTMLSelectElement;
    expect(read.value).toBe("15 4 * * 1");
    expect([...read.options].at(-1)?.textContent).toBe("Custom: 15 4 * * 1");
    fireEvent.change(field("Reposts from the last"), { target: { value: "14" } });
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0].changes).toEqual([{ key: "reach.window_days", value: 14, version: 36 }]);
  });

  it("won't save a check age under 2 hours, and Discard puts the switch back", () => {
    h.grants = ["CAN_ADMIN"];
    load(withSync());
    render(<AdminSettingsForm />);
    fireEvent.change(field("A post converts if LinkedIn showed it within"), { target: { value: "1" } });
    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText("Use a whole number from 2 to 720.")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Reach" }));
    fireEvent.click(discard());
    expect(screen.getByRole("switch", { name: "Reach" })).toHaveProperty("checked", false);
    expect(field("A post converts if LinkedIn showed it within").value).toBe("48");
  });
});

describe("Amplify Admin: shared field list errors", () => {
  it("ties the error to the field it explains", () => {
    load([...poSettings(), setting("own_post.max_photos", 5, 24), setting("own_post.required_text", "", 23)]);
    render(<AdminSettingsForm />);
    fireEvent.change(field("Photos a post can have"), { target: { value: "21" } });
    const photos = field("Photos a post can have");
    expect(photos.getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(photos.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Use a whole number from 0 to 20.");
    const text = screen.getByRole("textbox", { name: "Text every post must include" });
    fireEvent.change(text, { target: { value: "x".repeat(101) } });
    expect(document.getElementById(text.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Use at most 100 characters.");
  });

  it("lets other changes save while an untouched stored value is out of today's range", async () => {
    h.grants = ["CAN_ADMIN"];
    load([...adminSettings(), setting("reach.window_days", 120, 36), setting("reach.enabled", false, 34)]);
    render(<AdminSettingsForm />);
    fireEvent.click(screen.getByRole("switch", { name: "Reach" }));
    expect(saveButton().disabled).toBe(false);
    fireEvent.click(saveButton());
    await waitFor(() => expect(h.saveSettings).toHaveBeenCalled());
    expect(h.saveSettings.mock.calls[0][0].changes).toEqual([{ key: "reach.enabled", value: true, version: 34 }]);
  });
});
