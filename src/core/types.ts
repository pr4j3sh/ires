export type IssueStatus =
  | "discovered"
  | "needs_draft"
  | "drafting"
  | "pending_approval"
  | "approved"
  | "posting"
  | "posted"
  | "ignored"
  | "failed";

export type TrackedState = "open" | "assigned" | "closed" | "no_response" | "unknown";

export interface IssueRecord {
  id: string; // owner/repo#number
  repo: string;
  number: number;
  url: string;
  title: string;
  body: string;
  labels: string[];
  language: string | null;
  stars: number;
  commentCount: number;
  createdAt: string;
  updatedAt: string;
  fetchedAt: string;
  score: number;
  scoreReasons: string[];
  status: IssueStatus;
  ignoredReason: string | null;
  postedCommentId: string | null;
  postedCommentUrl: string | null;
  postedAt: string | null;
  trackedState: TrackedState | null;
  activeDraftVersion: number | null;
}

export interface DraftRecord {
  id: string;
  issueId: string;
  version: number;
  body: string;
  feedback: string | null;
  provider: string;
  model: string | null;
  createdAt: string;
  isActive: boolean;
}

export interface ScanResult {
  scannedAt: string;
  query: string;
  found: number;
  added: number;
  drafted: number;
  skipped: number;
  errors: string[];
}

export interface QueueCounts {
  pending: number;
  drafting: number;
  needsDraft: number;
  posted: number;
  ignored: number;
  failed: number;
}
