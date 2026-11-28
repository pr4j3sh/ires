import crypto from "node:crypto";
import type { IresConfig } from "../core/config.js";
import { getActiveDraft, getIssue, insertDraft, nextDraftVersion, setIssueStatus } from "../core/db.js";
import type { IssueRecord } from "../core/types.js";
import { buildDraftPrompt, buildRegenPrompt } from "./draft.js";
import { checkDraft } from "./guardrails.js";
import { createCommandProvider } from "./providers/command.js";
import { createOpenCodeProvider, type DraftProvider } from "./providers/opencode.js";

export function getProvider(config: IresConfig): DraftProvider {
  if (config.ai.provider === "command") {
    if (!config.ai.command) throw new Error("ai.command is required when ai.provider=command");
    return createCommandProvider(config.ai.command);
  }
  return createOpenCodeProvider(config.ai.opencodeModel);
}

async function generateWithGuardrails(provider: DraftProvider, prompt: string): Promise<string> {
  let lastError = "";
  let currentPrompt = prompt;
  for (let i = 0; i < 2; i++) {
    const raw = await provider.generate(currentPrompt);
    const checked = checkDraft(raw);
    if (checked.ok) return checked.cleaned.trim();
    lastError = checked.issues.join("; ");
    currentPrompt =
      prompt +
      "\n\nYour previous draft had these issues: " +
      lastError +
      ". Rewrite it and fix every issue. Return only the comment body.";
  }
  throw new Error(`Draft failed guardrails: ${lastError}`);
}

export async function generateDraftForIssue(issueId: string, config: IresConfig): Promise<IssueRecord> {
  const issue = getIssue(issueId);
  if (!issue) throw new Error(`Issue not found: ${issueId}`);
  setIssueStatus(issueId, "drafting");
  try {
    const provider = getProvider(config);
    const prompt = buildDraftPrompt(issue);
    const body = await generateWithGuardrails(provider, prompt);
    insertDraft({
      id: crypto.randomUUID(),
      issueId,
      version: nextDraftVersion(issueId),
      body,
      feedback: null,
      provider: provider.name,
      model: config.ai.opencodeModel,
      createdAt: new Date().toISOString(),
      isActive: true,
    });
    return getIssue(issueId)!;
  } catch (e: any) {
    setIssueStatus(issueId, "failed");
    throw e;
  }
}

export async function regenerateDraftForIssue(issueId: string, feedback: string, config: IresConfig): Promise<IssueRecord> {
  const issue = getIssue(issueId);
  if (!issue) throw new Error(`Issue not found: ${issueId}`);
  const active = getActiveDraft(issueId);
  setIssueStatus(issueId, "drafting");
  try {
    const provider = getProvider(config);
    const prompt = buildRegenPrompt(issue, active?.body || "", feedback);
    const body = await generateWithGuardrails(provider, prompt);
    insertDraft({
      id: crypto.randomUUID(),
      issueId,
      version: nextDraftVersion(issueId),
      body,
      feedback,
      provider: provider.name,
      model: config.ai.opencodeModel,
      createdAt: new Date().toISOString(),
      isActive: true,
    });
    return getIssue(issueId)!;
  } catch (e: any) {
    setIssueStatus(issueId, "failed");
    throw e;
  }
}
