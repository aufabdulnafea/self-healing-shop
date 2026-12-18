import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PROVIDER, claudeCode } from "./ai.mjs";
import { sh, ROOT } from "./fix.mjs";

const env = process.env;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Waits for every CI check on the PR. true only if all of them passed.
export async function waitForChecks(pr) {
  for (let i = 0; i < 20; i++) {
    const out = await sh("gh", ["pr", "checks", String(pr), "--json", "name"]).catch(() => "[]");
    if (JSON.parse(out || "[]").length) break; // checks have been registered
    await sleep(15e3);
  }
  return sh("gh", ["pr", "checks", String(pr), "--watch", "--interval", "20"]).then(() => true, () => false);
}

export async function prFiles(pr) {
  return JSON.parse(await sh("gh", ["pr", "view", String(pr), "--json", "files"])).files;
}

const BUGGY = /bug|security|crash|incorrect|wrong|break|regress|vulnerab|inject|xss/i;

// Pulls the verdict out of PR-Agent's --json-output file.
export function verdictFromPrAgent(json) {
  const find = (o, key) => (o && typeof o === "object" ? (key in o ? o[key] : Object.values(o).map((v) => find(v, key)).find((v) => v !== undefined)) : undefined);
  const sec = find(json, "security_concerns");
  const issues = find(json, "key_issues_to_review");
  const securityConcern = typeof sec === "string" ? !/^\s*no\b/i.test(sec) : Boolean(sec);
  const bugs = (Array.isArray(issues) ? issues : [])
    .filter((i) => BUGGY.test(`${i.issue_header ?? ""} ${i.issue_content ?? ""}`))
    .map((i) => `${i.relevant_file ?? ""}: ${i.issue_header ?? ""} ${i.issue_content ?? ""}`.trim());
  if (sec === undefined && issues === undefined) throw new Error("PR-Agent output had no review fields");
  return { securityConcern, bugs };
}

// PR-Agent (open source) in Docker. It posts its review on the PR and writes JSON for the gate.
async function prAgentReview(pr) {
  const repo = await sh("gh", ["repo", "view", "--json", "url", "-q", ".url"]);
  const out = await mkdtemp(path.join(tmpdir(), "pr-agent-"));
  const model = PROVIDER === "anthropic"
    ? ["-e", `CONFIG__MODEL=anthropic/${env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5"}`, "-e", "ANTHROPIC__KEY"]
    : ["-e", `CONFIG__MODEL=ollama/${env.OLLAMA_MODEL ?? "qwen2.5-coder:7b"}`, "-e", `OLLAMA__API_BASE=${env.OLLAMA_URL ?? "http://localhost:11434"}`,
       "-e", "CONFIG__CUSTOM_MODEL_MAX_TOKENS=32768"];
  try {
    await sh("docker", ["run", "--rm", "--network", "host", "-v", `${out}:/out`,
      "-e", "GITHUB__USER_TOKEN", // values come from the env below, so tokens stay out of `ps`
      "-e", "CONFIG__FALLBACK_MODELS=[]",
      "-e", "PR_REVIEWER__ENABLE_REVIEW_LABELS_SECURITY=true",
      "-e", "PR_REVIEWER__REQUIRE_SECURITY_REVIEW=true",
      ...model,
      env.PR_AGENT_IMAGE ?? "pragent/pr-agent:latest",
      "--pr_url", `${repo}/pull/${pr}`, "--json-output", "/out/review.json", "review"],
      ROOT, { GITHUB__USER_TOKEN: await sh("gh", ["auth", "token"]), ANTHROPIC__KEY: env.ANTHROPIC_API_KEY ?? "" });
    return verdictFromPrAgent(JSON.parse(await readFile(path.join(out, "review.json"), "utf8")));
  } finally {
    await rm(out, { recursive: true, force: true });
  }
}

const SCHEMA = { type: "object", required: ["securityConcern", "bugs", "summary"], properties: {
  securityConcern: { type: "boolean" }, bugs: { type: "array", items: { type: "string" } }, summary: { type: "string" } } };

// Read-only Claude Code review on the user's subscription, posted to the PR as a comment.
async function claudeReview(pr) {
  const diff = await sh("gh", ["pr", "diff", String(pr)]);
  const out = await claudeCode(`Review this pull request diff for a Next.js app as a strict senior reviewer.
Set securityConcern=true for any vulnerability (XSS, injection, secrets, unsafe eval, new network calls, supply chain).
List in bugs every real defect: wrong logic, a crash, a regression, a test that does not test the fix. Leave out style nits.
You may read the repository files for context. The diff:

${diff}`, ROOT, { tools: "Read,Glob,Grep", extraArgs: ["--json-schema", JSON.stringify(SCHEMA)] });
  const v = out.structured_output ?? JSON.parse(out.result);
  await sh("gh", ["pr", "comment", String(pr), "--body", `### AI review (Claude Code)\n\n${v.summary}\n\n**Security concern:** ${v.securityConcern ? "yes" : "no"}\n**Possible bugs:** ${v.bugs.length ? `\n${v.bugs.map((b) => `- ${b}`).join("\n")}` : "none"}`]);
  return { securityConcern: v.securityConcern, bugs: v.bugs };
}

export const review = (pr) => (PROVIDER === "claude-code" ? claudeReview(pr) : prAgentReview(pr));
