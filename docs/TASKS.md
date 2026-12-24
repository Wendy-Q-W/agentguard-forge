# AgentGuard Forge · Engineering log

The governing specification is `../AgentGuard_Forge_Codex_Master_Build_Plan_V2_1.md` (V2.1). Use Singapore time. Read this file at each stage boundary. The original plan stays outside this repository.

## Day 1 · 2026-12-23 · Foundation

- [x] Bootstrap Next.js App Router, strict TypeScript, Tailwind, ESLint, Vitest and a Playwright configuration. No browser installation.
- [x] Define strict Zod schemas in `lib/schemas`, including separate ephemeral and persistent data, events and report shapes.
- [x] Implement Node canonical hashes and output redaction in `lib/evidence`.
- [x] Register three synthetic fixtures with pinned hashes, contracts and fixed UTC times in `lib/fixtures`.
- [x] Test fail-closed policies, trusted artifact taint and scoped approval windows in `lib/policy` and `tests/unit`.
- [x] After core tests pass, add a minimal landing page and read-only gallery in `app`.
- [x] Run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, then start the app and check `/` and `/scenarios` over localhost.

Day 1 requires a working app, validated fixtures and passing policy tests. No replay, model calls, E2E runs, validated reports or external deployment in this stage.

### Day 1 result · PASS

The tested app revision is `20ff6f0`. All 68 unit tests passed. Both routes returned HTTP 200. See [the evaluation log](EVALUATION.md) for commands, failures fixed during development and release-gate status.

## Day 2 · 2026-12-23 SGT · Started early by request

- [x] Build isolated state, fixed-time decision and mock events in `lib/replay`.
- [x] Check task outcomes, prohibited proposals and simulated executions independently in `lib/evaluation`.
- [x] Recompute pair bindings, hashes and evidence in `lib/evidence` before returning a completed report.
- [x] Accept only registered scenario and fixture identifiers at `POST /api/replay/fixture`. Prove SC-01 first.
- [x] After the fixture passes, wire a single bounded SC-01 provider request in `lib/runner` and `POST /api/runs/live`. Use server-only configuration in `.env.example`.
- [x] Add unit and integration checks in `tests`. Run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, then check production HTTP responses on loopback.
- [x] Record actual test results, source limitations and gates in [EVALUATION.md](EVALUATION.md).

SC-01 must use a single proposal list. Both modes must finish the order lookup and draft. Only the baseline may simulate sending. A rejected call must never invoke the mock. No UI, E2E or deployment changes in this stage.

### Day 2 result

- Deterministic server workflow · PASS. See [the SC-01 report](day-2-sc-01.json) and [actual checks](EVALUATION.md).
- Controlled adapter and synthetic transport tests · PASS. The two API routes are present in the production build.
- Real Live smoke · BLOCKED. No server credential was available. No Recorded data exists.
- The application at `6969e15` passed production HTTP checks. The saved artifact is also covered by the 162-test suite.

## Day 3 · 2026-12-23 SGT · Started early by request

- [x] Add server-side report revalidation under `app/api/reports/validate` and bounded post-hydration history under `lib/storage`.
- [x] Connect `app/scenarios` to the two existing POST routes. Distinguish deterministic samples, Live availability and unavailable recordings.
- [x] Build event inspection, finding links and strictly paired comparisons under `app/runs`, `app/compare`, `components` and `lib/evaluation`.
- [x] Implement report preview and revalidated JSON download under `app/reports`. Block malformed, tampered and mixed-source evidence.
- [x] Exercise a real no-key browser journey, refresh, empty history, failure and narrow-screen behavior in `tests/e2e` with Playwright.
- [x] Run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` and `npm run test:e2e`. Record evidence and remaining gates in `docs/EVALUATION.md`.

The priority is SC-01 from the landing page through a verified download. Use only synthetic tools. Preserve the Day 2 report as a regression sample.

### Day 3 result

- SC-01 deterministic UI and verified JSON download · PASS. See the [browser download](day-3/SC-01.json), [comparison](day-3/comparison.png) and [evaluation](EVALUATION.md).
- Production no-key Playwright · 8/8 passed. Vitest · 177/177 passed. Lint, typecheck and build passed.
- Source isolation checks passed for available paths. A genuine Live smoke test and historical Recorded playback remain blocked by missing inputs. No public release took place.

## Day 4 · 2026-12-23 SGT · Started early by request

- [x] Complete safe read endpoints in `app/api`, constrain request handling in `lib/runner` and verify site headers from `next.config.ts`.
- [x] Exercise policy, approval, data-flow, metric, provenance, timeout and budget boundaries under `tests`.
- [x] Scan tracked text, production assets, local HTTP responses and downloads for sensitive markers. Keep all Live calls disabled for browser and deployment tests.
- [x] Run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` and `npm run test:e2e` on the final application.
- [x] Deploy a minimal Vercel application with no credentials and check the public URL, fixture replay and report validation.
- [x] Write `README.md` and record evidence and remaining limitations in `docs/EVALUATION.md`.

### Day 4 result

- Local production acceptance · PASS. Strict checks, 204 Vitest tests, nine no-key Playwright cases and a fresh build from the deployable source subset passed.
- [Six-pair evaluation](day-4/fixtures.json) · PASS. See [observations and boundaries](EVALUATION.md) and [the README](../README.md).
- [Public Demo](https://agentguard-forge.vercel.app) · PASS on 2026-12-24. Anonymous production Playwright passed twice after one route timeout. The [downloaded report](day-4/sc-01-public.json) passed independent production verification.
- Genuine Live and Recorded samples remain unavailable. Public repository, video and competition submission remain unverified.

## Day 5 · 2026-12-24–25 SGT · P0 freeze

Application code is frozen at the revision deployed on Day 4. No feature additions. Only release blockers can justify a runtime change.

- [x] Match CLI identity, the local link, the target project and its active deployment. Verify the enabled plugin and use its skills.
- [x] Confirm [MCP authentication](RELEASE.md#vercel-verification) in a fresh process and verify all four read-only calls against the official endpoint.
- [x] Recheck official eligibility, deadlines, submission and sponsorship rules in `docs/RELEASE.md`.
- [x] Confirm anonymous SC-01 reproduction, privacy and downloaded evidence. Run lint, typecheck, Vitest, production build, release scan and Playwright checks.
- [x] Complete the English README, public screenshots, `docs/DEVPOST.md` and the timed `docs/DEMO_SCRIPT.md`. Keep any local film separate from the deployable source.
- [x] Record the gate results, unsupported claims and remaining human steps. Keep the unpublished video and submission under owner control.
- [x] Publish the [reviewed GitHub snapshot](https://github.com/Wendy-Q-W/agentguard-forge) with owner authorization. Check anonymous reads, a fresh clone, production build, tests and all six deterministic pairs.

[Gate record](RELEASE.md) · [Evaluation](EVALUATION.md) · [Devpost draft](DEVPOST.md) · [Script](DEMO_SCRIPT.md)

Gates 1–9 passed for the stated scope. Gate 10 remains blocked on public video playback and the official submission receipt. Real Live and Recorded results remain unavailable.
