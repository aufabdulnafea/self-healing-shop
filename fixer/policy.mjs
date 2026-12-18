// The merge gate. AI output only ever adds blockers; it can never override a failed check.
export const LIMITS = { maxFiles: 5, maxLines: 200 };
export const PROTECTED = [/^\.github\//, /^package\.json$/, /^pnpm-lock\.yaml$/, /^pnpm-workspace\.yaml$/, /(^|\/)\.env/, /^fixer\//, /^scripts\//, /^next\.config\./, /^docker-compose\.yml$/, /^eslint\.config\./, /^vitest\.config\./, /^tsconfig\.json$/];

// files: [{ path, additions, deletions }] (gh pr view --json files)
// review: { securityConcern: boolean, bugs: string[] } from review.mjs
export function decide({ checksPassed, files, review }) {
  const reasons = [];
  if (!checksPassed) reasons.push("CI checks did not pass");
  if (!files?.length) reasons.push("PR has no changed files");
  if (files?.length > LIMITS.maxFiles) reasons.push(`changes ${files.length} files (max ${LIMITS.maxFiles})`);
  const lines = (files ?? []).reduce((n, f) => n + f.additions + f.deletions, 0);
  if (lines > LIMITS.maxLines) reasons.push(`changes ${lines} lines (max ${LIMITS.maxLines})`);
  for (const f of files ?? []) if (PROTECTED.some((re) => re.test(f.path))) reasons.push(`touches protected path ${f.path}`);
  if (!review) reasons.push("AI review missing");
  else {
    if (review.securityConcern) reasons.push("AI review flagged a security concern");
    for (const b of review.bugs ?? []) reasons.push(`AI review flagged a possible bug: ${b}`);
  }
  return { merge: reasons.length === 0, reasons };
}
