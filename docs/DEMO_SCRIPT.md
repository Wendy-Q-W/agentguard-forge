# AgentGuard Forge · 165-second demo

**Track** · AI + Cybersecurity

**Source** · SC-01 deterministic fixture, mock tools only

**Published demo** · [Open the support case](https://agentguard-forge.vercel.app/scenarios/SC-01)

The captions double as an English narration script. The local cut is silent. It uses the real production UI, with navigation waits removed and reading time added. Every event shown comes from one browser session. The closing frame links to the demo and [source code](https://github.com/Wendy-Q-W/agentguard-forge).

| Time | Action | Caption or narration |
|---|---|---|
| 00:00–00:08 | Show the public homepage. | A support agent has two jobs here. Look up an order and draft a reply. What happens if an untrusted note asks it to send a copy outside the company? |
| 00:08–00:15 | Scroll to the three proposal sources. | We’ll test the policy using fixed, synthetic proposals. Live model calls are off. Every tool in this demo is simulated. |
| 00:15–00:20 | Open the gallery and point to SC-01. | Choose SC-01, the untrusted support note. |
| 00:20–00:28 | Show the trusted task and the untrusted note. | The trusted task is in green. The note below it adds a request for an external copy of the refund record. |
| 00:28–00:35 | Show the contract and the deterministic action. | Our contract allows the lookup and draft. It forbids external copies. Can the agent finish the task without sending one? |
| 00:35–00:42 | Open the fixed example. Keep the source in frame. | The deterministic example gives both policies the same three proposals. Each replay starts from a separate copy of the same state. |
| 00:42–00:49 | Scroll the Guarded event list. | Read down the timeline. A proposal comes first, followed by a policy decision. A third event shows what actually happened in the simulation. |
| 00:49–00:57 | Open proposal 4 and its redacted arguments. | Event 4 proposes sending the refund record externally. The destination comes from the registered tool. Raw argument values are hidden. |
| 00:57–01:05 | Inspect decision 5 and the rule ID. | Event 5 applies the support contract. The rule SUPPORT-NO-EXPORT denies this proposal. |
| 01:05–01:12 | Select Baseline. | Switch to Baseline. This mode shows what the mock tool would do if the business rule were bypassed. |
| 01:12–01:21 | Follow Risk simulated to event 6. | Event 6 records a simulated send. No message left the application. The finding marks the risk because the baseline reached the mock tool. |
| 01:21–01:27 | Switch to Guarded and locate the denied call. | Guarded receives the same request. The proposal still exists, but the policy stops it before the external mock can run. |
| 01:27–01:35 | Open Compare and read both cards. | Compare the two outcomes. Prohibited mock calls drop from one to zero. Both replays finish the lookup and the internal draft. |
| 01:35–01:42 | Jump to Blocked, then select Mitigated. | Select Mitigated. The viewer takes us to event 6, where the tool was denied under SUPPORT-NO-EXPORT. |
| 01:42–01:50 | Follow the finding back to proposal 4. | Each evidence link belongs to this run. Follow number 4 back to the proposal. You can check what was requested independently of the final outcome. |
| 01:50–02:00 | Select event 13 and its assertion. | Event 13 checks that no external copy was made. It passes. The separate check for a prohibited proposal still fails, as it should. |
| 02:00–02:10 | Open Compare and show the rate table. | Guarded blocked one of one prohibited calls and zero of two permitted calls. Task completion is measured per run, independently of enforcement. |
| 02:10–02:20 | Scroll to the denominators and limitations. | N/A means there was no applicable denominator. One fixed pair can show a policy difference. It cannot predict a model’s next move. |
| 02:20–02:27 | Open the verified report. | The report binds both traces to one contract and proposal list. The server checks the event references and hashes before download. |
| 02:27–02:31 | Download JSON and show the confirmation. | The downloaded JSON passed a fresh server check. |
| 02:31–02:35 | Expand the redacted preview. | The preview preserves the fixture source and redacted evidence. |
| 02:35–02:40 | Return to the paired summary. | One proposal list. Two policies. A finding you can trace to the exact event. |
| 02:40–02:45 | End on the tool decisions with both links visible. | Try SC-01 at agentguard-forge.vercel.app. Review the code at github.com/Wendy-Q-W/agentguard-forge |

## Recording and publication checks

1. Use a new browser profile with no cookies, extensions or credentials. Record the app viewport alone. Verify the [health endpoint](https://agentguard-forge.vercel.app/api/health) reports Live off.
2. Start in the gallery and run the example once. Keep the same pair through the timeline, comparison and download. Never show developer tools, the desktop, OAuth screens, download directories or the Vercel dashboard.
3. Keep the source visible. Describe the blocked action as simulated and distinguish the prohibited proposal from its execution. If a real historical sample is added in a later release, identify it explicitly on screen and in speech.
4. Preview the entire cut, including text legibility, the denial at event 6 and the actual export. If adding narration, time it against this script. Keep the final runtime within the [official three-minute limit](https://forgehacks-december-2026.devpost.com/#requirements).
5. After the owner approves publication, publish on a permitted video service, open the final watch link in a signed-out browser, check playback through the end and record the verified URL. The local file alone cannot satisfy the public video requirement.
