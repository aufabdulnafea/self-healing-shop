import { SourceMap } from "node:module";

const IN_APP = /^(app|lib|components)\//;

// "turbopack:///[project]/app/x.tsx", "webpack://_N_E/./app/x.tsx", "app://./app/x.tsx" -> "app/x.tsx"
export function toRepoPath(source) {
  const m = String(source).match(/(?:\[project\]\/|\.\/|^)((?:app|lib|components)\/[^?#\s]+)$/);
  return m && !m[1].includes("node_modules") ? m[1] : null;
}

// Sentry/GlitchTip event -> { type, value, frames: [{ url, line, col, fn }] }, innermost frame first.
export function parseEvent(event) {
  const exc = event.entries?.find((e) => e.type === "exception")?.data?.values?.at(-1)
    ?? event.exception?.values?.at(-1);
  const frames = (exc?.stacktrace?.frames ?? [])
    .map((f) => ({ url: f.absPath ?? f.abs_path ?? f.filename, line: f.lineNo ?? f.lineno, col: f.colNo ?? f.colno, fn: f.function }))
    .filter((f) => f.url && f.line)
    .reverse();
  return { type: exc?.type ?? "Error", value: exc?.value ?? event.title ?? "", frames };
}

// Maps minified browser frames to repo files using the public .js.map next to each chunk.
// Event data is untrusted (anyone can post to a DSN): only fetch maps from our own site.
export async function mapFrames(frames, { siteUrl = process.env.SITE_URL, fetchText = defaultFetch } = {}) {
  const maps = new Map();
  const out = [];
  for (const f of frames) {
    const direct = toRepoPath(f.url);
    if (direct) { out.push({ file: direct, line: f.line, fn: f.fn }); continue; }
    if (!siteUrl || !f.url.startsWith(siteUrl) || !/^https?:\/\/[^?#]+\.js$/.test(f.url)) continue;
    if (!maps.has(f.url)) maps.set(f.url, loadMap(f.url, siteUrl, fetchText).catch(() => null));
    const map = await maps.get(f.url);
    // SourceMap.findOrigin takes 1-based line/column, the same as browser stack frames.
    const o = map?.findOrigin(f.line, f.col ?? 1);
    const file = o?.fileName && toRepoPath(o.fileName);
    if (file) out.push({ file, line: o.lineNumber, fn: o.name ?? f.fn });
  }
  return out.filter((f) => IN_APP.test(f.file));
}

// Turbopack names maps differently from their chunk, so follow the chunk's sourceMappingURL comment.
async function loadMap(jsUrl, siteUrl, fetchText) {
  const ref = (await fetchText(jsUrl)).match(/\/\/# sourceMappingURL=(\S+)\s*$/)?.[1];
  const mapUrl = new URL(ref ?? `${jsUrl}.map`, jsUrl).href;
  if (!mapUrl.startsWith(siteUrl)) return null;
  return new SourceMap(JSON.parse(await fetchText(mapUrl)));
}

async function defaultFetch(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}
