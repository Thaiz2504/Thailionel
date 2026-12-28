<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project skill routing

Use the skills in `.agents/skills` when their subject matches the task. Load the relevant `SKILL.md` and its required references; do not load every skill for every change. Source revisions and licenses for the additional engineering skills are recorded in `docs/agent-skills.lock.json`. The routing rationale is in `docs/engineering-skills.md`.

- **Framework:** Read the installed Next.js documentation first. `react-best-practices` and `composition-patterns` guide React/Next.js performance and component APIs. Keep framework-specific examples aligned with the installed version; do not add dependencies or rewrite existing state management solely to match an example.
- **Design:** Impeccable is the primary UI review workflow. `design-taste-frontend` provides visual direction, and Unslop provides a focused simplification pass. Preserve the coastal identity and working application flows in `DESIGN.md`; report unresolved findings instead of declaring every design rule satisfied.
- **Motion:** Emil, mobile-native, animation-performance, review-animations, interrupt-ui and the applicable GSAP skills guide interaction work. GSAP remains the existing animation runtime; preserve scope, cleanup, keyboard behavior and reduced-motion handling.
- **Development:** Use `systematic-debugging` to reproduce and identify the cause of a bug. Use `test-driven-development` for behavioral changes, and `verification-before-completion` before claiming a result. Keep routine, already-authorized reversible work moving; do not introduce unnecessary approval stops or mandatory delegation.
- **Browser checks:** Keep the established Chrome/API-fixture suite (`npm run test:browser`). The `playwright-cli` skill adds guidance for interactive browser investigation when the CLI is available. A skill installation does not install the CLI executable or browser binaries; verify tool availability before using it and distinguish fixture checks from production checks.
- **Database:** Use `supabase-postgres-best-practices` for SQL, migrations, connection pooling and Postgres reviews. This project uses Neon/PostgreSQL and Better Auth; the skill is not an instruction to change database or authentication providers. Apply Supabase-specific advice only to Supabase code that is actually in scope.
- **Defensive review:** Use Trail of Bits `sharp-edges` for error-prone APIs, configuration validation and unsafe defaults. Limit findings to evidence from the reviewed paths; installation and a partial review are not a completed security audit.

Run checks appropriate to the actual change. `npm run verify` covers format, lint, TypeScript, unit tests, build and the Chrome browser suite; database integration checks are separate (`npm run test:db`, `npm run test:int`). State which checks ran and any limits on the result.
