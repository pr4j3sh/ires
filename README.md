# ires

**ires** (issue responder) is a local web app that helps you find GitHub issues, draft proposal responses, review them, and post after approval.

It is built for open source contributors who want to move faster without spamming maintainers. ires handles the repetitive parts (search, queue, dedupe, tracking) deterministically, and uses AI only for drafting and regeneration.

## What it does

- Searches GitHub for recent open issues
- Scores and queues good candidates
- Auto-drafts proposal comments
- Lets you review, regenerate with feedback, ignore, or approve
- Posts the approved comment to GitHub via `gh`
- Tracks posted issues

## Safety model

- **No auto-posting.** ires only posts when you click approve and confirm.
- **Dedupe checks.** It avoids issues already in queue/posted/ignored and checks if you already commented before posting.
- **Preflight checks.** Before posting, it rechecks that the issue is open and not unexpectedly assigned.

## Requirements

- Node.js 22+ (Node 24+ recommended)
- [`gh`](https://cli.github.com/) installed and authenticated: `gh auth login`
- [OpenCode](https://opencode.ai/) installed and configured (default AI provider)

## Quick start

```bash
git clone https://github.com/pr4j3sh/ires.git
cd ires
npm install
cp config.example.yaml config.yaml
npm run dev
```

Then open `http://localhost:3141` (or the Vite dev URL shown in terminal).

- Frontend dev server: Vite
- API server: Hono on `ui.port` (default 3141)

## Docker (local deployment)

You can run ires locally with Docker Compose.

```bash
git clone https://github.com/pr4j3sh/ires.git
cd ires
cp config.example.yaml config.yaml
docker compose up --build
```

Open `http://localhost:3141`.

### Docker notes

- **Data persistence**: SQLite is stored in the `ires-data` Docker volume (`/data` in container).
- **Config**: `./config.yaml` is mounted to `/config/config.yaml`. You can also set `IRES_CONFIG_PATH`.
- **GitHub auth**: set `GH_TOKEN` in your environment, or mount your local `~/.config/gh` into `/root/.config/gh`.
- **OpenCode auth**: the default AI provider uses OpenCode. For local Docker use, mount your host OpenCode config/auth:
  ```yaml
  volumes:
    - ${HOME}/.config/opencode:/root/.config/opencode
    - ${HOME}/.local/share/opencode:/root/.local/share/opencode
  ```
- **Alternative AI provider**: if you don't want to mount OpenCode, set `ai.provider: command` in `config.yaml` and point it to a command available in the container.

## Configuration

Copy `config.example.yaml` to `config.yaml` and adjust as needed. Environment overrides: `IRES_CONFIG_PATH`, `IRES_DATA_DIR`, `PORT`.

```yaml
github:
  search: "is:issue is:open"
  sort: created
  order: desc
  recencyDays: 30
  labelsBoost: ["help wanted", "good first issue"]
  languagesBoost: ["javascript", "typescript", "python", "rust"]
  maxComments: 8
  excludeAssigned: true
  limit: 30

queue:
  target: 10
  refillThreshold: 5
  refillBatch: 10

ai:
  provider: opencode # opencode | command
  command: null      # required when provider=command
  opencodeModel: null
```

### AI providers

- **opencode** (default): uses `opencode run` locally. OpenCode must be installed.
- **command**: OSS-friendly fallback. ires runs your command with the prompt on stdin and in `$IRES_PROMPT`. The command should print the draft comment to stdout.

Example:

```yaml
ai:
  provider: command
  command: "your-llm-cli --prompt-from-stdin"
```

## How it works

1. **Scan** - ires searches GitHub using `gh`, filters by recency/comments/assignment, scores candidates, and adds them to the queue.
2. **Auto-draft** - new queue items are drafted automatically through the configured AI provider.
3. **Review** - you review the issue and draft in the web UI.
4. **Regenerate** - if you don't like the draft, give feedback and regenerate.
5. **Approve** - confirm, and ires posts the comment via `gh issue comment`.
6. **Refill** - when the queue drops below threshold, ires scans for more.
7. **Track** - posted issues can be refreshed to see open/closed/assigned state.

## Proposal style

Drafts are intentionally short and human:

- Go straight to the issue and where it seems to happen (no thanks/gratitude opener)
- Brief proposed approach
- Close with: "If you'd like, I can raise a PR for this."

ires also applies guardrails to avoid long dashes and obvious AI-sounding phrases.

## OpenCode skill

This repo includes an OpenCode skill and command:

- `.opencode/skills/ires/SKILL.md`
- `.opencode/commands/ires.md`

You can use them in OpenCode to follow the same workflow and drafting rules.

## Run as systemd user service (local)

`install.sh` installs ires as a user systemd service. Run it again to update (pull, install, build, restart).

```bash
./install.sh
```

Useful commands:

```bash
systemctl --user status ires
journalctl --user -u ires -f
systemctl --user restart ires
systemctl --user stop ires
```

Uninstall:

```bash
systemctl --user disable --now ires
rm -f ~/.config/systemd/user/ires.service
systemctl --user daemon-reload
```

## Development

```bash
npm run dev        # run API + Vite dev server
npm run typecheck  # TypeScript checks
npm run build      # build web UI
npm start          # production server (serves built UI)
```

## Project structure

```text
src/
  core/    # deterministic logic: config, db, github, scan, score, queue, post, status
  ai/      # draft prompt, guardrails, providers
  server/  # Hono API + background draft worker
  web/     # React + Tailwind UI
.opencode/ # OpenCode skill + command
```

## License

MIT
