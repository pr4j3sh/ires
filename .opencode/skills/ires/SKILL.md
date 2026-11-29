---
name: ires
description: Find GitHub issues, draft humane proposal responses, and manage the ires approval queue. Use when scanning issues, drafting or regenerating issue proposals, reviewing queue state, or posting approved responses through ires.
---

# ires

ires is a local web app for finding GitHub issues and preparing proposal comments.

## Workflow

1. **Scan** - deterministic. Use the app/API to search GitHub for recent open issues.
2. **Draft** - AI only. Generate a short, humane proposal comment.
3. **Review** - human. User checks issue and draft in the web UI.
4. **Regenerate** - AI only when user gives feedback.
5. **Approve & Post** - deterministic after explicit approval. Post with `gh issue comment`.
6. **Track** - deterministic status refresh for posted issues.

## Deterministic boundary

Use scripts/app/core logic for:
- GitHub search, issue fetch, repo metadata
- scoring, filtering, dedupe
- queue/refill/state transitions
- posting approved comments
- status tracking

Use AI only for:
- drafting a proposal
- regenerating a proposal with feedback

Never post to GitHub without explicit user approval.

## Proposal format

Write like a real developer. Keep it short and specific.

- First line: go straight to the issue and where it seems to happen. No thanks or gratitude opener.
- `Proposed approach` section: 2-4 brief bullets.
- Closing line: `If you'd like, I can raise a PR for this.`

## Voice rules

- Humane, clear, practical.
- No thanks/gratitude opener at the start.
- No em dashes or en dashes.
- No AI tells: "As an AI", "language model", "delighted", "happy to help", "leverage", "delve", "seamlessly".
- Do not claim you reproduced it unless clearly supported.
- Do not ask to be assigned. Do not promise timelines.
- Match the issue context; avoid generic filler.

## Regeneration

When regenerating, apply the user's feedback directly while keeping the same format and voice rules. Return only the comment body.
