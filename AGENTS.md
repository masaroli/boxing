## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the default five triage roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` + `docs/adr/` at the repo root). See `docs/agents/domain.md`.

### Git branching workflow

- `master` is the production branch (auto-deploys to Cloudflare Workers); never commit unreviewed work directly to `master`.
- `develop` is the integration branch for upcoming releases.
- Branch every new task off `develop` using `feature/<name>` or `bugfix/<name>`, merge tested/reviewed work into `develop`, and merge `develop` into `master` only when ready to release.

### Agent model routing

- **Planning** (`/grill-me`, `to-spec`, `to-tickets`): run on `Gemini Neon (High)`.
- **Coding & implementation** (tickets, features, bugfixes, review fixes): execute on `Gemini Hydrogen (High)`. When the active thread runs a heavier model (such as `Gemini Neon`), delegate implementation, TDD, verification, and commits to a `self` subagent (`Role: "Coding Agent"`, `Model: "Gemini Hydrogen (High)"`); when the active thread already runs `Gemini Hydrogen`, implement directly.
- **Code review** (`code-review` parallel `Standards Reviewer` and `Spec Reviewer` subagents): always invoke both `research` subagents with `Model: "Gemini Neon (High)"`.
