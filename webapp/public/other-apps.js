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

// Addresses of the WSO2 tools One WSO2 links to but does not host, kept apart
// from config.js so they can be changed without touching the main config.
//
// This copy sets nothing, so ONE_WSO2_OTHER_APP_URLS from config.js (if any)
// stands. Each environment may replace this file with one that sets the key,
// for example:
//
//   window.config = window.config || {};
//   window.config.ONE_WSO2_OTHER_APP_URLS = {
//     "people-app": "https://people.example/",
//     netsuite: "https://netsuite.example/",
//   };
//
// It may also set ONE_WSO2_OTHER_APP_GROUPS, the Asgardeo groups that may see
// an app; an app with none is shown to everyone:
//
//   window.config.ONE_WSO2_OTHER_APP_GROUPS = {
//     netsuite: ["finance-team"],
//   };
//
// Set only those two keys. Never replace window.config with a new
// object (for example `window.config = { ONE_WSO2_OTHER_APP_URLS: … }`): that
// drops every key config.js set, and the app fails on sign-in with nothing
// pointing here.
//
// index.html loads it after config.js, so a value set here wins over one in
// config.js. The keys are the app ids in src/constants/otherApps.ts; see
// ONE_WSO2_OTHER_APP_URLS and ONE_WSO2_OTHER_APP_GROUPS in config.js.example.
