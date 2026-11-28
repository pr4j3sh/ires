import { useEffect, useMemo, useState } from "react";
import type { DraftRecord, IssueRecord, QueueCounts } from "@core/types";
import { api } from "./lib/api";

type Tab = "queue" | "tracked";

function badge(status: string) {
  const map: Record<string, string> = {
    needs_draft: "bg-amber-500/10 text-amber-300 border-amber-500/20",
    drafting: "bg-sky-500/10 text-sky-300 border-sky-500/20",
    pending_approval: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
    posting: "bg-violet-500/10 text-violet-300 border-violet-500/20",
    posted: "bg-neutral-500/10 text-neutral-300 border-neutral-500/20",
    failed: "bg-red-500/10 text-red-300 border-red-500/20",
    ignored: "bg-neutral-700/30 text-neutral-400 border-neutral-700",
  };
  return map[status] || "bg-neutral-800 text-neutral-300 border-neutral-700";
}

function fmtDate(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString();
}

function timeAgo(iso: string) {
  const ms = Date.now() - new Date(iso).getTime();
  const h = Math.floor(ms / 3600000);
  if (h < 1) return `${Math.max(1, Math.floor(ms / 60000))}m ago`;
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function App() {
  const [tab, setTab] = useState<Tab>("queue");
  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [tracked, setTracked] = useState<IssueRecord[]>([]);
  const [counts, setCounts] = useState<QueueCounts | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ issue: IssueRecord; drafts: DraftRecord[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [confirmApprove, setConfirmApprove] = useState(false);

  async function refreshQueue() {
    const data = await api.queue();
    setIssues(data.issues);
    setCounts(data.counts);
  }

  async function refreshTracked() {
    const data = await api.tracked();
    setTracked(data.issues);
  }

  async function refreshSelected(id: string) {
    const data = await api.issue(id);
    setSelected(data);
  }

  async function refreshAll() {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([refreshQueue(), refreshTracked()]);
      if (selectedId) await refreshSelected(selectedId).catch(() => {});
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshAll();
  }, []);

  useEffect(() => {
    const hasDrafting = issues.some((i) => i.status === "drafting" || i.status === "needs_draft");
    if (!hasDrafting) return;
    const t = setInterval(() => { void refreshQueue(); if (selectedId) void refreshSelected(selectedId).catch(() => {}); }, 4000);
    return () => clearInterval(t);
  }, [issues, selectedId]);

  const selectedIssue = selected?.issue;
  const activeDraft = useMemo(() => selected?.drafts.find((d) => d.isActive) || selected?.drafts[selected.drafts.length - 1], [selected]);

  async function run(action: string, fn: () => Promise<void>) {
    setBusy(action);
    setError(null);
    try {
      await fn();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <div className="mx-auto max-w-7xl px-6 py-6">
        <header className="mb-6 flex flex-col gap-4 border-b border-neutral-800 pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="text-sm tracking-[0.2em] text-neutral-500">IRES</div>
            <h1 className="mt-1 text-2xl font-semibold text-neutral-100">Issue Responder</h1>
            <p className="mt-1 text-sm text-neutral-400">Find issues, draft proposals, approve, and post.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Stat label="Pending" value={counts?.pending ?? 0} />
            <Stat label="Drafting" value={(counts?.drafting ?? 0) + (counts?.needsDraft ?? 0)} />
            <Stat label="Posted" value={counts?.posted ?? 0} />
            <Stat label="Ignored" value={counts?.ignored ?? 0} />
            <button onClick={() => run("scan", async () => { await api.scan(); await refreshAll(); })} disabled={busy === "scan"} className="rounded-md bg-neutral-100 px-3 py-2 text-sm font-medium text-neutral-950 hover:bg-white disabled:opacity-50">
              {busy === "scan" ? "Scanning..." : "Scan now"}
            </button>
            <button onClick={() => run("refresh", async () => { await api.refreshStatus(); await refreshAll(); })} disabled={busy === "refresh"} className="rounded-md border border-neutral-800 px-3 py-2 text-sm text-neutral-300 hover:bg-neutral-900 disabled:opacity-50">
              {busy === "refresh" ? "Refreshing..." : "Refresh status"}
            </button>
          </div>
        </header>

        {error && <div className="mb-4 rounded-md border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</div>}

        <div className="mb-4 flex gap-2">
          <TabBtn active={tab === "queue"} onClick={() => setTab("queue")}>Queue</TabBtn>
          <TabBtn active={tab === "tracked"} onClick={() => setTab("tracked")}>Tracked</TabBtn>
          <div className="ml-auto text-xs text-neutral-500">{loading ? "Loading..." : `${issues.length} in queue`}</div>
        </div>

        {tab === "queue" ? (
          <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="space-y-3">
              {issues.length === 0 && <Empty text="No issues in queue. Click Scan now to find issues." />}
              {issues.map((issue) => (
                <button key={issue.id} onClick={() => { setSelectedId(issue.id); setConfirmApprove(false); setFeedback(""); void refreshSelected(issue.id).catch((e) => setError(e.message)); }} className={`w-full rounded-lg border p-4 text-left transition ${selectedId === issue.id ? "border-neutral-600 bg-neutral-900" : "border-neutral-800 bg-neutral-900/40 hover:border-neutral-700 hover:bg-neutral-900/70"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-neutral-500">{issue.repo} #{issue.number} · {issue.stars} stars · {issue.commentCount} comments · {timeAgo(issue.createdAt)}</div>
                      <div className="mt-1 font-medium text-neutral-100">{issue.title}</div>
                    </div>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] ${badge(issue.status)}`}>{issue.status}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {issue.labels.slice(0, 4).map((l) => <span key={l} className="rounded border border-neutral-800 px-2 py-0.5 text-[11px] text-neutral-400">{l}</span>)}
                    {issue.language && <span className="rounded border border-neutral-800 px-2 py-0.5 text-[11px] text-neutral-400">{issue.language}</span>}
                  </div>
                  <div className="mt-2 text-xs text-neutral-500">{issue.scoreReasons.join(" · ")}</div>
                </button>
              ))}
            </div>

            <div className="rounded-lg border border-neutral-800 bg-neutral-900/30 p-4">
              {!selectedIssue ? (
                <div className="text-sm text-neutral-500">Select an issue to review the draft and take action.</div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-neutral-500">{selectedIssue.repo} #{selectedIssue.number}</div>
                        <h2 className="mt-1 text-lg font-medium">{selectedIssue.title}</h2>
                      </div>
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] ${badge(selectedIssue.status)}`}>{selectedIssue.status}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs text-neutral-400">
                      <a href={selectedIssue.url} target="_blank" rel="noreferrer" className="rounded border border-neutral-700 px-2 py-1 hover:bg-neutral-800">Open on GitHub</a>
                      <span className="px-1 py-1">{selectedIssue.stars} stars</span>
                      <span className="px-1 py-1">{selectedIssue.commentCount} comments</span>
                      <span className="px-1 py-1">{fmtDate(selectedIssue.createdAt)}</span>
                    </div>
                    <p className="mt-3 max-h-32 overflow-auto whitespace-pre-wrap text-sm text-neutral-400">{selectedIssue.body?.slice(0, 1200) || "No issue body."}</p>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <div className="text-sm font-medium text-neutral-200">Proposed response</div>
                      <div className="text-xs text-neutral-500">{activeDraft ? `v${activeDraft.version} · ${activeDraft.provider}` : "no draft"}</div>
                    </div>
                    <textarea readOnly value={activeDraft?.body || (selectedIssue.status === "drafting" || selectedIssue.status === "needs_draft" ? "Drafting..." : "No draft yet.")} className="h-64 w-full rounded-md border border-neutral-800 bg-neutral-950 p-3 text-sm text-neutral-200 outline-none" />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm text-neutral-300">Regenerate with feedback</label>
                    <textarea value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="e.g. make it shorter, more specific about the root cause, mention tests" className="h-20 w-full rounded-md border border-neutral-800 bg-neutral-950 p-3 text-sm text-neutral-200 outline-none placeholder:text-neutral-600" />
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button disabled={!feedback.trim() || busy === "regen"} onClick={() => run("regen", async () => { await api.regenerate(selectedIssue.id, feedback.trim()); setFeedback(""); await refreshAll(); })} className="rounded-md border border-neutral-700 px-3 py-2 text-sm hover:bg-neutral-800 disabled:opacity-50">
                        {busy === "regen" ? "Regenerating..." : "Regenerate"}
                      </button>
                      <button disabled={busy === "draft"} onClick={() => run("draft", async () => { await api.draft(selectedIssue.id); await refreshAll(); })} className="rounded-md border border-neutral-800 px-3 py-2 text-sm text-neutral-300 hover:bg-neutral-800 disabled:opacity-50">
                        {busy === "draft" ? "Drafting..." : "Generate draft"}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-neutral-800 pt-4">
                    {!confirmApprove ? (
                      <button disabled={!activeDraft || busy === "approve" || selectedIssue.status === "posted"} onClick={() => setConfirmApprove(true)} className="rounded-md bg-emerald-400 px-3 py-2 text-sm font-medium text-neutral-950 hover:bg-emerald-300 disabled:opacity-50">
                        Approve & Post
                      </button>
                    ) : (
                      <>
                        <button disabled={busy === "approve"} onClick={() => run("approve", async () => { await api.approve(selectedIssue.id); setConfirmApprove(false); await refreshAll(); })} className="rounded-md bg-emerald-400 px-3 py-2 text-sm font-medium text-neutral-950 hover:bg-emerald-300 disabled:opacity-50">
                          {busy === "approve" ? "Posting..." : "Confirm post to GitHub"}
                        </button>
                        <button onClick={() => setConfirmApprove(false)} className="rounded-md border border-neutral-700 px-3 py-2 text-sm hover:bg-neutral-800">Cancel</button>
                      </>
                    )}
                    <button disabled={busy === "ignore"} onClick={() => run("ignore", async () => { await api.ignore(selectedIssue.id, "ignored from UI"); setSelectedId(null); setSelected(null); await refreshAll(); })} className="rounded-md border border-red-500/30 px-3 py-2 text-sm text-red-300 hover:bg-red-500/10 disabled:opacity-50">
                      {busy === "ignore" ? "Ignoring..." : "Ignore"}
                    </button>
                  </div>
                  {selectedIssue.postedCommentUrl && <a href={selectedIssue.postedCommentUrl} target="_blank" rel="noreferrer" className="block text-sm text-emerald-300 underline">Posted comment</a>}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {tracked.length === 0 && <Empty text="No posted issues yet." />}
            {tracked.map((issue) => (
              <div key={issue.id} className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-neutral-500">{issue.repo} #{issue.number}</div>
                    <div className="font-medium">{issue.title}</div>
                    <div className="mt-1 text-xs text-neutral-500">Posted {fmtDate(issue.postedAt)} · tracked: {issue.trackedState || "unknown"}</div>
                  </div>
                  <div className="flex gap-2">
                    <a href={issue.url} target="_blank" rel="noreferrer" className="rounded-md border border-neutral-700 px-3 py-2 text-sm hover:bg-neutral-800">Issue</a>
                    {issue.postedCommentUrl && <a href={issue.postedCommentUrl} target="_blank" rel="noreferrer" className="rounded-md border border-neutral-700 px-3 py-2 text-sm hover:bg-neutral-800">Comment</a>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="rounded-md border border-neutral-800 bg-neutral-900/50 px-3 py-2"><div className="text-[11px] uppercase tracking-wide text-neutral-500">{label}</div><div className="text-sm font-medium text-neutral-200">{value}</div></div>;
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} className={`rounded-md px-3 py-2 text-sm ${active ? "bg-neutral-800 text-neutral-100" : "text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200"}`}>{children}</button>;
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-lg border border-dashed border-neutral-800 p-8 text-sm text-neutral-500">{text}</div>;
}
