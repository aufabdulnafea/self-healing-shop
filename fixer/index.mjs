// Error → AI fix → PR → CI + AI review → merge. Run: node --env-file=.env fixer/index.mjs
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { listUnresolved, latestEvent, resolveIssue, commentIssue } from "./glitchtip.mjs";
import { fixIssue, sh } from "./fix.mjs";
import { waitForChecks, prFiles, review } from "./review.mjs";
import { decide } from "./policy.mjs";
import { PROVIDER } from "./ai.mjs";
import { parseEvent } from "./stack.mjs";

const STATE = new URL("./state.json", import.meta.url);
const PORT = Number(process.env.FIXER_PORT ?? 4000);
const POLL_MS = Number(process.env.POLL_SECONDS ?? 60) * 1000;
const log = (...a) => console.log(new Date().toISOString(), ...a);

const state = JSON.parse(await readFile(STATE, "utf8").catch(() => "{}"));
const save = () => writeFile(STATE, JSON.stringify(state, null, 2));

async function handle(issue) {
  const id = String(issue.id);
  state[id] = { status: "fixing", title: issue.title };
  await save();
  try {
    const event = await latestEvent(id);
    if (!parseEvent(event).frames.length) { // captureMessage etc.: nothing to fix
      state[id].status = "skipped";
      log(`issue ${id}: skipped, no stack trace`);
      return await save();
    }
    const pr = await fixIssue(issue, event, log);
    state[id] = { ...state[id], status: "reviewing", pr };
    await save();
    log(`issue ${id}: PR #${pr} opened, waiting for CI`);

    const checksPassed = await waitForChecks(pr);
    const verdict = await review(pr).catch((e) => (log(`issue ${id}: review failed: ${e.message}`), null));
    const { merge, reasons } = decide({ checksPassed, files: await prFiles(pr), review: verdict });

    if (merge) {
      await sh("gh", ["pr", "merge", String(pr), "--squash", "--delete-branch"]);
      await commentIssue(id, `Fixed by AI in PR #${pr} (${PROVIDER}); merged after CI and AI review passed.`);
      await resolveIssue(id);
      state[id].status = "merged";
      log(`issue ${id}: PR #${pr} merged, issue resolved`);
    } else {
      const body = `### Not auto-merged\n\nThe merge gate blocked this PR:\n${reasons.map((r) => `- ${r}`).join("\n")}\n\nA human needs to review it.`;
      await sh("gh", ["pr", "comment", String(pr), "--body", body]);
      await commentIssue(id, `AI fix PR #${pr} needs a human: ${reasons.join("; ")}`);
      state[id] = { ...state[id], status: "blocked", reasons };
      log(`issue ${id}: PR #${pr} blocked: ${reasons.join("; ")}`);
    }
  } catch (e) {
    state[id] = { ...state[id], status: "failed", error: e.message.slice(0, 2000) };
    log(`issue ${id}: failed: ${e.message}`);
    await commentIssue(id, `AI fixer failed: ${e.message.slice(0, 500)}`).catch(() => {});
  }
  await save();
}

// One issue at a time: each fix is based on the latest main.
let running = Promise.resolve();
const poll = () => (running = running.then(async () => {
  const issues = await listUnresolved();
  for (const issue of issues.filter((i) => !state[i.id])) await handle(issue);
}).catch((e) => log(`poll failed: ${e.message}`)));

// The webhook body is ignored: GlitchTip's API is the source of truth, the webhook only wakes us up early.
createServer((req, res) => {
  if (req.method === "POST" && req.url === "/glitchtip") { req.resume(); res.end("ok"); log("webhook received"); poll(); }
  else { res.statusCode = 404; res.end(); }
}).listen(PORT, "0.0.0.0", () => log(`fixer listening on :${PORT}, provider=${PROVIDER}, polling every ${POLL_MS / 1000}s`));

poll();
setInterval(poll, POLL_MS);
