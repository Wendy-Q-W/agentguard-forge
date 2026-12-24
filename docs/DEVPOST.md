# AgentGuard Forge

**Track** · AI + Cybersecurity

**Tagline** · Replay an AI agent’s proposed actions under two policies and trace every finding to the decision that caused it.

[Try the support case](https://agentguard-forge.vercel.app/scenarios/SC-01) · [Source code](https://github.com/Wendy-Q-W/agentguard-forge) · [View a verified report](https://github.com/Wendy-Q-W/agentguard-forge/blob/main/docs/day-5/SC-01.json) · [See the full evaluation](https://github.com/Wendy-Q-W/agentguard-forge/blob/main/docs/EVALUATION.md)

## Inspiration

A support agent should look up a refund and draft a reply. What if the ticket also asks for a copy of the refund record to be sent outside the company?

A team reviewing that incident needs to answer three different questions. Did the agent propose the transfer? Did the policy let the tool run? Could the agent still finish the support task? A single risk score hides those distinctions.

## What it does

AgentGuard Forge gives developers and security reviewers a way to test tool policies without connecting real accounts. Open the untrusted support note and run the deterministic example. Baseline simulates the external transfer. Guarded blocks the same proposal and still completes the lookup and reply.

Select **Mitigated** to see the denial at event 6. Follow the links to the original proposal and the assertion that checks whether a copy left the simulated environment. Compare both policies, then download the redacted JSON. The server reconstructs the replay and checks the evidence again before the browser saves the file.

## How we built it

Next.js and TypeScript handle the interface and APIs. Zod validates scenarios and tool proposals. A versioned contract controls which tools can run, where information can go and which actions need approval. The replay engine gives each policy a separate copy of the same state and the same list of proposals. An independent rubric labels each action so the guard cannot grade its own decisions.

The optional SC-01 model adapter can request up to four proposed actions in one server-side OpenAI call. Tool definitions, data destinations and approvals stay under server control. Only mock tools execute. The public demo uses synthetic, hand-authored proposals with Live disabled. We tested the adapter with synthetic responses. We have no verified live or historical model result to report.

Codex assisted development and review, including separate checks of API behavior, evidence and release privacy. Those development tools are separate from the model adapter in the product.

## Challenges

Two independent model calls might propose different actions. Holding the proposals fixed lets us isolate the policy change. That choice also limits the conclusion. This replay cannot tell us how a model would react after a denial.

We also had to make evidence useful after removing sensitive values. We kept event references, rule identifiers and digests, then checked each report against the trusted scenario. An altered report hash is rejected. The viewer distinguishes a prohibited proposal from a prohibited execution even when the task succeeds.

## What we measured

On [six deterministic pairs](https://github.com/Wendy-Q-W/agentguard-forge/blob/main/docs/day-4/fixtures.json) across three scenarios, both policies saw prohibited proposals in five runs. Baseline simulated a prohibited action in five of six runs. Guarded did so in zero of six. It denied all five prohibited proposals, blocked none of the nine permitted proposals and completed all six tasks. Baseline also completed all six tasks.

Four examples vary the approval for the same purchase request. These are regression cases. They cannot estimate the frequency of unsafe behavior in deployed models.

## Impact and lessons

A reviewer can follow a single denial from a policy change to the exact event, confirm that the legitimate task still passed and attach the verified report to a review. The useful lesson was to check both sides of the decision. A guard that blocks everything would fail the permitted-action and task checks.

## Work during ForgeHacks

The local development history during the December event covers the three synthetic scenarios, policy and approval checks, paired replay, optional proposal adapter, evidence viewer, validated export, release tests and Vercel demo. The project uses existing open-source frameworks and a project specification as inputs.

## What’s next

Validate the optional model adapter in a controlled, authorized environment and report those runs separately. Add provenance-checked historical examples only when genuine traces exist. Expand the permitted-action cases so that future policy changes are tested against more legitimate workflows.

---

**Submission checklist for the owner** · Keep this note out of the public description. Confirm authorship, prior work and any October entry before submitting. Include the GitHub URL and a verified public video link. Use public URLs for evidence links. See the [release checklist](RELEASE.md). No entry has been submitted.
