# Self-healing shop

A small Next.js app on GitHub Pages. When a page throws in a visitor's browser, the error is collected, an AI writes a fix, a PR is opened, CI and a second AI review it, and the PR is merged only if every gate passes. The merge redeploys the site.

```
browser error ─▶ GlitchTip ─webhook/poll─▶ fixer ─▶ AI fix in a git worktree ─▶ lint/typecheck/test/build
                                                                                 │
             GlitchTip issue resolved ◀─ merge ◀─ policy gate ◀─ AI review ◀─ CI ◀─ PR
                                     └─▶ Pages redeploys
```

All open source:

| Part | Tool |
|---|---|
| App | Next.js 16 (static export) |
| Error collection | GlitchTip, through `@sentry/browser` |
| AI fix | Ollama (open model), the Anthropic API, or Claude Code on your subscription |
| AI review | PR-Agent (MIT) in Docker, or Claude Code |
| CI security checks | Semgrep, gitleaks, `pnpm audit` |

## Planted bugs

The home page links to 4 pages, each with one bug:

| Page | Bug | Error type |
|---|---|---|
| `/bugs/render` | Click "Show profile": reads `profile.displayName` of a user with no profile | Render crash, caught by `global-error.tsx` |
| `/bugs/click` | "Add to cart" calls `.toFixed` on a string price | Event handler throws |
| `/bugs/async` | Fetches `product.json` instead of `products.json` | Unhandled promise rejection |
| `/bugs/loop` | `i <= tags.length` loop | TypeError in `useEffect` |

## Setup

```sh
pnpm install
cp .env.example .env               # then set GLITCHTIP_SECRET_KEY=$(openssl rand -hex 32)
docker compose up -d               # GlitchTip on http://localhost:8000
./scripts/bootstrap-glitchtip.sh   # admin user, token, project, DSN, webhook alert → .env
```

GitHub (once):

```sh
gh repo create <name> --public --source . --push
gh api -X POST repos/{owner}/{repo}/pages -f build_type=workflow
gh variable set NEXT_PUBLIC_SENTRY_DSN --body "$(grep ^NEXT_PUBLIC_SENTRY_DSN .env | cut -d= -f2-)"
```

Set `SITE_URL=https://<user>.github.io/<repo>/` in `.env`.

Pick an AI provider in `.env`:
- `AI_PROVIDER=ollama`: run `docker compose --profile ollama up -d`, then `docker compose exec ollama ollama pull qwen2.5-coder:7b`.
- `AI_PROVIDER=anthropic`: set `ANTHROPIC_API_KEY`.
- `AI_PROVIDER=claude-code`: uses the logged-in `claude` CLI.

Run the fixer:

```sh
node --env-file=.env fixer/index.mjs
```

Open the site, trigger a bug, and watch the fixer log, GitHub PRs and GlitchTip.
To keep a log: `node --env-file=.env fixer/index.mjs | tee fixer/fixer.log`.

## The merge gate (`fixer/policy.mjs`)

A PR is merged only when **all** of these hold:
- CI passes: lint, typecheck, tests, build, Semgrep, gitleaks, `pnpm audit`.
- The AI review reports no security concern and no possible bug.
- The diff is at most 5 files and 200 lines.
- The diff touches nothing outside app code and tests: `.github/`, `package.json`, the lockfile, config files, `fixer/`, `scripts/`, `.env*`.

Otherwise the PR stays open with a comment listing the reasons, and the GlitchTip issue gets a note.

## Security notes

- **Error reports are untrusted.** Anyone can send events to a public DSN, and that text reaches the AI prompt. Mitigations:
  - The prompt marks the text as untrusted and caps its length.
  - The AI can only write files under `app/`, `lib/`, `components/` and `__tests__/`.
  - Source maps are only fetched from `SITE_URL`.
  - Every PR still has to pass CI, Semgrep and the review gate.
- **Merges run as your `gh` user.** For stricter control, add branch protection that requires the CI checks.
- **`GLITCHTIP_ALLOW_PRIVATE_IPS=True`** in `docker-compose.yml` lets the webhook reach the fixer on localhost. Turn it off if GlitchTip is exposed to other people.
- **Source maps are public** (`productionBrowserSourceMaps`). That is fine for open source code.

## Collecting errors from real visitors

The DSN points at `localhost:8000`, so only your own browser can report errors. Chrome first asks to allow "local network access" for the site: allow it, or reports stay pending. Reports go to `...envelope/?glitchtip_key=` rather than the default `?sentry_key=` URL, which ad blockers drop. For real visitors, put GlitchTip behind a public HTTPS URL, for example a small VPS with Caddy. Then set `GLITCHTIP_DOMAIN` and update the repo variable `NEXT_PUBLIC_SENTRY_DSN`.

## Operating

- `fixer/state.json` records each handled issue: `merged`, `blocked` or `failed`. Delete an entry to retry that issue.
- Tests: `pnpm test` (app) and `pnpm test:fixer` (fixer logic).
