import crypto from "node:crypto";
import type { IresConfig } from "./config.js";
import { getIssue, upsertIssue, listIssues } from "./db.js";
import { getRepoMeta, searchIssues, getCurrentUser, hasUserCommented } from "./github.js";
import { scoreIssue } from "./score.js";
import type { IssueRecord, ScanResult } from "./types.js";

export function buildSearchQuery(config: IresConfig): string {
  // Keep user-provided search terms, but strip qualifiers we control via flags.
  return config.github.search
    .replace(/\bis:issue\b/gi, "")
    .replace(/\bis:open\b/gi, "")
    .replace(/\bis:closed\b/gi, "")
    .replace(/\bno:assignee\b/gi, "")
    .replace(/\bcreated:\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function scanIssues(config: IresConfig, targetAdd: number): Promise<ScanResult> {
  const query = buildSearchQuery(config);
  const since = new Date(Date.now() - config.github.recencyDays * 24 * 60 * 60 * 1000);
  const created = `>=${since.toISOString().slice(0, 10)}`;
  const effectiveQuery = [query, "state:open", config.github.excludeAssigned ? "no:assignee" : "", `created:${created}`].filter(Boolean).join(" ");
  const result: ScanResult = { scannedAt: new Date().toISOString(), query: effectiveQuery, found: 0, added: 0, drafted: 0, skipped: 0, errors: [] };
  let currentUser = "";
  try {
    currentUser = await getCurrentUser();
  } catch (e: any) {
    result.errors.push(`Failed to get GitHub user: ${e.message}`);
  }

  let candidates;
  try {
    candidates = await searchIssues({
      query,
      limit: config.github.limit,
      sort: config.github.sort,
      order: config.github.order,
      state: "open",
      noAssignee: config.github.excludeAssigned,
      created,
    });
  } catch (e: any) {
    result.errors.push(`Search failed: ${e.message}`);
    return result;
  }

  result.found = candidates.length;
  const repoMetaCache = new Map<string, { stars: number; language: string | null }>();

  for (const c of candidates) {
    if (result.added >= targetAdd) break;
    const repo = c.repository.nameWithOwner;
    const id = `${repo}#${c.number}`;
    try {
      const existing = getIssue(id);
      if (existing) {
        result.skipped++;
        continue;
      }
      if (c.commentsCount > config.github.maxComments) {
        result.skipped++;
        continue;
      }
      if (config.github.excludeAssigned && c.assignees && c.assignees.length > 0) {
        result.skipped++;
        continue;
      }
      if (currentUser) {
        const commented = await hasUserCommented(repo, c.number, currentUser).catch(() => false);
        if (commented) {
          result.skipped++;
          continue;
        }
      }

      if (!repoMetaCache.has(repo)) {
        try {
          const meta = await getRepoMeta(repo);
          repoMetaCache.set(repo, { stars: meta.stargazerCount, language: meta.primaryLanguage?.name || null });
        } catch {
          repoMetaCache.set(repo, { stars: 0, language: null });
        }
      }
      const meta = repoMetaCache.get(repo)!;
      const labels = (c.labels || []).map((l) => l.name);
      const scored = scoreIssue(
        {
          labels,
          language: meta.language,
          stars: meta.stars,
          commentCount: c.commentsCount,
          createdAt: c.createdAt,
          hasHelpWanted: labels.some((l) => l.toLowerCase() === "help wanted"),
          hasGoodFirstIssue: labels.some((l) => l.toLowerCase() === "good first issue"),
        },
        config,
      );

      const issue: IssueRecord = {
        id,
        repo,
        number: c.number,
        url: c.url,
        title: c.title,
        body: c.body || "",
        labels,
        language: meta.language,
        stars: meta.stars,
        commentCount: c.commentsCount,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        fetchedAt: new Date().toISOString(),
        score: scored.score,
        scoreReasons: scored.reasons,
        status: "needs_draft",
        ignoredReason: null,
        postedCommentId: null,
        postedCommentUrl: null,
        postedAt: null,
        trackedState: "open",
        activeDraftVersion: null,
      };
      upsertIssue(issue);
      result.added++;
    } catch (e: any) {
      result.errors.push(`${id}: ${e.message}`);
    }
  }

  return result;
}
