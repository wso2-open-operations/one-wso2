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

import type { JSX } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { rewardsPaths } from "../rewardsPaths";
import { claimsViewCodec, openedFromList } from "../util/claimView";
import ClaimDrawer from "./ClaimDrawer";

/**
 * The `:claimNo` route under My claims: the claim drawer, opened by the address and closed back to the list.
 *
 * Closing must leave Back going out of My claims, not to the claim again and not to a second copy of the list. A
 * claim opened from the list (its link carries `fromList` in the router state) was pushed on top of the list's
 * own entry, so closing steps back onto that entry, which already holds the list's filter. A claim opened by its
 * address (a deep link, a link pasted into a new tab) has no list entry under it, and neither has one whose
 * filter was changed while it was open (that replaces the entry and drops the state), so closing replaces its
 * entry with the list. That keeps only the list's own `?status=` (a state it does not know is dropped, as the
 * list reads it as All).
 *
 * Keyed by the claim number, so going from one claim to another (Back, Forward) starts a drawer with nothing
 * left over from the last: no open question, no notice about it.
 */
export default function ClaimDrawerRoute(): JSX.Element {
  const { claimNo = "" } = useParams();
  const { search, state } = useLocation();
  const navigate = useNavigate();
  const close = () => {
    if (openedFromList(state)) {
      void navigate(-1);
      return;
    }
    const { status } = claimsViewCodec.parse(search);
    void navigate(rewardsPaths.claims({ status: status?.toLowerCase() }), { replace: true });
  };
  return <ClaimDrawer key={claimNo} claimNo={claimNo} onClose={close} />;
}
