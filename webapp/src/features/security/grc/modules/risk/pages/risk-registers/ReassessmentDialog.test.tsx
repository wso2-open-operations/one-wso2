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

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateAssessmentPayload, RiskDetail, RiskScore, UserOption } from "../../api/riskApi";
import ReassessmentDialog from "./ReassessmentDialog";
import { riskDetail } from "./riskDetailFixture";

vi.mock("@features/security/grc/shim/useAuthApiClient", () => ({ useAuthApiClient: () => vi.fn() }));
vi.mock("@features/security/grc/shim/apiConfig", () => ({ BACKEND_BASE_URL: "http://backend.test" }));

const user = (id: number, name: string): UserOption => ({ id, display_name: name, email: "", risk_team_ids: [] });
const candidateFetchers = vi.hoisted(() => ({
  owners: vi.fn(),
  approvers: vi.fn(),
  assigners: vi.fn(),
  searchEmployees: vi.fn(),
  resolveUserByEmail: vi.fn(),
  suggestLikelihood: vi.fn(),
}));
vi.mock("../../api/riskApi", async (importActual) => ({
  ...(await importActual<typeof import("../../api/riskApi")>()),
  fetchRiskOwnerCandidates: candidateFetchers.owners,
  fetchManagementApprovers: candidateFetchers.approvers,
  fetchRiskAssignerCandidates: candidateFetchers.assigners,
  searchEmployees: candidateFetchers.searchEmployees,
  resolveUserByEmail: candidateFetchers.resolveUserByEmail,
  suggestLikelihood: candidateFetchers.suggestLikelihood,
}));

// The score grid and the date pickers are not under test: stand-ins that call
// the same props keep these tests about which fields reach the payload.
vi.mock("./RiskScoreGrid", () => ({
  default: ({ onChange }: { onChange: (l: number, i: number) => void }) => (
    <button onClick={() => onChange(2, 2)}>pick score</button>
  ),
}));
vi.mock("@wso2/oxygen-ui", async (importActual) => {
  const actual = await importActual<typeof import("@wso2/oxygen-ui")>();
  return {
    ...actual,
    DatePickers: {
      LocalizationProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
      DatePicker: ({
        label,
        value,
        onChange,
        disabled,
        slotProps,
      }: {
        label: string;
        value: Date | null;
        onChange: (d: Date | null) => void;
        disabled?: boolean;
        slotProps?: { textField?: { helperText?: string } };
      }) => (
        <>
          <input
            aria-label={label}
            disabled={disabled}
            defaultValue={
              value
                ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`
                : ""
            }
            onChange={(e) => onChange(e.target.value ? new Date(`${e.target.value}T00:00:00`) : null)}
          />
          {slotProps?.textField?.helperText && <span>{slotProps.textField.helperText}</span>}
        </>
      ),
    },
  };
});

beforeEach(() => {
  candidateFetchers.owners.mockReset().mockResolvedValue([user(11, "Owner"), user(21, "New Owner")]);
  candidateFetchers.approvers.mockReset().mockResolvedValue([user(12, "Approver"), user(22, "New Approver")]);
  candidateFetchers.assigners.mockReset().mockResolvedValue([user(7, "Assigner"), user(31, "New Assigner")]);
  candidateFetchers.searchEmployees.mockReset().mockResolvedValue([{ name: "New Action Owner", email: "new.owner@wso2.com" }]);
  candidateFetchers.resolveUserByEmail.mockReset().mockResolvedValue(user(41, "New Action Owner"));
  candidateFetchers.suggestLikelihood.mockReset();
});

function renderDialog(
  canEditRiskDetails: boolean,
  detail: Partial<RiskDetail> = {},
  riskScores: RiskScore[] = [],
  isRiskAssigner: boolean = canEditRiskDetails,
) {
  const onSubmit = vi.fn<(p: CreateAssessmentPayload) => Promise<void>>().mockResolvedValue();
  render(
    <ReassessmentDialog
      open
      riskCode="R-1"
      detail={riskDetail({ implementation_date: "2030-01-01", ...detail })}
      users={[]}
      canEditRiskDetails={canEditRiskDetails}
      isRiskAssigner={isRiskAssigner}
      riskScores={riskScores}
      previousScore={null}
      previousIsInitial
      onClose={vi.fn()}
      onSubmit={onSubmit}
    />,
  );
  return onSubmit;
}

async function fillAssessment(u: ReturnType<typeof userEvent.setup>) {
  await u.click(screen.getByRole("button", { name: "pick score" }));
  await u.type(screen.getByLabelText(/Progress/), "on track");
  fireEvent.change(screen.getByLabelText("Reassessment Date *"), { target: { value: "2031-06-01" } });
}

describe("ReassessmentDialog reassessment date", () => {
  it("re-reads today when reopened after midnight", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(2031, 5, 1, 23, 59));
      const props = {
        riskCode: "R-1",
        detail: riskDetail({ implementation_date: "2035-01-01" }),
        users: [],
        canEditRiskDetails: true,
        isRiskAssigner: true,
        riskScores: [],
        previousScore: null,
        previousIsInitial: true,
        onClose: vi.fn(),
        onSubmit: vi.fn<(p: CreateAssessmentPayload) => Promise<void>>().mockResolvedValue(),
      };
      const { rerender } = render(<ReassessmentDialog open={false} {...props} />);

      // The page stays open past midnight, then the dialog is opened.
      vi.setSystemTime(new Date(2031, 5, 2, 0, 1));
      rerender(<ReassessmentDialog open {...props} />);

      expect((screen.getByLabelText("Reassessment Date *") as HTMLInputElement).value).toBe("2031-06-02");
    } finally {
      vi.useRealTimers();
    }
  });

  it("defaults to today", () => {
    renderDialog(true);
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    expect((screen.getByLabelText("Reassessment Date *") as HTMLInputElement).value).toBe(today);
  });
});

describe("ReassessmentDialog risk details", () => {
  it("lets the assigner change owner, approver and implementation date, sending only what changed", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(true);
    await fillAssessment(u);

    await u.click(screen.getByRole("combobox", { name: "Risk Owner" }));
    await u.click(within(await screen.findByRole("listbox")).getByText("New Owner"));
    await u.click(screen.getByRole("combobox", { name: "Management Approver" }));
    await u.click(within(await screen.findByRole("listbox")).getByText("New Approver"));
    fireEvent.change(screen.getByLabelText("Implementation Date"), { target: { value: "2032-02-02" } });
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({
      likelihood: 2,
      impact: 2,
      progress: "on track",
      reassessment_date: "2031-06-01",
      owner_id: 21,
      management_approver_id: 22,
      implementation_date: "2032-02-02",
    });
  });

  it("lets the assigner hand the risk to another Risk Assigner, warning them first", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(true);
    await fillAssessment(u);

    await u.click(screen.getByRole("combobox", { name: "Risk Assigner" }));
    await u.click(within(await screen.findByRole("listbox")).getByText("New Assigner"));
    expect(screen.getByText(/no longer be able to change this risk's details/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].assigner_id).toBe(31);
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("action_owner_id");
  });

  it("does not warn a compliance admin who is not the assigner, since they keep edit rights", async () => {
    const u = userEvent.setup();
    renderDialog(true, {}, [], false);

    await u.click(screen.getByRole("combobox", { name: "Risk Assigner" }));
    await u.click(within(await screen.findByRole("listbox")).getByText("New Assigner"));
    expect(screen.queryByText(/no longer be able to change this risk's details/)).not.toBeInTheDocument();
  });

  it("says the Action Owner only sets the original action plan's owner", async () => {
    renderDialog(true);
    expect(await screen.findByText(/original action plan/)).toBeInTheDocument();
  });

  it("disables the Action Owner when the risk has no action plan", async () => {
    renderDialog(true, { action_plan: null });
    expect(await screen.findByRole("combobox", { name: "Action Owner" })).toBeDisabled();
    expect(screen.getByText(/no action plan/)).toBeInTheDocument();
  });

  it("sends the resolved id when the assigner replaces the Action Owner", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(true);
    await fillAssessment(u);

    await u.type(await screen.findByRole("combobox", { name: "Action Owner" }), "new.owner");
    await u.click(await screen.findByText("New Action Owner"));
    await waitFor(() =>
      expect(candidateFetchers.resolveUserByEmail).toHaveBeenCalledWith(
        expect.anything(),
        { name: "New Action Owner", email: "new.owner@wso2.com" },
      ),
    );
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].action_owner_id).toBe(41);
  });

  it("does not apply an Action Owner lookup that finishes after the dialog was cancelled and reopened", async () => {
    const u = userEvent.setup();
    let finish: (v: UserOption) => void = () => {};
    candidateFetchers.resolveUserByEmail.mockReturnValue(new Promise<UserOption>((r) => (finish = r)));
    const onSubmit = vi.fn<(p: CreateAssessmentPayload) => Promise<void>>().mockResolvedValue();
    const props = {
      riskCode: "R-1",
      detail: riskDetail({ implementation_date: "2030-01-01" }),
      users: [],
      canEditRiskDetails: true,
      isRiskAssigner: true,
      riskScores: [],
      previousScore: null,
      previousIsInitial: true,
      onClose: vi.fn(),
      onSubmit,
    };
    const { rerender } = render(<ReassessmentDialog open {...props} />);

    await u.type(await screen.findByRole("combobox", { name: "Action Owner" }), "new.owner");
    await u.click(await screen.findByText("New Action Owner"));
    await u.click(screen.getByRole("button", { name: "Cancel" }));
    rerender(<ReassessmentDialog open={false} {...props} />);
    rerender(<ReassessmentDialog open {...props} />);
    finish(user(41, "New Action Owner"));
    await fillAssessment(u);
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("action_owner_id");
  });

  it("sends none of the three when the assigner leaves them alone", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(true);
    await fillAssessment(u);
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const payload = onSubmit.mock.calls[0][0];
    expect(payload).not.toHaveProperty("owner_id");
    expect(payload).not.toHaveProperty("management_approver_id");
    expect(payload).not.toHaveProperty("implementation_date");
  });

  it("lets the assigner change the treatment strategy, sending it with the assessment", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(true);
    await fillAssessment(u);

    expect(screen.getByRole("combobox", { name: "Treatment Strategy" })).toHaveTextContent("To be Remediated");
    await u.click(screen.getByRole("combobox", { name: "Treatment Strategy" }));
    await u.click(within(await screen.findByRole("listbox")).getByText("Risk Accepted"));
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ treatment_strategy: "ACCEPT" });
  });

  it("does not send the treatment strategy when it is left alone", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(true);
    await fillAssessment(u);
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("treatment_strategy");
  });

  it("does not send a treatment strategy for a risk that has none when it is left unspecified", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(true, { treatment_strategy: null });
    await fillAssessment(u);

    await u.click(screen.getByRole("combobox", { name: "Treatment Strategy" }));
    expect(within(await screen.findByRole("listbox")).getByText("Unspecified")).toBeInTheDocument();
    await u.keyboard("{Escape}");
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty("treatment_strategy");
  });

  it("lets the assigner set a treatment strategy on a risk that has none", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(true, { treatment_strategy: null });
    await fillAssessment(u);

    await u.click(screen.getByRole("combobox", { name: "Treatment Strategy" }));
    await u.click(within(await screen.findByRole("listbox")).getByText("Risk Accepted"));
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ treatment_strategy: "ACCEPT" });
  });

  it("shows the new risk's treatment strategy when the dialog moves to another risk", () => {
    const dialog = (detail: RiskDetail) => (
      <ReassessmentDialog
        open
        riskCode="R-1"
        detail={detail}
        users={[]}
        canEditRiskDetails
        isRiskAssigner
        riskScores={[]}
        previousScore={null}
        previousIsInitial
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />
    );
    const { rerender } = render(dialog(riskDetail({ treatment_strategy: "REMEDIATE" })));
    expect(screen.getByRole("combobox", { name: "Treatment Strategy" })).toHaveTextContent("To be Remediated");

    rerender(dialog(riskDetail({ treatment_strategy: "ACCEPT" })));
    expect(screen.getByRole("combobox", { name: "Treatment Strategy" })).toHaveTextContent("Risk Accepted");
  });

  it("shows the treatment strategy read-only to anyone who is not the assigner", () => {
    renderDialog(false);
    expect(screen.getByRole("combobox", { name: "Treatment Strategy" })).toHaveAttribute("aria-disabled", "true");
  });

  it("shows them read-only to anyone who is not the assigner, and never fetches candidates", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(false);
    expect(screen.getByText("Only the Risk Assigner can change these.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Risk Owner" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("combobox", { name: "Management Approver" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByLabelText("Implementation Date")).toBeDisabled();
    expect(candidateFetchers.owners).not.toHaveBeenCalled();

    await fillAssessment(u);
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(Object.keys(onSubmit.mock.calls[0][0]).sort()).toEqual(
      ["impact", "likelihood", "progress", "reassessment_date"],
    );
  });

  it("rejects a changed implementation date in the past", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(true);
    await fillAssessment(u);
    fireEvent.change(screen.getByLabelText("Implementation Date"), { target: { value: "2020-01-01" } });
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    expect(await screen.findByText("Implementation date cannot be in the past.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

// The grid stand-in always picks likelihood 2 / impact 2.
const scoreAt22 = (risk_level: string): RiskScore[] => [
  { id: 5, likelihood: 2, impact: 2, risk_rating: 4, risk_level, color_code: "#f00" } as RiskScore,
];

describe("ReassessmentDialog Management Approver for a HIGH result", () => {
  it("makes the assigner pick an approver when a risk with none becomes HIGH", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(true, { management_approver_id: 0, management_approver_name: "" }, scoreAt22("HIGH"));
    await fillAssessment(u);
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    expect(await screen.findAllByText("A Management Approver is required for a HIGH risk.")).not.toHaveLength(0);
    expect(onSubmit).not.toHaveBeenCalled();

    await u.click(screen.getByRole("combobox", { name: "Management Approver" }));
    await u.click(within(await screen.findByRole("listbox")).getByText("New Approver"));
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].management_approver_id).toBe(22);
  });

  it("tells the Risk Owner to ask the Risk Assigner, and does not save", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(false, { management_approver_id: 0, management_approver_name: "" }, scoreAt22("HIGH"));
    await fillAssessment(u);
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    expect(
      await screen.findAllByText("A Management Approver is required for a HIGH risk. Ask the Risk Assigner to set it."),
    ).not.toHaveLength(0);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("saves when the HIGH risk already has an approver", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(false, {}, scoreAt22("HIGH"));
    await fillAssessment(u);
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it("does not ask for an approver when the result is not HIGH", async () => {
    const u = userEvent.setup();
    const onSubmit = renderDialog(false, { management_approver_id: 0, management_approver_name: "" }, scoreAt22("MEDIUM"));
    await fillAssessment(u);
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });
});

describe("ReassessmentDialog likelihood suggestion", () => {
  const category = [{ id: 7, name: "Secrets", description: null }];
  const props = {
    open: true,
    riskCode: "R-1",
    users: [],
    canEditRiskDetails: false,
    isRiskAssigner: false,
    riskScores: [],
    previousScore: null,
    previousIsInitial: true,
    onClose: vi.fn(),
    onSubmit: vi.fn(),
  };

  it("shows the suggested likelihood with its reason", async () => {
    candidateFetchers.suggestLikelihood.mockResolvedValue({ score: 3, reason: "Actively exploited", confidence: "high" });
    render(<ReassessmentDialog {...props} detail={riskDetail({ risk_categories: category })} />);

    await userEvent.click(screen.getByRole("button", { name: "Suggest Likelihood" }));

    expect(await screen.findByText(/Suggested Likelihood: 3/)).toBeInTheDocument();
    expect(screen.getByText(/Actively exploited/)).toBeInTheDocument();
  });

  it("sends the suggestion with the saved assessment", async () => {
    candidateFetchers.suggestLikelihood.mockResolvedValue({ score: 3, reason: "Actively exploited", confidence: "high" });
    const onSubmit = vi.fn<(p: CreateAssessmentPayload) => Promise<void>>().mockResolvedValue();
    const u = userEvent.setup();
    render(<ReassessmentDialog {...props} onSubmit={onSubmit} detail={riskDetail({ risk_categories: category })} />);

    await u.click(screen.getByRole("button", { name: "Suggest Likelihood" }));
    await screen.findByText(/Suggested Likelihood: 3/);
    await fillAssessment(u);
    await u.click(screen.getByRole("button", { name: "Save Assessment" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].ai_likelihood_suggestion).toMatchObject({
      score: 3,
      reason: "Actively exploited",
      confidence: "high",
    });
  });

  it("says the feature is not enabled when the backend answers 404", async () => {
    candidateFetchers.suggestLikelihood.mockRejectedValue(Object.assign(new Error("not found"), { status: 404 }));
    render(<ReassessmentDialog {...props} detail={riskDetail({ risk_categories: category })} />);

    await userEvent.click(screen.getByRole("button", { name: "Suggest Likelihood" }));

    expect(await screen.findByText("AI likelihood suggestions aren't enabled yet.")).toBeInTheDocument();
  });

  it("does not show a suggestion that arrives after the dialog moved to another risk", async () => {
    let resolve!: (v: { score: number; reason: string; confidence: string }) => void;
    candidateFetchers.suggestLikelihood.mockReturnValue(new Promise((r) => (resolve = r)));
    const first = riskDetail({ risk_title: "Weak TLS", risk_categories: category });
    const { rerender } = render(<ReassessmentDialog {...props} detail={first} />);

    await userEvent.click(screen.getByRole("button", { name: "Suggest Likelihood" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    rerender(<ReassessmentDialog {...props} detail={riskDetail({ risk_title: "Open S3 bucket", risk_categories: category })} />);
    resolve({ score: 3, reason: "Late answer", confidence: "high" });

    await waitFor(() => expect(screen.queryByText("Suggesting…")).not.toBeInTheDocument());
    expect(screen.queryByText(/Late answer/)).not.toBeInTheDocument();
  });
});
