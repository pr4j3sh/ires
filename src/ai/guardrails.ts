const AI_TELLS = [
  /as an ai/i,
  /language model/i,
  /i'd be delighted/i,
  /i would be delighted/i,
  /happy to help/i,
  /i'd be happy to assist/i,
  /leverage\b/i,
  /delve\b/i,
  /robust solution/i,
  /seamlessly/i,
  /cutting-edge/i,
];

export interface GuardrailResult {
  ok: boolean;
  issues: string[];
  cleaned: string;
}

export function checkDraft(body: string): GuardrailResult {
  const issues: string[] = [];
  let cleaned = body;

  if (/[—–]/.test(cleaned)) {
    issues.push("Contains long dash characters");
    cleaned = cleaned.replace(/[—–]/g, "-");
  }

  if (/^\s*(thanks|thank you|thx|many thanks|appreciate it|appreciated|great issue|nice catch)\b/i.test(cleaned)) {
    issues.push("Starts with a gratitude opener");
  }

  for (const pattern of AI_TELLS) {
    if (pattern.test(cleaned)) {
      issues.push(`Contains AI-sounding phrase: ${pattern}`);
    }
  }

  if (cleaned.length < 40) issues.push("Draft is too short");
  if (cleaned.length > 2000) issues.push("Draft is too long");

  const ok = issues.filter((i) => !i.startsWith("Contains long dash")).length === 0;
  return { ok, issues, cleaned };
}
