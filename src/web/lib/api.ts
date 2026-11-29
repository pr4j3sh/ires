import type { DraftRecord, IssueRecord, QueueCounts, ScanResult } from "@core/types";

async function request<T>(url: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(opts?.headers || {}) },
    ...opts,
  });
  if (!res.ok) {
    const text = await res.text();
    let msg = text;
    try { msg = JSON.parse(text).error || msg; } catch {}
    throw new Error(msg || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  queue: () => request<{ issues: IssueRecord[]; counts: QueueCounts; active: number; target: number }>("/api/queue"),
  tracked: () => request<{ issues: IssueRecord[] }>("/api/tracked"),
  issue: (id: string) => request<{ issue: IssueRecord; drafts: DraftRecord[] }>(`/api/issues/${encodeURIComponent(id)}`),
  scan: (count?: number) => request<{ result: ScanResult; counts: QueueCounts }>("/api/scan", { method: "POST", body: JSON.stringify({ count }) }),
  refill: () => request<{ result: ScanResult | null; counts: QueueCounts }>("/api/refill", { method: "POST" }),
  draft: (id: string) => request<{ issue: IssueRecord; drafts: DraftRecord[] }>(`/api/issues/${encodeURIComponent(id)}/draft`, { method: "POST" }),
  regenerate: (id: string, feedback: string) => request<{ issue: IssueRecord; drafts: DraftRecord[] }>(`/api/issues/${encodeURIComponent(id)}/regenerate`, { method: "POST", body: JSON.stringify({ feedback }) }),
  saveDraft: (id: string, body: string) => request<{ issue: IssueRecord; drafts: DraftRecord[] }>(`/api/issues/${encodeURIComponent(id)}/draft`, { method: "PUT", body: JSON.stringify({ body }) }),
  approve: (id: string) => request<{ ok: boolean; result: { url: string; id: string }; counts: QueueCounts }>(`/api/issues/${encodeURIComponent(id)}/approve`, { method: "POST" }),
  ignore: (id: string, reason?: string) => request<{ ok: boolean; counts: QueueCounts }>(`/api/issues/${encodeURIComponent(id)}/ignore`, { method: "POST", body: JSON.stringify({ reason }) }),
  refreshStatus: () => request<{ updated: number; errors: string[] }>("/api/issues/refresh-status", { method: "POST" }),
};
