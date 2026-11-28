import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

async function gh(args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("gh", args, {
    maxBuffer: 10 * 1024 * 1024,
    env: process.env,
  });
  return stdout.trim();
}

export interface GhSearchIssue {
  id: string;
  number: number;
  title: string;
  url: string;
  repository: { nameWithOwner: string };
  labels: { name: string }[];
  body: string;
  createdAt: string;
  updatedAt: string;
  commentsCount: number;
  assignees: { login: string }[];
}

export interface GhIssueDetails extends GhSearchIssue {
  author: { login: string } | null;
  comments: { author: { login: string } | null; body: string; createdAt: string }[];
}

export interface GhRepoMeta {
  nameWithOwner: string;
  stargazerCount: number;
  primaryLanguage: { name: string } | null;
}

let cachedUser: string | null = null;

export async function getCurrentUser(): Promise<string> {
  if (cachedUser) return cachedUser;
  const out = await gh(["api", "user", "--jq", ".login"]);
  cachedUser = out.trim();
  return cachedUser;
}

export async function searchIssues(params: {
  query: string;
  limit: number;
  sort: "created" | "updated" | "comments";
  order: "asc" | "desc";
}): Promise<GhSearchIssue[]> {
  const args = [
    "search",
    "issues",
    params.query,
    "--limit",
    String(params.limit),
    "--sort",
    params.sort,
    "--order",
    params.order,
    "--json",
    "number,title,url,repository,labels,body,createdAt,updatedAt,commentsCount,assignees",
  ];
  const out = await gh(args);
  if (!out) return [];
  return JSON.parse(out) as GhSearchIssue[];
}

export async function getIssueDetails(repo: string, number: number): Promise<GhIssueDetails> {
  const out = await gh([
    "issue",
    "view",
    String(number),
    "-R",
    repo,
    "--json",
    "number,title,url,labels,body,createdAt,updatedAt,comments,assignees,author",
  ]);
  const parsed = JSON.parse(out);
  return {
    ...parsed,
    repository: { nameWithOwner: repo },
    commentsCount: parsed.comments?.length ?? 0,
  };
}

export async function getRepoMeta(repo: string): Promise<GhRepoMeta> {
  const out = await gh([
    "repo",
    "view",
    repo,
    "--json",
    "nameWithOwner,stargazerCount,primaryLanguage",
  ]);
  return JSON.parse(out) as GhRepoMeta;
}

export async function postComment(repo: string, number: number, body: string): Promise<{ url: string; id: string }> {
  // gh issue comment prints the comment URL
  const out = await gh(["issue", "comment", String(number), "-R", repo, "--body", body]);
  // out is usually the comment URL
  const url = out.split(/\s+/).find((s) => s.startsWith("https://github.com/")) || out;
  // fetch id via gh api if possible; fallback to url
  let id = url;
  try {
    const match = url.match(/issuecomment-(\d+)/);
    if (match) id = match[1];
  } catch {}
  return { url, id };
}

export async function hasUserCommented(repo: string, number: number, login: string): Promise<boolean> {
  const details = await getIssueDetails(repo, number);
  return (details.comments || []).some((c) => c.author?.login?.toLowerCase() === login.toLowerCase());
}

export async function getIssueState(repo: string, number: number): Promise<{ state: string; assignees: string[]; comments: number }> {
  const out = await gh([
    "issue",
    "view",
    String(number),
    "-R",
    repo,
    "--json",
    "state,assignees,comments",
  ]);
  const parsed = JSON.parse(out);
  return {
    state: parsed.state,
    assignees: (parsed.assignees || []).map((a: any) => a.login),
    comments: (parsed.comments || []).length,
  };
}
