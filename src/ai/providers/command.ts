import { spawn } from "node:child_process";

export function createCommandProvider(command: string) {
  return {
    name: "command",
    async generate(prompt: string): Promise<string> {
      return await new Promise<string>((resolve, reject) => {
        const child = spawn("/bin/sh", ["-c", command], {
          env: { ...process.env, IRES_PROMPT: prompt },
          stdio: ["pipe", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (d) => (stdout += d.toString()));
        child.stderr.on("data", (d) => (stderr += d.toString()));
        child.on("error", reject);
        child.on("close", (code) => {
          if (code === 0 && stdout.trim()) return resolve(stdout.trim());
          reject(new Error(stderr.trim() || stdout.trim() || `Command exited with ${code}`));
        });
        child.stdin.write(prompt);
        child.stdin.end();
      });
    },
  };
}
