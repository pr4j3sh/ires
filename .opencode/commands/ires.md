---
description: Scan GitHub issues, draft proposals, review, and manage ires queue
---

Use the `ires` workflow for GitHub issue proposal drafting.

- If the user wants to find issues, run `npm run dev` or use the ires web app/API to scan.
- If the user wants to draft or regenerate a proposal, use the issue context and follow the ires skill rules.
- Never post comments to GitHub without explicit user approval.
- Prefer deterministic scripts/app actions for scan, queue, posting, and status tracking; use AI only for drafting/regeneration.

User request: $ARGUMENTS
