import type { IssueRecord } from "../core/types.js";

function baseRules(): string {
  return [
    "Write like a real human developer commenting on GitHub.",
    "Be specific to the issue. Keep it short and practical.",
    "Do not use em dashes or en dashes. Use commas, periods, or hyphens only when needed.",
    "Do not say 'As an AI', 'language model', 'delighted', 'happy to help', or similar canned phrases.",
    "Never start the comment with thanks, thank you, appreciation, or similar gratitude openers.",
    "Do not claim you reproduced it unless the issue text clearly shows steps and you are certain; be honest.",
    "Do not ask to be assigned. Do not promise timelines.",
    "Format:",
    "1) One short opening line that goes straight to the issue and where it seems to happen. No gratitude opener.",
    "2) A brief 'Proposed approach' section with 2-4 short bullet points.",
    "3) A polite closing line: 'If you'd like, I can raise a PR for this.'",
    "Return only the comment body, no extra wrappers or explanations.",
  ].join("\n");
}

function issueContext(issue: IssueRecord): string {
  return [
    `Repository: ${issue.repo}`,
    `Stars: ${issue.stars}`,
    `Language: ${issue.language || "unknown"}`,
    `Issue #${issue.number}: ${issue.title}`,
    `URL: ${issue.url}`,
    `Labels: ${issue.labels.join(", ") || "none"}`,
    `Comments: ${issue.commentCount}`,
    `Created: ${issue.createdAt}`,
    "",
    "Issue body:",
    issue.body?.slice(0, 4000) || "(no body)",
  ].join("\n");
}

export function buildDraftPrompt(issue: IssueRecord): string {
  return [
    "Draft a GitHub issue comment proposal for this issue.",
    "",
    baseRules(),
    "",
    "Issue context:",
    issueContext(issue),
  ].join("\n");
}

export function buildRegenPrompt(issue: IssueRecord, previousDraft: string, feedback: string): string {
  return [
    "Regenerate this GitHub issue comment proposal based on feedback.",
    "",
    baseRules(),
    "",
    "Feedback to apply:",
    feedback,
    "",
    "Previous draft:",
    previousDraft,
    "",
    "Issue context:",
    issueContext(issue),
  ].join("\n");
}
