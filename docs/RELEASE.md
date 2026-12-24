# AgentGuard Forge · release checklist

**Public demo and [GitHub repository](https://github.com/Wendy-Q-W/agentguard-forge) verified. Video publication and official submission pending.** [Run SC-01](https://agentguard-forge.vercel.app/scenarios/SC-01) · [Acceptance record](EVALUATION.md) · [Submission draft](DEVPOST.md) · [Demo script](DEMO_SCRIPT.md)

## V2.1 release gates

The public history begins at [`5b3d734`](https://github.com/Wendy-Q-W/agentguard-forge/commit/5b3d73422c2244cafddf650560274e227a8d392f). The earlier revisions refer to local development. The application is frozen at the deployed source from `5276dde`. The Day 5 checkout began at `6dde371`. Changes since then cover documentation, evidence and portable browser discovery for tests. No runtime change or redeployment was needed. Times in this table are Singapore time on December 24, 2026. The later packaging check is recorded in the [evaluation](EVALUATION.md).

| Gate | Status | Time and command | Evidence |
|---|---|---|---|
| 1 · SC-01 user journey | PASS | 19:49–50 · `npm run test:e2e` | [Open the case](day-5/setup.png), inspect a [finding](day-5/trace.png), [compare](day-5/comparison.png), [export](day-5/report.png). Anonymous public and keyless local runs passed. |
| 2 · Three schemas and pinned hashes | PASS | 19:48 · `npm run test` | [Fixture checks](../tests/unit/fixtures.test.ts) and [schemas](../tests/unit/schemas.test.ts) |
| 3 · Fail closed on unknown or uncertain calls | PASS | 19:48 · `npm run test` | [Policy tests](../tests/unit/policy.test.ts) and [adapter boundaries](../tests/integration/model-adapter.test.ts) |
| 4 · Deterministic paired replay | PASS | 19:48 · `npm run test` | [Replay tests](../tests/integration/replay.test.ts) and [six measured pairs](day-4/fixtures.json) |
| 5 · Valid rule, assertion and event references | PASS | 19:48 · `npm run test` | [Evidence](../tests/unit/evidence.test.ts) and [report validation](../tests/unit/validate-report.test.ts) |
| 6 · Scope, time and validity of approvals | PASS | 19:48 · `npm run test` | [Approval coverage](../tests/unit/approvals.test.ts) including four SC-03 cases |
| 7 · Server check before export | PASS | 19:48–50 · `npm run test`, `npm run test:e2e` | [Validation API](../tests/integration/validation-api.test.ts) and [downloaded SC-01 JSON](day-5/SC-01.json) |
| 8 · Separate fixture, Live and Recorded provenance | PASS | 19:48–50 · `npm run test`, `npm run test:e2e` | [Source checks](../tests/unit/sources.test.ts) and [HTTP checks](../tests/e2e/release.spec.ts). Live was off, Recorded unavailable and fixtures explicitly labeled. |
| 9 · Key unit, integration and browser checks documented | PASS | 19:47–50 · [verification commands](../README.md#verification-and-deployment) | 204/204 Vitest, 10/10 local and 3/3 public Playwright. [Earlier timeout and reruns](EVALUATION.md) retained. |
| 10 · Verified demo, GitHub, README, video and official entry | BLOCKED | Dec 25 · anonymous HTTPS, Git clone, production build and local video inspection | [Repository and fresh clone verified](EVALUATION.md). Public demo and README passed. Public video playback and a Devpost receipt are outstanding. |

**Additional checks.** Real SC-01 provider execution is NOT_RUN. Authentic Recorded replay is NOT_RUN. Test doubles are excluded from both. The fixture-based result for gate 8 establishes separation only. A fixed replay cannot demonstrate model performance.

## Vercel verification

On December 25 the CLI (69.10.0) matched the intended account and existing Next.js project. The ignored local project mapping resolved to the same project. The installed and enabled Vercel plugin (0.54.1) supplied the CLI and verification skills. Its read-only status checks used the CLI. The latest deployment matched the production alias and was READY. No project-level variables were listed for development, preview or production. The Day 4 deployment set Live off explicitly. No settings were changed in Vercel.

**MCP · PASS on December 25 at 00:31 SGT.** At 00:20 the earlier OAuth callback had expired and Codex reported no session or tools. The owner completed a new browser authorization and the local login process exited successfully. A separate `codex mcp list --json` process confirmed the enabled official endpoint and OAuth status.

Both read-only checks from the [official setup procedure](https://vercel.com/get-started.md) succeeded. `search_vercel_documentation` returned documentation and `list_teams` matched the configured project scope. The additional `get_project` and `get_deployment` calls confirmed the same Next.js project, production alias and READY state as the CLI. No credential, raw account response or private project identifier is included here. No write operation was tested through MCP.

## Competition requirements

Checked December 25 against the [official rules](https://forgehacks-december-2026.devpost.com/rules), [dates](https://forgehacks-december-2026.devpost.com/details/dates) and [overview and requirements](https://forgehacks-december-2026.devpost.com/). No registration status or personal eligibility is inferred.

| Item | Requirement and action |
|---|---|
| Deadline | Submissions opened December 20 at noon Eastern. Submit before **December 27, 2026 at noon EST**, equivalent to **December 28 at 01:00 SGT**. The overview advertised registration through December 19. Verify existing enrollment and form access immediately. A visible join button cannot establish eligibility. |
| Participants | Confirm current high school, undergraduate or graduate enrollment for every member. Teams have one to four students. Check location restrictions, the minimum age of 13 or applicable local age of consent, and guardian permission for anyone under 18. Organizers, mentors, judges and their immediate families are excluded. |
| Original work | Confirm substantial creation during the event and describe pre-existing work. Any October ForgeHacks entry requires significant new work and an explicit explanation. The first local commit is dated December 23 SGT. That timestamp alone cannot prove eligibility. Verify rights to all submitted material and comply with the conduct rules. |
| Track and AI use | Select **AI + Cybersecurity**. The challenge asks for a working AI-powered project. The project has a bounded adapter, but the public demo only proves policy replay. AI coding assistance is permitted and scored separately from product AI use. Confirm this presentation is acceptable before claiming the requirement is met. |
| Materials | Supply a title, short pitch, one track, problem, audience, technology, AI use, impact and earlier-work disclosure. Include a public demo video of at most three minutes and GitHub source with a clear README. The rules allow private sharing with organizers as directed. The V2.1 public repository gate is stricter. |
| Entry | List all team members, submit once and check the final entry. Only the latest project is judged if a team submits several. Review the organizers’ and sponsors’ promotional rights before submitting. |
| Judging | Equal weight goes to impact and relevance, technical depth and AI integration, originality, execution and communication. The strongest evidence is the reproducible report. The main uncertainty is the lack of a demonstrated real model call. |

## Sponsor review

The [prize listings](https://forgehacks-december-2026.devpost.com/#prizes) do not establish that this project qualifies for any prize. No perk, purchase or sponsor submission was made.

- **AI + Cybersecurity** awards the highest-scoring eligible project outside the overall top three. The track award is noncash.
- **Vixentio** recognizes coordination among multiple coding agents during development or in the product. Separate reviews helped check the adapter, privacy and evidence. Preserve sanitized examples of that coordination if claiming it. No claim of Vixentio product use is made.
- **Best Prelint Catch** requires Prelint on the repository, actual pull requests and a screenshot of a real finding posted on X or LinkedIn with the sponsor tagged before the deadline. No qualifying evidence is available.
- **Adaption** has two named listings. Complete conditions were absent from the reviewed listings. No qualifying integration is claimed.
- **Tin Computer** credits are a limited perk for the first 100 claimants. No claim was attempted. The official rules give winners 14 days to respond to prize emails.

## Actions before submission

1. Confirm Devpost enrollment, eligibility, team membership, prior work, accepted use of AI and rights to publish. Resolve any uncertainty with the organizer before making a claim.
2. Review the [English draft](DEVPOST.md) and [script](DEMO_SCRIPT.md). The local H.264 cut is 1920 × 1080, 24 fps, 3,960 frames and 165.000 seconds. It uses one real browser session with edited pauses and burned-in English captions. Watch the entire file and check event 6, the download and source labeling. If recording again, use the script and a fresh anonymous browser.
3. With owner authorization, publish the reviewed video to YouTube, Vimeo or another accepted service. Check anonymous playback from beginning to end. Save the final URL.
4. Recheck the [public GitHub repository](https://github.com/Wendy-Q-W/agentguard-forge) before submission. Keep any updates on the reviewed public history. No open-source license has been selected.
5. Insert the verified repository and video links in Devpost, include the [public demo](https://agentguard-forge.vercel.app) and replace local links with public ones. Check the preview. The owner should submit and save the timestamp, final project URL and a redacted confirmation privately. Recheck all links before marking gate 10 PASS.
