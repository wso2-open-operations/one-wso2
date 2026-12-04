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
import { Link as RouterLink } from "react-router";
import { Link } from "@wso2/oxygen-ui";
import { rewardsPaths } from "../rewardsPaths";
import { earlierClaimNo } from "../util/claimSend";

interface LinkedClaimMessageProps {
  /** A message from the backend that may name a claim, such as "You already claimed this hackathon in RW-0009." */
  readonly message: string;
}

/** The message as it is, with the claim number it names (if any) linking to that claim. */
export default function LinkedClaimMessage({ message }: LinkedClaimMessageProps): JSX.Element {
  const claimNo = earlierClaimNo(message);
  if (!claimNo) return <>{message}</>;
  const at = message.indexOf(claimNo);
  return (
    <>
      {message.slice(0, at)}
      <Link
        component={RouterLink}
        to={rewardsPaths.claim(claimNo)}
        color="inherit"
        underline="always"
        sx={{ fontWeight: 600 }}
      >
        {claimNo}
      </Link>
      {message.slice(at + claimNo.length)}
    </>
  );
}
