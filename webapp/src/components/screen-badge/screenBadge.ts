/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

/**
 * A short pill on a way into a screen, such as a rail row or a tab, saying the screen has something
 * for the person.
 */
export interface ScreenBadge {
  /** The pill's text: a word or a count, kept to a few characters so the label beside it still fits. */
  label: string;
  /** Why the pill is there, shown on hover and read by screen readers. Without it, there's no hover text. */
  reason?: string;
  /**
   * How the pill reads. `attention` (the default) is a filled pill: something on the screen is
   * waiting for the person. `info` is an outlined, neutral pill that only describes the screen.
   */
  tone?: "attention" | "info";
}
