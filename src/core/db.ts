import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { ensureDataDir } from "./config.js";
import type { DraftRecord, IssueRecord, IssueStatus, QueueCounts, TrackedState } from "./types.js";

let db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (db) return db;
  const dir = ensureDataDir();
  const file = path.join(dir, "ires.db");
  db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;");
  migrate(db);
  return db;
}

function migrate(d: DatabaseSync) {
  d.exec(`
    CREATE TABLE IF NOT EXISTS issues (
      id TEXT PRIMARY KEY,
      repo TEXT NOT NULL,
      number INTEGER NOT NULL,
      url TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      labels_json TEXT NOT NULL DEFAULT '[]',
      language TEXT,
      stars INTEGER NOT NULL DEFAULT 0,
      comment_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      score REAL NOT NULL DEFAULT 0,
      score_reason_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL,
      ignored_reason TEXT,
      posted_comment_id TEXT,
      posted_comment_url TEXT,
      posted_at TEXT,
      tracked_state TEXT,
      active_draft_version INTEGER
    );

    CREATE TABLE IF NOT EXISTS drafts (
      id TEXT PRIMARY KEY,
      issue_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      body TEXT NOT NULL,
      feedback TEXT,
      provider TEXT NOT NULL,
      model TEXT,
      created_at TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(issue_id) REFERENCES issues(id)
    );

    CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status);
    CREATE INDEX IF NOT EXISTS idx_drafts_issue ON drafts(issue_id);
  `);
}

function rowToIssue(row: any): IssueRecord {
  return {
    id: row.id,
    repo: row.repo,
    number: row.number,
    url: row.url,
    title: row.title,
    body: row.body,
    labels: JSON.parse(row.labels_json || "[]"),
    language: row.language,
    stars: row.stars,
    commentCount: row.comment_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    fetchedAt: row.fetched_at,
    score: row.score,
    scoreReasons: JSON.parse(row.score_reason_json || "[]"),
    status: row.status as IssueStatus,
    ignoredReason: row.ignored_reason,
    postedCommentId: row.posted_comment_id,
    postedCommentUrl: row.posted_comment_url,
    postedAt: row.posted_at,
    trackedState: (row.tracked_state as TrackedState | null) ?? null,
    activeDraftVersion: row.active_draft_version ?? null,
  };
}

function rowToDraft(row: any): DraftRecord {
  return {
    id: row.id,
    issueId: row.issue_id,
    version: row.version,
    body: row.body,
    feedback: row.feedback,
    provider: row.provider,
    model: row.model,
    createdAt: row.created_at,
    isActive: Boolean(row.is_active),
  };
}

export function upsertIssue(issue: IssueRecord): void {
  const d = getDb();
  d.prepare(`
    INSERT INTO issues (id, repo, number, url, title, body, labels_json, language, stars, comment_count, created_at, updated_at, fetched_at, score, score_reason_json, status, ignored_reason, posted_comment_id, posted_comment_url, posted_at, tracked_state, active_draft_version)
    VALUES (@id, @repo, @number, @url, @title, @body, @labels_json, @language, @stars, @comment_count, @created_at, @updated_at, @fetched_at, @score, @score_reason_json, @status, @ignored_reason, @posted_comment_id, @posted_comment_url, @posted_at, @tracked_state, @active_draft_version)
    ON CONFLICT(id) DO UPDATE SET
      repo=excluded.repo, number=excluded.number, url=excluded.url, title=excluded.title, body=excluded.body,
      labels_json=excluded.labels_json, language=excluded.language, stars=excluded.stars, comment_count=excluded.comment_count,
      created_at=excluded.created_at, updated_at=excluded.updated_at, fetched_at=excluded.fetched_at,
      score=excluded.score, score_reason_json=excluded.score_reason_json, status=excluded.status,
      ignored_reason=excluded.ignored_reason, posted_comment_id=excluded.posted_comment_id, posted_comment_url=excluded.posted_comment_url,
      posted_at=excluded.posted_at, tracked_state=excluded.tracked_state, active_draft_version=excluded.active_draft_version
  `).run({
    id: issue.id,
    repo: issue.repo,
    number: issue.number,
    url: issue.url,
    title: issue.title,
    body: issue.body,
    labels_json: JSON.stringify(issue.labels),
    language: issue.language,
    stars: issue.stars,
    comment_count: issue.commentCount,
    created_at: issue.createdAt,
    updated_at: issue.updatedAt,
    fetched_at: issue.fetchedAt,
    score: issue.score,
    score_reason_json: JSON.stringify(issue.scoreReasons),
    status: issue.status,
    ignored_reason: issue.ignoredReason,
    posted_comment_id: issue.postedCommentId,
    posted_comment_url: issue.postedCommentUrl,
    posted_at: issue.postedAt,
    tracked_state: issue.trackedState,
    active_draft_version: issue.activeDraftVersion,
  });
}

export function getIssue(id: string): IssueRecord | null {
  const row = getDb().prepare("SELECT * FROM issues WHERE id = ?").get(id);
  return row ? rowToIssue(row) : null;
}

export function listIssues(statuses?: IssueStatus[]): IssueRecord[] {
  const d = getDb();
  if (!statuses || statuses.length === 0) {
    return d.prepare("SELECT * FROM issues ORDER BY fetched_at DESC").all().map(rowToIssue);
  }
  const placeholders = statuses.map(() => "?").join(",");
  return d
    .prepare(`SELECT * FROM issues WHERE status IN (${placeholders}) ORDER BY score DESC, fetched_at DESC`)
    .all(...statuses)
    .map(rowToIssue);
}

export function getQueueCounts(): QueueCounts {
  const d = getDb();
  const rows = d.prepare("SELECT status, COUNT(*) as c FROM issues GROUP BY status").all() as any[];
  const counts: QueueCounts = { pending: 0, drafting: 0, needsDraft: 0, posted: 0, ignored: 0, failed: 0 };
  for (const r of rows) {
    if (r.status === "pending_approval") counts.pending += r.c;
    if (r.status === "drafting") counts.drafting += r.c;
    if (r.status === "needs_draft") counts.needsDraft += r.c;
    if (r.status === "posted") counts.posted += r.c;
    if (r.status === "ignored") counts.ignored += r.c;
    if (r.status === "failed") counts.failed += r.c;
  }
  return counts;
}

export function setIssueStatus(id: string, status: IssueStatus, extra?: Partial<IssueRecord>): void {
  const issue = getIssue(id);
  if (!issue) return;
  upsertIssue({ ...issue, ...extra, status });
}

export function insertDraft(draft: Omit<DraftRecord, "isActive"> & { isActive?: boolean }): DraftRecord {
  const d = getDb();
  d.prepare("UPDATE drafts SET is_active = 0 WHERE issue_id = ?").run(draft.issueId);
  d.prepare(`
    INSERT INTO drafts (id, issue_id, version, body, feedback, provider, model, created_at, is_active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    draft.id,
    draft.issueId,
    draft.version,
    draft.body,
    draft.feedback,
    draft.provider,
    draft.model,
    draft.createdAt,
    draft.isActive ? 1 : 0,
  );
  d.prepare("UPDATE issues SET active_draft_version = ?, status = ? WHERE id = ?").run(
    draft.version,
    "pending_approval",
    draft.issueId,
  );
  return { ...draft, isActive: true };
}

export function getDrafts(issueId: string): DraftRecord[] {
  return getDb()
    .prepare("SELECT * FROM drafts WHERE issue_id = ? ORDER BY version ASC")
    .all(issueId)
    .map(rowToDraft);
}

export function getActiveDraft(issueId: string): DraftRecord | null {
  const row = getDb().prepare("SELECT * FROM drafts WHERE issue_id = ? AND is_active = 1").get(issueId);
  return row ? rowToDraft(row) : null;
}

export function updateActiveDraftBody(issueId: string, body: string): DraftRecord | null {
  const d = getDb();
  const active = getActiveDraft(issueId);
  if (!active) return null;
  d.prepare("UPDATE drafts SET body = ? WHERE id = ?").run(body, active.id);
  d.prepare("UPDATE issues SET status = ? WHERE id = ?").run("pending_approval", issueId);
  return getActiveDraft(issueId);
}

export function nextDraftVersion(issueId: string): number {
  const row = getDb().prepare("SELECT MAX(version) as v FROM drafts WHERE issue_id = ?").get(issueId) as any;
  return (row?.v || 0) + 1;
}
