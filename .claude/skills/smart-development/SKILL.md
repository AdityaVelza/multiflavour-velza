---
name: smart-development
description: >-
  Default orchestration workflow for CRM, HRMS, CMS, React/Next.js, Node.js,
  PostgreSQL, and Supabase tasks. Automatically classifies task complexity,
  checks git status and usage state, allocates the minimum necessary specialist
  subagents, prevents file conflicts, and produces a consolidated report.
---

# Smart Development Orchestrator

Use this workflow for general development requests (e.g., *"Redesign the retailer dashboard without changing functionality"*, *"Add a new CMS module with API integration"*, *"Audit the entire CRM for scalability, security and production readiness"*).

## Step 1: Pre-Flight & Explicit Override Check
1. Check `git status` before planning or editing so uncommitted user changes are preserved.
2. Check if the user gave an explicit override:
   - `Use only <agent>` / `Use <agent1> and <agent2>` / `Use all five agents`
   - `Perform implementation only` / `Perform audit only` / `Perform testing only`
   Honor explicit overrides subject to safety rules in `.claude/rules/development-safety.md`.
3. Assess resource availability (`NORMAL`, `CONSTRAINED`, `VERY LIMITED`, or `UNKNOWN` -> conservative).

## Step 2: Classify Complexity & Select Minimum Agents
- **Trivial / Single-File Fix**: Handle directly in the main session without spawning subagents.
- **SMALL**: 1 specialist (`frontend-developer` or `backend-developer`).
- **MEDIUM**: 1–2 specialists (e.g., `frontend-developer` + `qa-engineer`, or `architect` -> developer).
- **LARGE**: 2–3 specialists (`architect` plan -> disjoint `backend-developer` / `frontend-developer` -> `qa-engineer`).
- **COMPLEX**: Up to 5 specialists only when independent investigations justify the cost.
- Under `CONSTRAINED` / `VERY LIMITED` usage, cap at 1–2 agents (or 1), skip optional reviews, and prioritize core execution.

## Step 3: Execute with Shared Findings & Disjoint Ownership
- Perform **one** targeted discovery pass (or `architect` brief) and inline exact file paths, line ranges, and contracts into downstream subagent prompts.
- Enforce **one writer per file**. Run sequential turns if two agents touch the same file.
- Keep subagents in isolated context by default; use Agent Teams only when parallel peers genuinely must communicate across independent workstreams.

## Step 4: Verify & Consolidate
- Run targeted tests/typecheck first (via `qa-engineer` or direct command when trivial). Never claim unexecuted checks passed.
- Output one concise final report including real **AGENT STATUS**:
  - Architect: Working / Idle / Completed
  - Frontend: Working / Idle / Completed
  - Backend: Working / Idle / Completed
  - QA: Working / Idle / Completed
  - Reviewer: Working / Idle / Completed
