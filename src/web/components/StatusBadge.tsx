import { statusLabel } from "../lib/utils";

const styles: Record<string, string> = {
  needs_draft: "bg-amber-500/10 text-amber-300 border-amber-500/20",
  drafting: "bg-sky-500/10 text-sky-300 border-sky-500/20",
  pending_approval: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  posting: "bg-violet-500/10 text-violet-300 border-violet-500/20",
  posted: "bg-neutral-500/10 text-neutral-300 border-neutral-500/20",
  failed: "bg-red-500/10 text-red-300 border-red-500/20",
  ignored: "bg-neutral-700/30 text-neutral-400 border-neutral-700",
};

export function StatusBadge({ status }: { status: string }) {
  const pulse = status === "drafting" || status === "posting" || status === "needs_draft";
  return (
    <span className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${styles[status] || "bg-neutral-800 text-neutral-300 border-neutral-700"}`}>
      {pulse && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current animate-pulse" />}
      {statusLabel(status)}
    </span>
  );
}
