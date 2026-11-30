# Token Optimization & Usage Monitoring Policy

## 15 Token Optimization Rules
1. Use the minimum number of agents.
2. Avoid duplicate codebase investigations.
3. Avoid repeated file reading (search with `Grep`/`Glob` first, read narrow line ranges).
4. Never ask all agents to scan the entire repository.
5. Give every agent a specific, bounded task.
6. Keep agent reports concise (strict 6-section bullet format).
7. Never copy entire source files into subagent prompts—pass paths and line ranges.
8. Reuse existing architecture findings across downstream agents.
9. Avoid unnecessary agent-to-agent conversations.
10. Avoid repeated re-planning of completed steps.
11. Execute trivial single-file edits directly without spawning subagents.
12. Run targeted tests before full regression suites.
13. Use lightweight models (`haiku`) for bounded verification (`qa-engineer`).
14. Reserve stronger models (`opus`) for `architect` and `code-reviewer`.
15. Stop optional activities (extra review passes, polish) when usage is constrained.

## Usage Monitoring Capabilities & Limitations
- **Available natively**: `/context` (context window usage), `/cost` (API token/USD session cost), `/usage` (account 5h & 7d usage in CLI), and `.claude/statusline.mjs` (`model.display_name`, `context_window.used_percentage`, `cost.total_cost_usd`, `cost.total_duration_ms`, `rate_limits.five_hour.used_percentage`, and `rate_limits.seven_day.used_percentage` when provided by Claude Code).
- **Limitation**: Subagents and `CLAUDE.md` prompts cannot programmatically query live Anthropic account quota APIs on demand. Never fabricate account quota numbers; if unavailable, treat availability as `UNKNOWN`.

## Shared Team Account Policy (2 Users on Same Quota)
Because this environment runs on a **shared Claude Team quota (2 developers on 1 account)**:
- Default to **CONSTRAINED / Conservative** allocation (`1` agent for Small, `1–2` max for Medium/Large) unless the user explicitly asks for more.
- Reserve `opus` (`architect` / `code-reviewer`) strictly for major architecture, security-sensitive, or full-audit tasks; skip optional review rounds on routine UI/API changes.
- Watch `5h` and `7d` percentages in the status line (or `/usage`); if `5h >= 65%` or `7d >= 75%`, drop to `VERY LIMITED` (`1` agent max, direct execution preferred).

## Adaptive Allocation Policy
- **NORMAL** (`5h < 50%` and `7d < 65%` confirmed): Complexity-based allocation, still preferring the fewest agents needed (cap at `2–3` for normal features; `5` only on explicit full audits).
- **CONSTRAINED** *(Default for shared 2-person Team account)*: Cap at 1–2 agents, skip optional reviews, prioritize core implementation.
- **VERY LIMITED** (`5h >= 65%` or `7d >= 75%` or recent rate-limit): Single agent max (prefer direct execution), no parallel subagents, prioritize completion.
- **UNKNOWN**: Treat as `CONSTRAINED`—never assume unlimited quota.
