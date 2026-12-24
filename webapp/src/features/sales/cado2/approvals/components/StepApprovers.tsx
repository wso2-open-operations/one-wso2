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

import { useState, type JSX } from "react";
import { IconButton, Stack, Tooltip, Typography } from "@wso2/oxygen-ui";
import { CheckIcon, CopyIcon } from "@wso2/oxygen-ui-icons-react";
import type { ApprovalStep } from "@features/sales/cado2/approvals/api/approvalTypes";

/** Marks a copy the browser refused; never an approvers list. */
const FAILED = "\u0000failed";

/**
 * What the approvers line starts with: "Will go to" in a preview (no status),
 * "Waiting on" for the step whose turn it is, "Next" for the steps after it;
 * null for a decided step, which already says who decided.
 */
function approversLead(step: ApprovalStep): string | null {
  if (step.status === "PENDING") return "Waiting on";
  if (step.status === "WAITING") return "Next";
  if (step.status == null) return "Will go to";
  return null;
}

/**
 * D206: who can approve an undecided step, so people know whom to chase.
 * The emails are the step's approval request's recipients; a copy button
 * puts them on the clipboard. Nothing when the step wasn't looked up.
 */
export default function StepApprovers({
  step,
}: {
  readonly step: ApprovalStep;
}): JSX.Element | null {
  // What the clipboard got, so a later change of approvers doesn't show a
  // stale tick; FAILED when the browser refused the write.
  const [copied, setCopied] = useState<string | null>(null);
  const status = step.approversStatus;
  const lead = approversLead(step);
  if (!status || !lead) return null;

  // A lookup that found no one is the same as nobody holding the role.
  if (status === "NONE" || (status === "FOUND" && !step.approvers?.length)) {
    return (
      <Typography
        variant="caption"
        color="warning.main"
        display="block"
        sx={{ mt: 0.5 }}
      >
        No {step.roleLabel} found. Ask an Admin to assign this role in Asgardeo.
      </Typography>
    );
  }
  if (status === "UNAVAILABLE") {
    return (
      <Typography
        variant="caption"
        color="text.secondary"
        display="block"
        sx={{ mt: 0.5 }}
      >
        Couldn't load the approvers right now.
      </Typography>
    );
  }

  const emails = step.approvers ?? [];
  const text = emails.join(", ");
  const copy = () => {
    const clear = (shown: string) =>
      window.setTimeout(
        () => setCopied((now) => (now === shown ? null : now)),
        1500,
      );
    if (!navigator.clipboard) {
      setCopied(FAILED);
      clear(FAILED);
      return;
    }
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(text);
        clear(text);
      },
      () => {
        setCopied(FAILED);
        clear(FAILED);
      },
    );
  };
  const tip =
    copied === FAILED
      ? "Couldn't copy. Select the emails and copy them."
      : copied === text
        ? "Copied"
        : "Copy emails";
  return (
    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 0.5 }}>
      <Typography
        variant="caption"
        sx={{ userSelect: "text", wordBreak: "break-word" }}
      >
        <strong>{lead}:</strong> {emails.join(", ")}
      </Typography>
      <Tooltip title={tip}>
        <IconButton
          size="small"
          aria-label={`Copy the ${step.roleLabel} approvers' emails`}
          onClick={copy}
        >
          {copied === text ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
        </IconButton>
      </Tooltip>
    </Stack>
  );
}
