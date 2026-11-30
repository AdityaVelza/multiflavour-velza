# Development Safety Rules

These rules apply unconditionally to the Main Orchestrator and all five subagents:

1. **Git Protection First**: Always run `git status` before modifying code. Never overwrite uncommitted user work, never run `git push --force` / `git reset --hard`, and never automatically `git commit` or `git push`.
2. **Human Approval Gates**: Pause and request explicit user confirmation before:
   - Database migrations or schema-breaking changes
   - Database deletion (`DROP`, `TRUNCATE`, unfiltered `DELETE`, `migrate reset`, `supabase db reset`)
   - Production deployments or production `.env`/config changes
   - Authentication/authorization architecture changes
   - Security-sensitive modifications or destructive shell commands
3. **Strict File Ownership**: Never allow two concurrent agents to edit the same file. Serialize shared-file dependencies.
4. **Preserve Existing Contracts & Design**: Maintain existing API schemas, database integrity, brand identity, and unrelated modules unless explicitly instructed otherwise.
5. **Secret Hygiene**: Never read, print, log, or embed `.env` values, API keys, tokens, or passwords.
6. **Honest Verification**: Never report tests, builds, or checks as passing unless executed after the final edit and observed passing.
