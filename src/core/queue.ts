import type { IresConfig } from "./config.js";
import { getQueueCounts, listIssues } from "./db.js";
import { scanIssues } from "./scan.js";
import type { ScanResult } from "./types.js";

export function getActiveQueueCount(): number {
  const c = getQueueCounts();
  return c.pending + c.drafting + c.needsDraft;
}

export async function refillIfNeeded(config: IresConfig, force = false): Promise<ScanResult | null> {
  const active = getActiveQueueCount();
  const threshold = config.queue.refillThreshold;
  const target = config.queue.target;
  if (!force && active >= threshold) return null;
  const needed = Math.max(0, target - active);
  if (needed === 0) return null;
  return scanIssues(config, Math.max(needed, config.queue.refillBatch));
}

export function getQueueIssues() {
  return listIssues(["needs_draft", "drafting", "pending_approval", "failed"]);
}

export function getTrackedIssues() {
  return listIssues(["posted"]);
}
