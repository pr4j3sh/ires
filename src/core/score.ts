import type { IresConfig } from "./config.js";

export interface ScoreInput {
  labels: string[];
  language: string | null;
  stars: number;
  commentCount: number;
  createdAt: string;
  hasHelpWanted: boolean;
  hasGoodFirstIssue: boolean;
}

export function scoreIssue(input: ScoreInput, config: IresConfig): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  const w = config.scoring;

  // Recency: 0-1 based on age within recency window
  const ageMs = Date.now() - new Date(input.createdAt).getTime();
  const windowMs = config.github.recencyDays * 24 * 60 * 60 * 1000;
  const recency = Math.max(0, Math.min(1, 1 - ageMs / windowMs));
  reasons.push(`recent (${Math.max(0, Math.floor(ageMs / 3600000))}h old)`);

  // Label boost
  const labelSet = new Set(input.labels.map((l) => l.toLowerCase()));
  const boostLabels = config.github.labelsBoost.map((l) => l.toLowerCase());
  const labelMatches = boostLabels.filter((l) => labelSet.has(l));
  const labelScore = boostLabels.length > 0 ? Math.min(1, labelMatches.length / 1) : 0;
  if (labelMatches.length > 0) reasons.push(`labels: ${labelMatches.join(", ")}`);

  // Language boost
  const lang = (input.language || "").toLowerCase();
  const langBoosts = config.github.languagesBoost.map((l) => l.toLowerCase());
  const langScore = lang && langBoosts.includes(lang) ? 1 : 0;
  if (langScore) reasons.push(`language: ${input.language}`);

  // Stars bonus: log scale, caps around 10k
  const starsScore = Math.min(1, Math.log10(input.stars + 1) / 4);
  if (input.stars > 0) reasons.push(`${input.stars} stars`);

  // Comments penalty: fewer comments better
  const maxC = Math.max(1, config.github.maxComments);
  const commentsScore = Math.max(0, 1 - input.commentCount / (maxC + 2));
  reasons.push(`${input.commentCount} comments`);

  const totalWeight = w.recencyWeight + w.labelWeight + w.languageWeight + w.starsWeight + w.commentsPenaltyWeight;
  const score =
    (recency * w.recencyWeight +
      labelScore * w.labelWeight +
      langScore * w.languageWeight +
      starsScore * w.starsWeight +
      commentsScore * w.commentsPenaltyWeight) /
    (totalWeight || 1);

  return { score: Number(score.toFixed(4)), reasons };
}
