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
