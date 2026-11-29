import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import fs from "node:fs";
import path from "node:path";
import { loadConfig, getConfigPath } from "../core/config.js";
import { getQueueCounts, getIssue, getDrafts, listIssues, setIssueStatus, upsertIssue, updateActiveDraftBody } from "../core/db.js";
import { getQueueIssues, getTrackedIssues, refillIfNeeded, getActiveQueueCount } from "../core/queue.js";
import { scanIssues } from "../core/scan.js";
import { approveAndPost } from "../core/post.js";
import { refreshPostedStatuses } from "../core/status.js";
import { generateDraftForIssue, regenerateDraftForIssue } from "../ai/service.js";
import yaml from "js-yaml";

const app = new Hono();
let drafting = false;
let draftQueue: string[] = [];

async function runDraftWorker() {
  if (drafting) return;
  drafting = true;
  try {
    while (draftQueue.length > 0) {
      const issueId = draftQueue.shift()!;
      const config = loadConfig();
      try {
        await generateDraftForIssue(issueId, config);
      } catch (e) {
        console.error("Draft failed", issueId, e);
      }
    }
    // also pick up any needs_draft from DB
    const config = loadConfig();
    const needs = listIssues(["needs_draft"]);
    for (const issue of needs) {
      try {
        await generateDraftForIssue(issue.id, config);
      } catch (e) {
        console.error("Draft failed", issue.id, e);
      }
    }
  } finally {
    drafting = false;
  }
}

function enqueueDrafts(ids: string[]) {
  for (const id of ids) if (!draftQueue.includes(id)) draftQueue.push(id);
  void runDraftWorker();
}

app.get("/api/health", (c) => c.json({ ok: true }));

app.get("/api/config", (c) => {
  const config = loadConfig();
  return c.json({ config, path: getConfigPath() });
});

app.put("/api/config", async (c) => {
  const body = await c.req.json();
  const configPath = getConfigPath();
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, yaml.dump(body), "utf8");
  return c.json({ ok: true, path: configPath });
});

app.get("/api/queue", (c) => {
  const config = loadConfig();
  const issues = getQueueIssues();
  const counts = getQueueCounts();
  return c.json({ issues, counts, active: getActiveQueueCount(), target: config.queue.target });
});

app.get("/api/tracked", (c) => {
  return c.json({ issues: getTrackedIssues() });
});

app.get("/api/issues/:id", (c) => {
  const id = decodeURIComponent(c.req.param("id"));
  const issue = getIssue(id);
  if (!issue) return c.json({ error: "Not found" }, 404);
  const drafts = getDrafts(id);
  return c.json({ issue, drafts });
});

app.post("/api/scan", async (c) => {
  const config = loadConfig();
  const body = await c.req.json().catch(() => ({}));
  const count = typeof body.count === "number" ? body.count : config.queue.refillBatch;
  const result = await scanIssues(config, count);
  // enqueue auto-drafts
  const needs = listIssues(["needs_draft"]).map((i) => i.id);
  enqueueDrafts(needs);
  return c.json({ result, counts: getQueueCounts() });
});

app.post("/api/refill", async (c) => {
  const config = loadConfig();
  const result = await refillIfNeeded(config, true);
  const needs = listIssues(["needs_draft"]).map((i) => i.id);
  enqueueDrafts(needs);
  return c.json({ result, counts: getQueueCounts() });
});

app.post("/api/issues/:id/draft", async (c) => {
  const id = decodeURIComponent(c.req.param("id"));
  const config = loadConfig();
  const issue = await generateDraftForIssue(id, config);
  const drafts = getDrafts(id);
  return c.json({ issue, drafts });
});

app.post("/api/issues/:id/regenerate", async (c) => {
  const id = decodeURIComponent(c.req.param("id"));
  const { feedback } = await c.req.json();
  if (!feedback || typeof feedback !== "string") return c.json({ error: "feedback is required" }, 400);
  const config = loadConfig();
  const issue = await regenerateDraftForIssue(id, feedback, config);
  const drafts = getDrafts(id);
  return c.json({ issue, drafts });
});

app.put("/api/issues/:id/draft", async (c) => {
  const id = decodeURIComponent(c.req.param("id"));
  const body = await c.req.json().catch(() => ({}));
  if (typeof body.body !== "string" || !body.body.trim()) return c.json({ error: "body is required" }, 400);
  const draft = updateActiveDraftBody(id, body.body);
  if (!draft) return c.json({ error: "No active draft to update" }, 404);
  const issue = getIssue(id);
  const drafts = getDrafts(id);
  return c.json({ issue, drafts });
});

app.post("/api/issues/:id/approve", async (c) => {
  const id = decodeURIComponent(c.req.param("id"));
  const config = loadConfig();
  const result = await approveAndPost(id, config);
  // refill if needed
  const refill = await refillIfNeeded(config);
  if (refill) {
    const needs = listIssues(["needs_draft"]).map((i) => i.id);
    enqueueDrafts(needs);
  }
  return c.json({ ok: true, result, counts: getQueueCounts() });
});

app.post("/api/issues/:id/ignore", async (c) => {
  const id = decodeURIComponent(c.req.param("id"));
  const body = await c.req.json().catch(() => ({}));
  const reason = typeof body.reason === "string" ? body.reason : "ignored by user";
  const issue = getIssue(id);
  if (!issue) return c.json({ error: "Not found" }, 404);
  upsertIssue({ ...issue, status: "ignored", ignoredReason: reason });
  const config = loadConfig();
  const refill = await refillIfNeeded(config);
  if (refill) {
    const needs = listIssues(["needs_draft"]).map((i) => i.id);
    enqueueDrafts(needs);
  }
  return c.json({ ok: true, counts: getQueueCounts() });
});

app.post("/api/issues/refresh-status", async (c) => {
  const result = await refreshPostedStatuses();
  return c.json(result);
});

// Static serving for production
const webDist = path.resolve(process.cwd(), "dist/web");
if (fs.existsSync(webDist)) {
  app.use("/*", serveStatic({ root: "./dist/web" }));
  app.get("*", serveStatic({ path: "./dist/web/index.html" }));
}

const config = loadConfig();
const port = Number(process.env.PORT) || config.ui.port;

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`ires running at http://localhost:${info.port}`);
  // kick draft worker on startup
  void runDraftWorker();
});
