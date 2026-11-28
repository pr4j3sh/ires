import { listIssues, upsertIssue } from "./db.js";
import { getCurrentUser, getIssueState } from "./github.js";

export async function refreshPostedStatuses(): Promise<{ updated: number; errors: string[] }> {
  const posted = listIssues(["posted"]);
  let updated = 0;
  const errors: string[] = [];
  let user = "";
  try { user = await getCurrentUser(); } catch {}
  for (const issue of posted) {
    try {
      const state = await getIssueState(issue.repo, issue.number);
      let tracked = issue.trackedState || "open";
      if (state.state.toLowerCase() === "closed") tracked = "closed";
      else if (user && state.assignees.map((a) => a.toLowerCase()).includes(user.toLowerCase())) tracked = "assigned";
      else tracked = "open";
      if (tracked !== issue.trackedState) {
        upsertIssue({ ...issue, trackedState: tracked as any });
        updated++;
      }
    } catch (e: any) {
      errors.push(`${issue.id}: ${e.message}`);
    }
  }
  return { updated, errors };
}
