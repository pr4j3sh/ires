import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import yaml from "js-yaml";
import { z } from "zod";

const ConfigSchema = z.object({
  github: z
    .object({
      search: z.string().default("is:issue is:open"),
      sort: z.enum(["created", "updated", "comments"]).default("created"),
      order: z.enum(["asc", "desc"]).default("desc"),
      recencyDays: z.number().int().positive().default(30),
      labelsBoost: z.array(z.string()).default(["help wanted", "good first issue"]),
      languagesBoost: z.array(z.string()).default(["javascript", "typescript", "python", "rust"]),
      maxComments: z.number().int().nonnegative().default(8),
      excludeAssigned: z.boolean().default(true),
      limit: z.number().int().positive().default(30),
    })
    .default({}),
  queue: z
    .object({
      target: z.number().int().positive().default(10),
      refillThreshold: z.number().int().positive().default(5),
      refillBatch: z.number().int().positive().default(10),
    })
    .default({}),
  scoring: z
    .object({
      starsWeight: z.number().default(0.15),
      recencyWeight: z.number().default(0.35),
      labelWeight: z.number().default(0.2),
      languageWeight: z.number().default(0.15),
      commentsPenaltyWeight: z.number().default(0.15),
    })
    .default({}),
  ai: z
    .object({
      provider: z.enum(["opencode", "command"]).default("opencode"),
      command: z.string().nullable().default(null),
      opencodeModel: z.string().nullable().default(null),
    })
    .default({}),
  ui: z
    .object({
      port: z.number().int().positive().default(3141),
      openBrowser: z.boolean().default(true),
    })
    .default({}),
  safety: z
    .object({
      requireApproval: z.literal(true).default(true),
      confirmBeforePost: z.boolean().default(true),
      dedupeByCommentMarker: z.boolean().default(true),
    })
    .default({}),
});

export type IresConfig = z.infer<typeof ConfigSchema>;

export function getConfigPath(): string {
  const explicit = process.env.IRES_CONFIG_PATH;
  if (explicit) return path.resolve(explicit);
  const local = path.resolve(process.cwd(), "config.yaml");
  if (fs.existsSync(local)) return local;
  const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  const global = path.join(xdg, "ires", "config.yaml");
  if (fs.existsSync(global)) return global;
  return local;
}

export function loadConfig(): IresConfig {
  const configPath = getConfigPath();
  if (!fs.existsSync(configPath)) {
    return ConfigSchema.parse({});
  }
  const raw = fs.readFileSync(configPath, "utf8");
  const parsed = yaml.load(raw);
  return ConfigSchema.parse(parsed ?? {});
}

export function ensureDataDir(): string {
  const explicit = process.env.IRES_DATA_DIR;
  if (explicit) {
    const dir = path.resolve(explicit);
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }
  const xdg = process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share");
  const dir = path.join(xdg, "ires");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
