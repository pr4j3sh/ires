import { getActiveDraft, getIssue, setIssueStatus, upsertIssue } from "./db.js";
import { getIssueState, postComment, getCurrentUser, hasUserCommented } from "./github.js";
import type { IresConfig } from "./config.js";

export async function approveAndPost(issueId: string, config: IresConfig): Promise<{ url: string; id: string }> {
  if (!config.safety.requireApproval) {
    throw new Error("Safety: requireApproval must be true");
  }
  const issue = getIssue(issueId);
  if (!issue) throw new Error("Issue not found");
  const draft = getActiveDraft(issueId);
  if (!draft) throw new Error("No active draft to post");

  // Preflight
  const state = await getIssueState(issue.repo, issue.number);
  if (state.state.toLowerCase() !== "open") throw new Error(`Issue is not open (state=${state.state})`);
  if (config.github.excludeAssigned && state.assignees.length > 0) {
    throw new Error(`Issue is assigned to: ${state.assignees.join(", ")}`);
  }
  const user = await getCurrentUser();
  const already = await hasUserCommented(issue.repo, issue.number, user);
  if (already) throw new Error("You have already commented on this issue");

  setIssueStatus(issueId, "posting");
  try {
    const result = await postComment(issue.repo, issue.number, draft.body);
    const updated = getIssue(issueId)!;
    upsertIssue({
      ...updated,
      status: "posted",
      postedCommentId: result.id,
      postedCommentUrl: result.url,
      postedAt: new Date().toISOString(),
      trackedState: "open",
    });
    return result;
  } catch (e) {
    setIssueStatus(issueId, "failed");
    throw e;
  }
}
