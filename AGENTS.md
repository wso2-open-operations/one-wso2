# AGENTS.md

A map of this repository for coding agents. It says where things are and which document owns each rule. It
doesn't repeat those documents, so read the one a task touches before changing code.

## What this is

One is WSO2's internal web app: one sign-in, with a *perspective* per role (Me, People Ops, Finance, Sales and
others). The repository holds only the web app, a React single-page app. The backends live elsewhere and are
reached through URLs in the runtime config.

## Read first

| For | Read |
|---|---|
| Rules every feature follows: config, access gates, routing, data fetching, errors, time | [docs/conventions.md](docs/conventions.md) |
| What a review checks, and how severe each finding is | [REVIEW.md](REVIEW.md) |
| Setup, scripts, config keys, import aliases, the perspective model, the auth flow | [webapp/README.md](webapp/README.md) |
| The product vision and information architecture | [docs/One-Experience-Vision.md](docs/One-Experience-Vision.md) |
| Specs for single features | [docs/specs/](docs/specs/), [docs/ported-apps/](docs/ported-apps/) |

## Top level

| Path | What it holds |
|---|---|
| `webapp/` | The web app. All product code is here. |
| `docs/` | Conventions, the vision and feature specs. |
| `REVIEW.md` | Review rules. Copilot reads them through `.github/copilot-instructions.md`, CodeRabbit through `.coderabbit.yaml`. |
| `.coderabbit.yaml` | CodeRabbit settings, including its checks on wording in code, PR titles and commit messages. |
| `.github/workflows/` | `webapp-checks.yml` (type-check, lint, tests in shards) and `auto-label-assign.yml`. |

## Inside `webapp/`

| Path | What it holds |
|---|---|
| `package.json`, `.nvmrc` | Scripts and the Node version (22). |
| `vite.config.ts`, `tsconfig*.json`, `eslint.config.js` | Build, type-check and lint setup. |
| `public/config.js.example` | The runtime config template. Copy it to `public/config.js`, which is not committed. |
| `public/other-apps.js` | Links to apps outside One. |
| `scripts/` | `check-prod-pdf.mjs` and its helpers. |
| `src/` | The app's source. |

## Inside `webapp/src/`

Import through the aliases, such as `@utils/localDate`. Each folder below except `features/` has one: `@api`,
`@components`, `@config`, `@constants`, `@context`, `@hooks`, `@layouts`, `@utils`. `@features` and `@` (for
`src/`) cover the rest.

| Path | What it holds |
|---|---|
| `main.tsx`, `AppWithConfig.tsx`, `App.tsx` | Entry point, config loading, and every route. Pages are lazy-loaded in `App.tsx`. |
| `api/` | The shared HTTP helpers (`http.ts`), error types, and token handling: exchange, expiry, silent sign-in. |
| `components/` | Components shared across features, one folder each: side rail, top bar, route guards, error notice, charts, dialogs. |
| `config/` | Typed readers of the runtime config: `apiConfig.ts` for backend URLs, plus auth, theme, idle, preview features. |
| `constants/` | The perspectives (`perspectives.ts`), the app menu, and each perspective's list of apps (`*Apps.ts`). |
| `context/` | App-wide providers: auth, idle timeout, notifications, perspective, theme. |
| `hooks/` | Shared hooks: access token, signed-in user and groups, debounced value, URL view state, document title. |
| `layouts/` | The app shell (`AppLayout.tsx`) and the sign-in guard (`AuthGuard.tsx`). |
| `remotes/` | Helpers for loading a component from outside this bundle. |
| `utils/` | Small pure helpers: local dates, saving files, query state, location gate. |
| `test/` | Test setup (`setup.ts`) and shared test helpers. |
| `features/` | One folder per feature. See below. |

## Features (`webapp/src/features/`)

Most feature folders follow the same shape: `api/` for backend calls, `components/`, `pages/` for routed
screens, and `util/` for pure logic. Tests sit next to the file they cover, as `*.test.ts` or `*.test.tsx`.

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
| `rewards/`, `swag-store/`, `menu/`, `til/` | Rewards, the swag store, the meal menu, and "today I learned" posts. |
| `novera/`, `search/` | The assistant's chat window, and app-wide search. |
| `favourites/`, `pinned/`, `tour/`, `settings/`, `debug/` | App-wide pieces: favourites, pinned items, the guided tour, settings, the auth debug panel. |

Before adding a helper, look in `src/utils/`, `src/hooks/`, `src/components/` and the feature's own `util/`.
Extend what is there instead of writing a second copy.

## Commands

Run these in `webapp/`, on Node 22 (`nvm use`).

| Command | What it does |
|---|---|
| `npm install` | Installs dependencies. |
| `npm run dev` | Starts the dev server at http://localhost:3000. It needs `public/config.js`. |
| `npx tsc -b` | Type-checks. |
| `npm test` | Runs every test once with Vitest. It takes several minutes. |
| `npx vitest run <path>` | Runs the tests under one file or folder. Use this while working. |
| `npm run lint` | Runs ESLint. |
| `npm run build` | Type-checks and builds. |

## Working rules

- Read [docs/conventions.md](docs/conventions.md) before touching config, access gates, routing, data fetching
  or error handling. Its gate ladder decides what a page shows while access is unknown, denied or failed.
- Add a test with every behaviour change or bug fix, next to the code.
- Never commit `webapp/public/config.js`, `.env` files or any secret.
- This is a public repository. Describe code on its own terms: don't name other repositories or applications
  it came from, and don't put real names, emails or account data in tests, docs or comments.
  `.coderabbit.yaml` and [REVIEW.md](REVIEW.md) hold the exact rules.
- Branch off `upstream`'s latest `main` in a fork, and open the PR against `main`. Before opening it, run
  `npx tsc -b && npm test && npm run lint` in `webapp/`.
