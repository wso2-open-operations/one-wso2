# AGENTS.md

A map of this repository for coding agents. It says where things are and which document owns each rule. It
doesn't repeat those documents, so read the one a task touches before changing code. If this file and a linked
document disagree, the linked document wins.

## What this is

One is Choreo Labs' internal web app: one sign-in, with a *perspective* per role (Me, People Ops, Finance, Sales and
others). The repository holds only the web app, a React single-page app. The backends live elsewhere and are
reached through URLs in the runtime config.

**Stack:** React 19, TypeScript, Vite, Oxygen UI (`@wso2/oxygen-ui`, built on MUI) for all UI, TanStack Query
for server state, React Router v7, Asgardeo sign-in, and Vitest with Testing Library in jsdom. Don't add another
UI, state or data-fetching library.

**Terms used below:**
- **Perspective:** a role's view of the app. Perspectives are registered in `src/constants/perspectives.ts`,
  and each one's left-rail items are its `sections` there. Some perspectives build them from a
  `src/constants/*Apps.ts` file, and others list them in `perspectives.ts` itself.
- **Runtime config:** `window.config`, set by `public/config.js`. Its keys start with `ONE_WSO2_`. The host
  replaces the file per environment, so one build serves every environment.
- **Gate:** the check that decides whether a signed-in user may see a page or rail item.

**Names:** the company is Choreo Labs. The repository name, the `@wso2/*` packages and the `ONE_WSO2_` config
keys still carry the earlier name. Use them as they are, and don't rename them.

## Commands

Run these in `webapp/`, on Node 22 (`nvm use`).

| Command | What it does |
|---|---|
| `npm install` | Installs dependencies. |
| `npm run dev` | Starts the dev server at http://localhost:3000. It needs `public/config.js`. |
| `npx tsc -b` | Type-checks. |
| `npx vitest run <path>` | Runs the tests under one file or folder. Use this while working. |
| `npm test` | Runs every test once. It takes several minutes. |
| `npm run test:watch` | Runs tests in watch mode. |
| `npm run lint` | Runs ESLint. |
| `npm run build` | Type-checks and builds. `npm run preview` serves the build. |
| `npm run check:prod-pdf` | Checks that a PDF download works in a production build. |

Before opening a PR, run `npx tsc -b && npm test && npm run lint`.

What a normal result looks like:
- **Lint** reports warnings in existing code and no errors. Don't fix warnings in files you didn't change.
  Your own change must add none: run `npx eslint <the files you changed>` to check.
- **CI** (`.github/workflows/webapp-checks.yml`): a lint or test failure doesn't fail its step, so a green
  check doesn't mean the tests passed. Read the test report. A type-check failure does fail the check.

## Read first

| For | Read |
|---|---|
| Rules every feature follows: config, tokens and identity, access gates, routing, data fetching, errors, rich text and files, time, preview features | [docs/conventions.md](docs/conventions.md) |
| What a review checks, and how severe each finding is | [REVIEW.md](REVIEW.md) |
| Setup, scripts, config keys, import aliases, the perspective model, the auth flow, branching | [webapp/README.md](webapp/README.md) |
| The product vision and information architecture | [docs/One-Experience-Vision.md](docs/One-Experience-Vision.md) |
| Specs for single features | [docs/specs/](docs/specs/), [docs/ported-apps/](docs/ported-apps/) |

## Top level

| Path | What it holds |
|---|---|
| `webapp/` | The web app. All product code is here. |
| `docs/` | Conventions, the vision and feature specs. |
| `README.md` | The overview, quick start and contributing steps. |
| `REVIEW.md` | Review rules. Copilot reads them through `.github/copilot-instructions.md`, CodeRabbit through `.coderabbit.yaml`. |
| `.coderabbit.yaml` | CodeRabbit settings, including its checks on wording in code, PR titles and commit messages. |
| `.github/workflows/` | `webapp-checks.yml` (type-check, lint, tests in shards) and `auto-label-assign.yml`. |
| `LICENSE`, `.gitignore` | The Apache 2.0 license, and the ignore rules. |

## Inside `webapp/`

| Path | What it holds |
|---|---|
| `package.json`, `.nvmrc` | Scripts and the Node version (22). |
| `vite.config.ts`, `tsconfig*.json`, `eslint.config.js` | Build, test, type-check and lint setup. |
| `index.html` | Loads `config.js` and `other-apps.js` before the bundle. |
| `public/config.js.example` | The runtime config template. Copy it to `public/config.js`, which is not committed. |
| `public/other-apps.js` | Links to apps outside One. It is replaced per environment at deploy. |
| `.env.example` | The template for the few build-time values. Copy it to `.env`, which is not committed. These values ship in the bundle, so never put a secret there. |
| `scripts/` | `check-prod-pdf.mjs` and its helpers, behind `npm run check:prod-pdf`. |
| `src/` | The app's source. |

## Inside `webapp/src/`

Import through the aliases instead of relative paths that climb more than one level, for example
`@utils/localDate`. The aliases are `@api`, `@components`, `@config`, `@constants`, `@context`, `@features`,
`@hooks`, `@layouts`, `@utils`, and `@` for `src/` itself. `remotes/` and `test/` have none: use `@/remotes/…`
and `@/test/…`.

| Path | What it holds |
|---|---|
| `main.tsx`, `AppWithConfig.tsx`, `App.tsx` | The React root, the provider tree, and the route table. Some features export their routes from a `routes.tsx` that `App.tsx` includes. |
| `api/` | The shared HTTP helpers (`http.ts`), error types, and token handling: exchange, expiry, silent sign-in. |
| `components/` | Components shared across features, one folder each: side rail, top bar, error notice, charts, dialogs. `route-guards/` holds a few route guards shared by more than one page. |
| `config/` | Typed readers of the runtime config: `apiConfig.ts` for backend URLs, plus auth, theme, idle, preview features. |
| `constants/` | The perspectives and their rail sections (`perspectives.ts`), the app menu, and the lists of apps some perspectives build their sections from (`*Apps.ts`). |
| `context/` | App-wide providers: auth, idle timeout, notifications, perspective, theme. |
| `hooks/` | Shared hooks: access token, signed-in user and groups, debounced value, URL view state, document title. |
| `layouts/` | The app shell (`AppLayout.tsx`) and the sign-in guard (`AuthGuard.tsx`). |
| `remotes/` | Module Federation helpers, for loading a component from outside this bundle. |
| `utils/` | Small pure helpers: local dates, saving files, query state. `locationGate.ts` is a work-location check, not the access gate. |
| `test/` | Test setup (`setup.ts`) and shared test helpers for captured downloads and time zones. |
| `features/` | One folder per feature. See below. |

## Features (`webapp/src/features/`)

Feature folders don't share one layout. Many use `api/` (backend calls and query hooks), `components/`, `pages/`
(routed screens) and `util/` (pure logic). Others are flat, or use `utils/`, `hooks/` or a `routes.tsx`. So
list the folder you are working in and copy the layout of the files beside yours. Don't create a new
sub-folder to match another feature.

For example, `finance/cc/` has two sub-folders, `components/` and `pages/`. Everything else is a flat file
beside them: its backend calls and query hooks are in `useCc.ts` and `useCcMutations.ts`, and its pure logic is
in `cc*.ts` files. A new credit-card backend call goes in those `useCc*.ts` files. `finance/api/` and
`finance/util/` hold only what all of Finance shares, such as the Finance gate.

Tests sit next to the file they cover, as `*.test.ts` or `*.test.tsx`.

| Folder | Area |
|---|---|
| `my/` | The Me perspective: profile, banking, email groups, email signature, history, my team. |
| `people-ops/`, `org-chart/`, `leave/`, `par/`, `promotion/` | People: employees and onboarding, the org chart, leave, performance reviews, promotions. |
| `finance/` | Finance. Sub-folders: `cc/` (credit card expenses), `expense/`, `opd/`, `claims/`, `approvals/`, `masterdata/`, `mis/`, `engagement-app/`, `overview/`. |
| `banking-admin/`, `procurement/`, `subscriptions/` | Bank accounts administration, procurement requests, subscriptions. |
| `sales/` | Sales: dashboards, `cado2/`, `flight-deck/`, `meddpicc/`, smart search, call notes. |
| `csm/` | A customer success screen loaded as a remote. |
| `marketing-ops/`, `amplify/` | Marketing: campaigns, events, the calendar, email and design tools, and social amplification. |
| `security/` | Security and compliance: `grc/` and `evidence-portal/`. |
| `legal/`, `due-diligence/` | NDAs, and partner and trade-reference checks. |
| `engineering/`, `infra/`, `umt/` | Download, package and repository statistics; infrastructure requests such as GitHub repositories; product updates and release chunks. |
| `rewards/`, `swag-store/`, `menu/`, `til/` | Rewards, the swag store, the meal menu, and "Today I Learned" posts. |
| `novera/`, `search/` | The assistant's chat window, and app-wide search. |
| `favourites/`, `pinned/`, `tour/`, `settings/`, `debug/` | App-wide pieces: favourites, pinned items, the guided tour, settings, the auth debug panel. |

## Common tasks

- **Add a helper:** look first in `src/utils/`, `src/hooks/`, `src/components/` and the feature's own files.
  Extend what is there instead of writing a second copy.
- **Add a page:**
  1. Put it with the feature's other pages.
  2. Add its route in `src/App.tsx`, or in the feature's `routes.tsx` where one exists. Import the page the
     way its neighbours are imported: most are static imports, some use `lazy`.
  3. Add its menu item where the perspective's rail is defined. Find the perspective's `sections` in
     `src/constants/perspectives.ts` first. Some are built from a `src/constants/*Apps.ts` file, such as
     `financeApps.ts` for Finance, and the item goes there. Others, such as People Ops, list their items in
     `perspectives.ts` itself.
  4. Gate it at the route as well as in the rail.

  The full steps are in [webapp/README.md](webapp/README.md), under "Adding a feature to a perspective".
- **Gate a page:** each feature owns its gate, usually a hook such as `features/finance/api/useFinanceGate.ts`.
  `layouts/AuthGuard.tsx` checks sign-in only. Follow the gate ladder in
  [docs/conventions.md](docs/conventions.md): it decides what a page shows while access is not configured,
  unknown, denied or failed. Restricted items stay hidden until access is confirmed.
- **Add a backend URL:** add a reader in `src/config/apiConfig.ts`, a commented key in
  `public/config.js.example`, and a row under "Feature backends" in [webapp/README.md](webapp/README.md). When
  the key is unset, the feature shows a "not connected" notice and makes no requests.
- **Add a test:** put it next to the code. Tests use Vitest globals and Testing Library
  (`@testing-library/react` and `user-event`) in jsdom. Copy the mocking style of a test in the same folder.

## Working rules

- Read [docs/conventions.md](docs/conventions.md) before touching config, tokens or identity claims, access
  gates, routing, data fetching, error handling, rich text, links or file previews, dates and time zones, or an
  unreleased feature behind a preview flag.
- Add a test with every behaviour change or bug fix. [REVIEW.md](REVIEW.md) counts a missing one as Major.
- Start every new source file with the Apache 2.0 license header. Copy it from a neighbouring file.
- Never commit `webapp/public/config.js`, `.env` files or any secret.
- This is a public repository. Describe code on its own terms: don't name other repositories or applications
  it came from, and don't put real names, emails or account data in tests, docs or comments. The same holds
  for the PR title, the PR description and every commit message: no "ported", "lifted" or "migration" wording.
  `.coderabbit.yaml` and [REVIEW.md](REVIEW.md) hold the exact rules.
- Work in a fork. `upstream` is the remote for `wso2-open-operations/one-wso2`. Create the branch from
  `upstream/main`, rebase on it before opening the PR, push to the fork, and open the PR against upstream
  `main`. Never commit to `main` directly.
- When you add, rename or remove a top-level folder or a feature folder, update this file.
