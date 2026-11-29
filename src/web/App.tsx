import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ExternalLink,
  Eye,
  FileEdit,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  Save,
  ScanSearch,
  Send,
  X,
} from "lucide-react";
import type { DraftRecord, IssueRecord, QueueCounts } from "@core/types";
import { api } from "./lib/api";
import { fmtDate, timeAgo } from "./lib/utils";
import { Markdown } from "./components/Markdown";
import { StatusBadge } from "./components/StatusBadge";

type Tab = "queue" | "tracked";

function AutoTextarea({
  value,
  onChange,
  placeholder,
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.max(220, el.scrollHeight)}px`;
  }, [value]);
  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`w-full resize-none overflow-hidden rounded-xl border border-white/10 bg-black/20 p-4 text-sm leading-7 text-neutral-200 outline-none transition placeholder:text-neutral-600 focus:border-white/20 ${className}`}
    />
  );
}

function ActionButton({
  children,
  onClick,
  disabled,
  variant = "secondary",
  className = "",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  className?: string;
}) {
  const styles = {
    primary: "bg-emerald-400 text-neutral-950 hover:bg-emerald-300 border-transparent",
    secondary: "bg-white/[0.04] text-neutral-200 hover:bg-white/[0.08] border-white/10",
    ghost: "bg-transparent text-neutral-400 hover:text-neutral-200 hover:bg-white/[0.04] border-transparent",
    danger: "bg-red-500/10 text-red-300 hover:bg-red-500/15 border-red-500/20",
  }[variant];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition disabled:opacity-50 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function App() {
  const [tab, setTab] = useState<Tab>("queue");
  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [tracked, setTracked] = useState<IssueRecord[]>([]);
  const [counts, setCounts] = useState<QueueCounts | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const [selected, setSelected] = useState<{ issue: IssueRecord; drafts: DraftRecord[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [draftMode, setDraftMode] = useState<"edit" | "preview">("preview");
  const [draftBody, setDraftBody] = useState("");
  const [savedBody, setSavedBody] = useState("");

  async function refreshQueue() {
    const data = await api.queue();
    setIssues(data.issues);
    setCounts(data.counts);
    return data.issues;
  }
  async function refreshTracked() {
    const data = await api.tracked();
    setTracked(data.issues);
  }
  async function refreshSelected(id: string) {
    const data = await api.issue(id);
    setSelected(data);
    const active = data.drafts.find((d) => d.isActive) || data.drafts[data.drafts.length - 1];
    const body = active?.body || "";
    setDraftBody(body);
    setSavedBody(body);
  }
  async function refreshAll() {
    setLoading(true);
    setError(null);
    try {
      const [queueItems] = await Promise.all([refreshQueue(), refreshTracked()]);
      const current = selectedIdRef.current;
      const nextId = current && queueItems.some((i) => i.id === current) ? current : queueItems[0]?.id || null;
      if (nextId) {
        if (nextId !== current) {
          selectedIdRef.current = nextId;
          setSelectedId(nextId);
        }
        await refreshSelected(nextId).catch(() => {});
      } else {
        selectedIdRef.current = null;
        setSelectedId(null);
        setSelected(null);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void refreshAll(); }, []);
  useEffect(() => {
    const hasDrafting = issues.some((i) => i.status === "drafting" || i.status === "needs_draft");
    if (!hasDrafting) return;
    const t = setInterval(() => {
      void (async () => {
        const q = await refreshQueue();
        const current = selectedIdRef.current;
        const nextId = current && q.some((i) => i.id === current) ? current : q[0]?.id || null;
        if (nextId) {
          if (nextId !== current) { selectedIdRef.current = nextId; setSelectedId(nextId); }
          await refreshSelected(nextId).catch(() => {});
        }
      })();
    }, 4000);
    return () => clearInterval(t);
  }, [issues, selectedId]);

  const selectedIssue = selected?.issue;
  const activeDraft = useMemo(() => selected?.drafts.find((d) => d.isActive) || selected?.drafts[selected.drafts.length - 1], [selected]);
  const dirty = draftBody !== savedBody;

  async function run(action: string, fn: () => Promise<void>) {
    setBusy(action);
    setError(null);
    try { await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  }

  async function selectIssue(id: string) {
    selectedIdRef.current = id;
    setSelectedId(id);
    setConfirmApprove(false);
    setFeedback("");
    setError(null);
    try { await refreshSelected(id); } catch (e: any) { setError(e.message); }
  }

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100">
      <div className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-col gap-4 border-b border-white/8 pb-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-medium tracking-[0.24em] text-zinc-500">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
              IRES
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">Issue Responder</h1>
            <p className="text-sm text-zinc-400">Find issues, draft proposals, review, and post with confidence.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Stat label="Pending" value={counts?.pending ?? 0} />
            <Stat label="Drafting" value={(counts?.drafting ?? 0) + (counts?.needsDraft ?? 0)} />
            <Stat label="Posted" value={counts?.posted ?? 0} />
            <Stat label="Ignored" value={counts?.ignored ?? 0} />
            <ActionButton variant="primary" disabled={busy === "scan"} onClick={() => run("scan", async () => { await api.scan(); await refreshAll(); })}>
              {busy === "scan" ? <LoaderCircle size={16} className="animate-spin" /> : <ScanSearch size={16} />}
              {busy === "scan" ? "Scanning" : "Scan now"}
            </ActionButton>
            <ActionButton disabled={busy === "refresh"} onClick={() => run("refresh", async () => { await api.refreshStatus(); await refreshAll(); })}>
              {busy === "refresh" ? <LoaderCircle size={16} className="animate-spin" /> : <RefreshCw size={16} />}
              Refresh status
            </ActionButton>
          </div>
        </header>

        {error && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-200 animate-fade-in">
            <div>{error}</div>
            <button onClick={() => setError(null)} className="text-red-300/70 hover:text-red-200"><X size={16} /></button>
          </div>
        )}

        <div className="mb-5 flex items-center gap-2">
          <button onClick={() => setTab("queue")} className={`rounded-lg px-3 py-2 text-sm transition ${tab === "queue" ? "bg-white/10 text-zinc-100" : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"}`}>Queue</button>
          <button onClick={() => setTab("tracked")} className={`rounded-lg px-3 py-2 text-sm transition ${tab === "tracked" ? "bg-white/10 text-zinc-100" : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"}`}>Tracked</button>
          <div className="ml-auto text-xs text-zinc-500">{loading ? "Loading..." : tab === "queue" ? `${issues.length} in queue` : `${tracked.length} posted`}</div>
        </div>

        {tab === "queue" ? (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-3">
              {issues.length === 0 && <Empty text="No issues in queue. Click Scan now to find fresh issues." />}
              {issues.map((issue) => (
                <button
                  key={issue.id}
                  onClick={() => void selectIssue(issue.id)}
                  className={`group w-full rounded-2xl border p-4 text-left transition duration-200 ${selectedId === issue.id ? "border-white/20 bg-white/[0.06]" : "border-white/8 bg-white/[0.02] hover:border-white/14 hover:bg-white/[0.04]"}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs text-zinc-500">{issue.repo} #{issue.number}</div>
                      <div className="mt-1 line-clamp-2 text-[15px] font-medium leading-6 text-zinc-100">{issue.title}</div>
                    </div>
                    <StatusBadge status={issue.status} />
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {issue.language && <span className="rounded-md border border-white/8 bg-white/[0.02] px-2 py-0.5 text-[11px] text-zinc-400">{issue.language}</span>}
                    {issue.labels.slice(0, 3).map((l) => <span key={l} className="rounded-md border border-white/8 bg-white/[0.02] px-2 py-0.5 text-[11px] text-zinc-400">{l}</span>)}
                  </div>
                  <div className="mt-3 flex items-center gap-3 text-xs text-zinc-500">
                    <span>{issue.stars} stars</span>
                    <span>{issue.commentCount} comments</span>
                    <span>{timeAgo(issue.createdAt)}</span>
                  </div>
                </button>
              ))}
            </div>

            <div className="min-w-0">
              {!selectedIssue ? (
                <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.01] p-10 text-sm text-zinc-500">Select an issue to review its details and draft a response.</div>
              ) : (
                <div className="animate-fade-up space-y-5 rounded-2xl border border-white/8 bg-white/[0.02] p-5 sm:p-6">
                  <div className="space-y-4 border-b border-white/8 pb-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="text-xs text-zinc-500">{selectedIssue.repo} #{selectedIssue.number}</div>
                        <h2 className="mt-1 text-xl font-semibold leading-7 tracking-tight text-zinc-50">{selectedIssue.title}</h2>
                      </div>
                      <StatusBadge status={selectedIssue.status} />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                      <a href={selectedIssue.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-zinc-200 transition hover:bg-white/[0.07]">
                        Open on GitHub <ExternalLink size={13} className="text-zinc-500" />
                      </a>
                      <span className="rounded-md px-2 py-1">{selectedIssue.stars} stars</span>
                      <span className="rounded-md px-2 py-1">{selectedIssue.commentCount} comments</span>
                      <span className="rounded-md px-2 py-1">{fmtDate(selectedIssue.createdAt)}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedIssue.labels.map((l) => <span key={l} className="rounded-md border border-white/8 px-2 py-0.5 text-[11px] text-zinc-400">{l}</span>)}
                    </div>
                    <div className="text-xs text-zinc-500">{selectedIssue.scoreReasons.join(" · ")}</div>
                  </div>

                  <section className="space-y-3">
                    <div className="text-sm font-medium text-zinc-200">Issue</div>
                    <div className="rounded-xl border border-white/8 bg-black/20 p-4 sm:p-5">
                      <Markdown content={selectedIssue.body || "No issue body."} />
                    </div>
                  </section>

                  <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium text-zinc-200">Proposed response</div>
                        <div className="text-xs text-zinc-500">{activeDraft ? `v${activeDraft.version} · ${activeDraft.provider}` : "No draft yet"}{dirty ? " · unsaved changes" : ""}</div>
                      </div>
                      <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/20 p-1">
                        <button onClick={() => setDraftMode("edit")} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition ${draftMode === "edit" ? "bg-white/10 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"}`}><FileEdit size={14} /> Edit</button>
                        <button onClick={() => setDraftMode("preview")} className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs transition ${draftMode === "preview" ? "bg-white/10 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"}`}><Eye size={14} /> Preview</button>
                      </div>
                    </div>

                    {draftMode === "edit" ? (
                      <AutoTextarea value={draftBody} onChange={setDraftBody} placeholder="Write or edit your proposal..." />
                    ) : (
                      <div className="rounded-xl border border-white/8 bg-black/20 p-4 sm:p-5">
                        {selectedIssue.status === "drafting" || selectedIssue.status === "needs_draft" ? (
                          <div className="flex items-center gap-2 text-sm text-zinc-400"><LoaderCircle size={15} className="animate-spin" /> Drafting proposal...</div>
                        ) : selectedIssue.status === "failed" && !draftBody ? (
                          <div className="flex items-center gap-2 text-sm text-red-300"><AlertCircle size={15} /> Draft generation failed. Click Retry draft to try again.</div>
                        ) : (
                          <Markdown content={draftBody || "No draft yet."} />
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <ActionButton disabled={!dirty || busy === "save" || !activeDraft} onClick={() => run("save", async () => { await api.saveDraft(selectedIssue.id, draftBody); await refreshSelected(selectedIssue.id); await refreshQueue(); })}>
                        {busy === "save" ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />} Save draft
                      </ActionButton>
                      <ActionButton disabled={busy === "draft"} onClick={() => run("draft", async () => { await api.draft(selectedIssue.id); await refreshSelected(selectedIssue.id); await refreshQueue(); })}>
                        {busy === "draft" ? <LoaderCircle size={15} className="animate-spin" /> : <RotateCcw size={15} />} {selectedIssue.status === "failed" ? "Retry draft" : "Generate draft"}
                      </ActionButton>
                    </div>
                  </section>

                  <section className="space-y-3 rounded-xl border border-white/8 bg-white/[0.01] p-4">
                    <label className="block text-sm font-medium text-zinc-200">Regenerate with feedback</label>
                    <AutoTextarea value={feedback} onChange={setFeedback} placeholder="e.g. make it shorter, be more specific about the root cause, mention tests" className="min-h-[100px]" />
                    <ActionButton disabled={!feedback.trim() || busy === "regen"} onClick={() => run("regen", async () => { await api.regenerate(selectedIssue.id, feedback.trim()); setFeedback(""); await refreshAll(); })}>
                      {busy === "regen" ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />} Regenerate
                    </ActionButton>
                  </section>

                  <div className="flex flex-wrap items-center gap-2 border-t border-white/8 pt-5">
                    {!confirmApprove ? (
                      <ActionButton variant="primary" disabled={!activeDraft || busy === "approve" || selectedIssue.status === "posted" || dirty} onClick={() => setConfirmApprove(true)}>
                        <Send size={15} /> Approve & Post
                      </ActionButton>
                    ) : (
                      <>
                        <ActionButton variant="primary" disabled={busy === "approve"} onClick={() => run("approve", async () => { await api.approve(selectedIssue.id); setConfirmApprove(false); await refreshAll(); })}>
                          {busy === "approve" ? <LoaderCircle size={15} className="animate-spin" /> : <Check size={15} />} Confirm post to GitHub
                        </ActionButton>
                        <ActionButton variant="ghost" onClick={() => setConfirmApprove(false)}>Cancel</ActionButton>
                      </>
                    )}
                    <ActionButton variant="danger" disabled={busy === "ignore"} onClick={() => run("ignore", async () => { await api.ignore(selectedIssue.id, "ignored from UI"); selectedIdRef.current = null; setSelectedId(null); setSelected(null); await refreshAll(); })}>
                      {busy === "ignore" ? <LoaderCircle size={15} className="animate-spin" /> : <X size={15} />} Ignore
                    </ActionButton>
                    {dirty && <span className="text-xs text-amber-300/80">Save draft before approving.</span>}
                    {selectedIssue.postedCommentUrl && <a href={selectedIssue.postedCommentUrl} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-sm text-emerald-300 hover:text-emerald-200">Posted comment <ExternalLink size={14} /></a>}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {tracked.length === 0 && <Empty text="No posted proposals yet." />}
            {tracked.map((issue) => (
              <div key={issue.id} className="rounded-2xl border border-white/8 bg-white/[0.02] p-4 transition hover:bg-white/[0.03]">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs text-zinc-500">{issue.repo} #{issue.number}</div>
                    <div className="mt-1 font-medium text-zinc-100">{issue.title}</div>
                    <div className="mt-1 text-xs text-zinc-500">Posted {fmtDate(issue.postedAt)} · tracked: {issue.trackedState || "unknown"}</div>
                  </div>
                  <div className="flex gap-2">
                    <a href={issue.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 hover:bg-white/[0.05]"><ExternalLink size={14} /> Issue</a>
                    {issue.postedCommentUrl && <a href={issue.postedCommentUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300 hover:bg-white/[0.05]"><ExternalLink size={14} /> Comment</a>}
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
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.02] px-3 py-2 min-w-[74px]">
      <div className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">{label}</div>
      <div className="mt-0.5 text-sm font-semibold text-zinc-200">{value}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.01] p-10 text-sm text-zinc-500">{text}</div>;
}
