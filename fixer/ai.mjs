import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const env = process.env;
export const PROVIDER = env.AI_PROVIDER ?? "ollama"; // ollama | anthropic | claude-code

// Text completion for ollama/anthropic. claude-code edits files itself, see claudeCode().
export async function complete(system, user) {
  if (PROVIDER === "ollama") {
    const res = await post(`${env.OLLAMA_URL ?? "http://localhost:11434"}/v1/chat/completions`, {}, {
      model: env.OLLAMA_MODEL ?? "qwen2.5-coder:7b",
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      response_format: { type: "json_object" },
      temperature: 0.1,
    });
    return res.choices[0].message.content;
  }
  if (PROVIDER === "anthropic") {
    const res = await post("https://api.anthropic.com/v1/messages",
      { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
      { model: env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5", max_tokens: 8000, system, messages: [{ role: "user", content: user }] });
    return res.content.filter((c) => c.type === "text").map((c) => c.text).join("");
  }
  throw new Error(`complete() is not used with AI_PROVIDER=${PROVIDER}`);
}

// Headless Claude Code on the user's subscription. File tools only: no Bash, no network.
export async function claudeCode(prompt, cwd, { tools = "Read,Edit,Write,Glob,Grep", extraArgs = [] } = {}) {
  const { stdout } = await run("claude", [
    "-p", prompt, "--output-format", "json", "--permission-mode", "acceptEdits",
    "--allowedTools", tools, "--disallowedTools", "Bash,WebFetch,WebSearch",
    ...(env.CLAUDE_MODEL ? ["--model", env.CLAUDE_MODEL] : []), ...extraArgs,
  ], { cwd, maxBuffer: 20e6, timeout: 15 * 60e3 });
  const out = JSON.parse(stdout);
  if (out.is_error) throw new Error(`claude -p failed: ${out.result}`);
  return out;
}

// Models sometimes wrap JSON in prose or ``` fences.
export function parseJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error(`no JSON object in model output: ${text.slice(0, 200)}`);
  return JSON.parse(text.slice(start, end + 1));
}

async function post(url, headers, body) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${url}: ${res.status} ${await res.text()}`);
  return res.json();
}
