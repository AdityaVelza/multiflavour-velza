# Claude Code 5-Agent Development Team Guide

A reusable, token-efficient five-agent Claude Code environment for VS Code & CLI projects (**CRM, HRMS, CMS, React.js, Next.js, Node.js, PostgreSQL, Supabase**).

---

## 1. System Architecture

```text
User Prompt (VS Code Claude Code or CLI)
     │
     ▼
Main Orchestrator (CLAUDE.md + /smart-development)
     ├── Pre-Flight: git status + usage state check
     ├── Complexity Classifier: Small | Medium | Large | Complex | Critical
     └── Context-Isolated Subagents (.claude/agents/*.md)
           ├── architect           (opus, read-only)
           ├── frontend-developer  (inherit)
           ├── backend-developer   (inherit)
           ├── qa-engineer         (haiku, read-only verification)
           └── code-reviewer       (opus, read-only review)
```

### Global vs. Project-Specific Configuration

| Scope | Location | What Lives Here |
| :--- | :--- | :--- |
| **Global (User)** | `~/.claude/settings.json`, `~/.claude/skills/` | Your personal theme (`dark`), plugin (`figma@claude-plugins-official`), and synced skills |
| **Project (This Template)** | `CLAUDE.md`, `.claude/agents/`, `.claude/skills/`, `.claude/rules/`, `.claude/settings.json`, `.claude/statusline.mjs` | Project orchestrator, 5 specialist subagents, `smart-development` skill, safety/token rules, status line, and permission guardrails |

Project-level `.claude/` and `CLAUDE.md` take precedence for project workflows without altering or duplicating your global `~/.claude/` configuration.

---

## 2. Five Agent Responsibilities

| Agent (`name`) | Model | Tools / Mode | Responsibilities & Restrictions |
| :--- | :--- | :--- | :--- |
| `architect` | `opus` | `Read, Grep, Glob, Bash` (no `Edit`/`Write`) | Architecture, affected files, DB/API relationships, reusable code, implementation plan. Read-only; no full-repo scans |
| `frontend-developer` | `inherit` | `Read, Edit, Write, Grep, Glob, Bash` | React, Next.js, TS/JS, HTML/CSS, Tailwind, UI/UX, responsive (desktop/tablet/mobile), animations, a11y, API integration. Preserves brand & functionality |
| `backend-developer` | `inherit` | `Read, Edit, Write, Grep, Glob, Bash` | Node.js, REST/GraphQL, PostgreSQL, Supabase (Auth/RLS), validation, security, perf. Preserves API contracts; no destructive DB ops |
| `qa-engineer` | `haiku` | `Read, Grep, Glob, Bash` (no `Edit`/`Write`) | Functional, unit, integration, E2E, regression, responsive, API, auth, console, build/typecheck. Honest reporting only |
| `code-reviewer` | `opus` | `Read, Grep, Glob, Bash` (no `Edit`/`Write`) | Independent security, perf, DRY, architecture, regression, prod-readiness review (`APPROVED` / `APPROVED WITH WARNINGS` / `CHANGES REQUIRED`) |

---

## 3. Agent Allocation Rules

Never launch all five agents automatically:
- **SMALL** (CSS tweak, button/text update, isolated bug): Main session directly or **1** agent (`frontend-developer` or `backend-developer`).
- **MEDIUM** (new UI component, API integration, single module): **1–2** agents.
- **LARGE** (CRM/HRMS/CMS module): **2–3** agents (`architect` -> disjoint `backend-developer`/`frontend-developer` -> `qa-engineer`).
- **COMPLEX** (major refactor, full-system/prod-readiness audit): **Up to 5** agents only when independent investigations are justified.
- **CRITICAL** (migrations, DB deletion, auth changes, prod deploy): Requires explicit human approval.

---

## 4. Token Optimization Strategy

15 rules enforced via `.claude/rules/token-and-usage-policy.md`:
- Keep `CLAUDE.md` lean; load `smart-development` procedure on demand via `SKILL.md` progressive disclosure.
- Handle trivial edits directly without spawning subagents.
- One discovery pass (`architect` or orchestrator) + inline file paths/line ranges passed to downstream subagents (never copy whole source files).
- Strict disjoint file ownership to avoid rework.
- Lightweight `haiku` for `qa-engineer`; `opus` reserved for `architect` and `code-reviewer`.
- Mandatory concise 6-section bullet reports and `maxTurns` caps on every agent.

---

## 5. Usage Monitoring & Limitations

- **Supported natively**:
  - `.claude/statusline.mjs` reads Claude Code's `stdin` JSON (`model.display_name`, `workspace.current_dir`, `context_window.used_percentage`, `cost.total_cost_usd`, `cost.total_duration_ms`, `rate_limits.five_hour.used_percentage`, and `rate_limits.seven_day.used_percentage` when present) plus live Git branch.
  - CLI commands `/context` (token breakdown), `/cost` (session cost), and `/usage` (account 5h/7d limits UI).
  - OpenTelemetry (`CLAUDE_CODE_ENABLE_TELEMETRY=1`) if exporting metrics externally.
- **Shared 2-User Team Tip**: Since 2 developers share the same 5-hour and 7-day Team quota, keep `CLAUDE.md`'s default `CONSTRAINED` allocation (1–2 agents max for routine work), and watch `5h` / `7d` in the status line. If quota gets tight, consider switching `architect` and `code-reviewer` `model:` from `opus` to `sonnet`.
- **Documented Limitation**:
  - Subagents and `CLAUDE.md` cannot programmatically poll Anthropic account quota percentages mid-turn. Never fabricate remaining quota; when unknown, follow the conservative `UNKNOWN` policy.

---

## 6. Installation Into Your CRMS (or Any) Project

Run from `c:\Users\ADMIN\Desktop\antigravity setup`:

```powershell
.\scripts\install-claude-to-project.ps1 -TargetDir "C:\path\to\your-crms-project"
```

This automatically backs up any existing `CLAUDE.md` or `.claude/` files in your CRMS folder before copying the template. Then open your CRMS folder in **VS Code** and start a new Claude Code chat.

---

## 7. Daily Usage: Orchestrator & Individual Agents

### Invoke the Orchestrator (Default)
Just describe your goal in VS Code Claude Code (or run `/smart-development <task>`):
- `"Redesign the retailer dashboard without changing functionality."`
- `"Add a new CMS module with API integration."`
- `"Audit the entire CRM for scalability, security and production readiness."`

### Explicit Overrides
- `"Use only frontend-developer to fix mobile padding on src/components/Sidebar.tsx."`
- `"Use architect and backend-developer to plan and implement the leads export API."`
- `"Perform audit only on the billing module."`
- `"Perform testing only on the auth routes."`

### Invoke a Single Agent Directly (CLI)
```powershell
claude --agent architect "Analyze src/pages/api/leads for N+1 queries without editing files."
```

---

## 8. Changing Model Assignments

Edit the `model:` field in `.claude/agents/<agent>.md`:
- `haiku` — Fastest, lowest token cost (ideal for `qa-engineer` or simple lookups).
- `sonnet` — Balanced implementation speed and capability.
- `opus` — Highest reasoning depth (ideal for `architect` and `code-reviewer`).
- `inherit` — Matches your active VS Code / CLI session model.

---

## 9. Enabling Agent Teams Later (Optional)

By default, this setup uses **isolated subagents** (lower token cost). To enable experimental Claude Code Agent Teams when multiple teammates genuinely need peer-to-peer coordination on a shared task list, add to `.claude/settings.json`:

```json
{
  "env": {
    "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1"
  }
}
```

---

## 10. Troubleshooting

| Issue | Cause | Fix |
| :--- | :--- | :--- |
| New agents don't appear in VS Code Claude Code | Session started before `.claude/agents/` was copied | Open a **New Conversation** in VS Code Claude Code |
| Status line doesn't show in VS Code / CLI | `node` not on `PATH` or `statusLine` disabled | Verify `node --version`; test `echo '{"model":{"display_name":"Sonnet"}}' \| node .claude/statusline.mjs` |
| `.env` read blocked | Intentional `permissions.deny` safeguard | Refer to secrets by env variable name only (`DATABASE_URL`, etc.) |

---

## 11. Adding a Sixth Specialist Agent

1. Create `.claude/agents/<new-role>.md` with YAML frontmatter (`name`, `description`, `tools`, `model`, `maxTurns`) and the 6-section report format.
2. Add one line describing `<new-role>` under **Specialist Subagents** in `CLAUDE.md`.
3. Open a new Claude Code session and test with `claude --agent <new-role> "Confirm role"`.
