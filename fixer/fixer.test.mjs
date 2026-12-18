import { test } from "node:test";
import assert from "node:assert/strict";
import { toRepoPath, parseEvent, mapFrames } from "./stack.mjs";
import { decide } from "./policy.mjs";
import { safePath } from "./fix.mjs";
import { verdictFromPrAgent } from "./review.mjs";

test("toRepoPath normalizes bundler source names", () => {
  assert.equal(toRepoPath("turbopack:///[project]/app/bugs/click/page.tsx"), "app/bugs/click/page.tsx");
  assert.equal(toRepoPath("webpack://_N_E/./lib/asset.ts"), "lib/asset.ts");
  assert.equal(toRepoPath("turbopack:///[project]/node_modules/react/index.js"), null);
});

test("parseEvent reads GlitchTip entries, innermost frame first", () => {
  const e = parseEvent({ entries: [{ type: "exception", data: { values: [{ type: "TypeError", value: "x is undefined",
    stacktrace: { frames: [{ absPath: "https://s/a.js", lineNo: 1, colNo: 2 }, { absPath: "https://s/b.js", lineNo: 3, colNo: 4, function: "f" }] } }] } }] });
  assert.equal(e.type, "TypeError");
  assert.equal(e.frames[0].url, "https://s/b.js");
});

// One mapping: generated 1:1 -> source 0, original line 5 col 0 ("AAIA" = [0,0,4,0] deltas).
const MAP = JSON.stringify({ version: 3, sources: ["turbopack:///[project]/app/bugs/click/page.tsx"], names: [], mappings: "AAIA" });

test("mapFrames maps through our own source maps only", async () => {
  const fetched = [];
  const fetchText = async (url) => (fetched.push(url), url.endsWith(".js") ? "code\n//# sourceMappingURL=y.js.map" : MAP);
  const frames = [{ url: "https://me.github.io/shop/_next/static/chunks/x.js", line: 1, col: 1 },
                  { url: "https://evil.example/x.js", line: 1, col: 1 }];
  const out = await mapFrames(frames, { siteUrl: "https://me.github.io/shop/", fetchText });
  assert.deepEqual(out.map((f) => [f.file, f.line]), [["app/bugs/click/page.tsx", 5]]);
  assert.deepEqual(fetched, ["https://me.github.io/shop/_next/static/chunks/x.js", "https://me.github.io/shop/_next/static/chunks/y.js.map"]);
});

test("safePath only allows app source and tests", () => {
  assert.equal(safePath("./app/bugs/click/page.tsx"), "app/bugs/click/page.tsx");
  assert.equal(safePath("__tests__/cart.test.tsx"), "__tests__/cart.test.tsx");
  for (const bad of ["package.json", ".github/workflows/ci.yml", "app/../package.json", "/etc/passwd", "app/x.sh", "fixer/index.mjs"])
    assert.equal(safePath(bad), null, bad);
});

const clean = { securityConcern: false, bugs: [] };
const files = [{ path: "app/bugs/click/page.tsx", additions: 3, deletions: 1 }, { path: "__tests__/cart.test.tsx", additions: 15, deletions: 0 }];

test("policy merges a small, green, clean fix", () => {
  assert.deepEqual(decide({ checksPassed: true, files, review: clean }), { merge: true, reasons: [] });
});

test("policy blocks on any failed gate", () => {
  const blocked = (o) => !decide({ checksPassed: true, files, review: clean, ...o }).merge;
  assert.ok(blocked({ checksPassed: false }));
  assert.ok(blocked({ review: null }));
  assert.ok(blocked({ review: { securityConcern: true, bugs: [] } }));
  assert.ok(blocked({ review: { securityConcern: false, bugs: ["off by one"] } }));
  assert.ok(blocked({ files: [...files, { path: "package.json", additions: 1, deletions: 0 }] }));
  assert.ok(blocked({ files: [{ path: ".github/workflows/ci.yml", additions: 1, deletions: 0 }] }));
  assert.ok(blocked({ files: [{ path: "app/a.tsx", additions: 300, deletions: 0 }] }));
  assert.ok(blocked({ files: [] }));
});

test("verdictFromPrAgent reads security and bug findings", () => {
  const ok = verdictFromPrAgent({ review: { security_concerns: "No", key_issues_to_review: [] } });
  assert.deepEqual(ok, clean);
  const bad = verdictFromPrAgent({ review: { security_concerns: "XSS via innerHTML", key_issues_to_review: [{ issue_header: "Possible Bug", issue_content: "null deref", relevant_file: "app/a.tsx" }] } });
  assert.equal(bad.securityConcern, true);
  assert.equal(bad.bugs.length, 1);
  assert.throws(() => verdictFromPrAgent({}));
});
