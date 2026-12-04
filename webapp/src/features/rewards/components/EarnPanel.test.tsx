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

import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { RewardsMe } from "../api/rewardsTypes";
import { activity, hackathonActivity, limit, me } from "../testing/fixtures";
import EarnPanel from "./EarnPanel";

/** HR could not be read for the caller: nothing it says about a lead, a House or a status is known. */
const UNREAD: RewardsMe = me({ hrAvailable: false, leadName: null, house: null, employeeStatus: null, canClaim: null });

describe("EarnPanel: the approver line of every row of the table in frontend-spec 6.2", () => {
  const rows = [
    ["a lead activity, HR read", activity({ approver: "LEAD" }), me(), "Your lead, Nimal Perera"],
    ["a lead activity, no lead in HR", activity({ approver: "LEAD" }), me({ leadName: null }), "Your lead"],
    ["a lead activity, HR down", activity({ approver: "LEAD" }), UNREAD, "Your lead"],
    [
      "a House activity, HR read",
      activity({ approver: "HOUSE_OR_PEOPLE_OPS" }),
      me(),
      "The Phoenix organizer or People Operations",
    ],
    [
      "a House activity, no House in HR",
      activity({ approver: "HOUSE_OR_PEOPLE_OPS" }),
      me({ house: null }),
      "People Operations",
    ],
    [
      "a House activity, HR down",
      activity({ approver: "HOUSE_OR_PEOPLE_OPS" }),
      UNREAD,
      "Your House organizer or People Operations",
    ],
    ["an organizer activity, HR read", activity({ approver: "ORGANIZER" }), me(), "The organizer you name below"],
    ["an organizer activity, HR down", activity({ approver: "ORGANIZER" }), UNREAD, "The organizer you name below"],
    ["a People Operations activity, HR read", activity({ approver: "PEOPLE_OPS" }), me(), "People Operations"],
    ["a People Operations activity, HR down", activity({ approver: "PEOPLE_OPS" }), UNREAD, "People Operations"],
  ] as const;

  it.each(rows)("%s", (_row, picked, caller, line) => {
    render(<EarnPanel activity={picked} me={caller} limit={undefined} year={2027} />);
    expect(screen.getByText(line)).toBeInTheDocument();
  });
});

describe("EarnPanel", () => {
  it("shows the coins, who approves and the limit", () => {
    render(<EarnPanel activity={activity({ coins: 10 })} me={me()} limit={limit({ used: 1 })} year={2027} />);
    expect(screen.getByText("You'll earn")).toBeInTheDocument();
    expect(screen.getByText("10 coins")).toBeInTheDocument();
    expect(screen.getByText("Your lead, Nimal Perera")).toBeInTheDocument();
    expect(screen.getByText("Up to twice a year · 1 of 2 used in 2027")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says 'coin' for one", () => {
    render(<EarnPanel activity={activity({ coins: 1 })} me={me()} limit={undefined} year={2027} />);
    expect(screen.getByText("1 coin")).toBeInTheDocument();
  });

  it("follows the year it is given", () => {
    const { rerender } = render(<EarnPanel activity={activity()} me={me()} limit={limit({ used: 0 })} year={2026} />);
    expect(screen.getByText("Up to twice a year · 0 of 2 used in 2026")).toBeInTheDocument();
    rerender(<EarnPanel activity={activity()} me={me()} limit={limit({ used: 2 })} year={2027} />);
    expect(screen.getByText("Up to twice a year · 2 of 2 used in 2027")).toBeInTheDocument();
  });

  it("words a limit of one as 'Once a year'", () => {
    render(
      <EarnPanel
        activity={activity({ maxPerYear: 1 })}
        me={me()}
        limit={limit({ maxPerYear: 1, used: 0 })}
        year={2027}
      />,
    );
    expect(screen.getByText("Once a year · 0 of 1 used in 2027")).toBeInTheDocument();
  });

  it("says there is no yearly limit for an activity with none", () => {
    render(<EarnPanel activity={hackathonActivity()} me={me()} limit={undefined} year={2027} />);
    expect(screen.getByText("No yearly limit")).toBeInTheDocument();
  });

  it("shows only the limit's wording until the caller's slots are known", () => {
    render(<EarnPanel activity={activity()} me={me()} limit={undefined} year={2027} />);
    expect(screen.getByText("Up to twice a year")).toBeInTheDocument();
    expect(screen.queryByText(/used in/)).not.toBeInTheDocument();
  });

  it("a used limit shows the limit-reached copy in a warning alert", () => {
    render(<EarnPanel activity={activity()} me={me()} limit={limit({ used: 2 })} year={2027} />);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(
      "You have already claimed this for 2027 (2 of 2). If a claim is rejected or withdrawn, you can claim again.",
    );
    expect(alert.className).toMatch(/Warning/i);
  });

  it("shows the alert for more slots used than the limit, too", () => {
    render(<EarnPanel activity={activity()} me={me()} limit={limit({ used: 3 })} year={2027} />);
    expect(screen.getByRole("alert")).toHaveTextContent("You have already claimed this for 2027 (3 of 2).");
  });

  it("shows no alert while a slot is left", () => {
    render(<EarnPanel activity={activity()} me={me()} limit={limit({ used: 1 })} year={2027} />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows People Operations as the approver of an organizer activity left blank", () => {
    const organizer = activity({ approver: "ORGANIZER", takesOrganizer: true, maxPerYear: null });
    const { rerender } = render(
      <EarnPanel activity={organizer} me={me()} limit={undefined} year={2027} organizerNamed={false} />,
    );
    expect(screen.getByText("People Operations")).toBeInTheDocument();
    rerender(<EarnPanel activity={organizer} me={me()} limit={undefined} year={2027} />);
    expect(screen.getByText("The organizer you name below")).toBeInTheDocument();
  });
});
