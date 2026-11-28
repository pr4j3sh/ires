import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface DraftProvider {
  name: string;
  generate(prompt: string): Promise<string>;
}

export function createOpenCodeProvider(model?: string | null): DraftProvider {
  return {
    name: "opencode",
    async generate(prompt: string): Promise<string> {
      const args = ["run", "--format", "json", "--archived", "--title", "ires draft"];
      if (model) args.push("--model", model);
      args.push(prompt);
      const { stdout } = await execFileAsync("opencode", args, {
        maxBuffer: 10 * 1024 * 1024,
        timeout: 120000,
        env: process.env,
      });
      const texts: string[] = [];
      for (const line of stdout.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const evt = JSON.parse(trimmed);
          if (evt.type === "text" && evt.part?.text) texts.push(evt.part.text);
        } catch {
          // ignore non-json lines
        }
      }
      const out = texts.join("\n").trim();
      if (!out) throw new Error("OpenCode returned no draft text");
      return out;
    },
  };
}
