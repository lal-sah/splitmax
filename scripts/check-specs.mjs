#!/usr/bin/env node
// Spec Kit gate for CI: checks the constitution and every specs/NNN-name/ feature folder.
// Usage: node scripts/check-specs.mjs [repoRoot]
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.argv[2] ?? ".");
const errors = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);
const read = (p) => readFileSync(p, "utf8");

// --- Constitution ---
const constPath = join(root, ".specify/memory/constitution.md");
if (!existsSync(constPath)) fail(".specify/memory/constitution.md", "missing");
else {
  const c = read(constPath);
  const left = [...new Set(c.match(/\[[A-Z][A-Z0-9_]{2,}\]/g) ?? [])];
  if (left.length) fail(".specify/memory/constitution.md", `unfilled placeholders ${left.join(", ")}`);
  if (!/\*\*Version\*\*:\s*\d+\.\d+\.\d+/.test(c)) fail(".specify/memory/constitution.md", "missing **Version**: X.Y.Z line");
}

// --- Feature folders ---
const specsDir = join(root, "specs");
const features = existsSync(specsDir) ? readdirSync(specsDir).filter((d) => statSync(join(specsDir, d)).isDirectory()) : [];
const TEMPLATE_LEFTOVERS = [/\[FEATURE NAME\]/, /\[FEATURE\]/, /\[###-feature-name\]/, /\[DATE\]/, /\[Brief Title\]/, /\$ARGUMENTS/];
const seenNumbers = new Map();

for (const dir of features) {
  const where = `specs/${dir}`;
  const m = /^(\d{3})-[a-z0-9]+(?:-[a-z0-9]+)*$/.exec(dir);
  if (!m) {
    fail(where, "folder name must look like 001-short-name");
    continue;
  }
  if (seenNumbers.has(m[1])) fail(where, `duplicate feature number ${m[1]} (also ${seenNumbers.get(m[1])})`);
  seenNumbers.set(m[1], dir);

  const p = (f) => join(specsDir, dir, f);
  const has = (f) => existsSync(p(f));
  if (!has("spec.md")) {
    fail(where, "missing spec.md (run /speckit-specify)");
    continue;
  }
  if (has("tasks.md") && !has("plan.md")) fail(where, "tasks.md exists without plan.md");

  for (const f of ["spec.md", "plan.md", "tasks.md"].filter(has)) {
    const text = read(p(f));
    if (/\[NEEDS CLARIFICATION/.test(text)) fail(`${where}/${f}`, "unresolved [NEEDS CLARIFICATION] (run /speckit-clarify)");
    for (const re of TEMPLATE_LEFTOVERS) if (re.test(text)) fail(`${where}/${f}`, `template placeholder left: ${re.source.replace(/\\/g, "")}`);
  }

  const spec = read(p("spec.md"));
  for (const h of ["## User Scenarios & Testing", "## Requirements", "## Success Criteria"]) {
    if (!spec.includes(h)) fail(`${where}/spec.md`, `missing section "${h}"`);
  }
  const frs = spec.match(/\*\*FR-\d{3}\*\*/g) ?? [];
  if (!frs.length) fail(`${where}/spec.md`, "no functional requirements (**FR-001**: ...)");
  const dupFr = frs.filter((x, i) => frs.indexOf(x) !== i);
  if (dupFr.length) fail(`${where}/spec.md`, `duplicate requirement IDs ${[...new Set(dupFr)].join(", ")}`);

  if (has("plan.md") && !/## Constitution Check/.test(read(p("plan.md")))) fail(`${where}/plan.md`, "missing Constitution Check section");

  const status = /\*\*Status\*\*:\s*([A-Za-z ]+)/.exec(spec)?.[1]?.trim();
  if (status === "Implemented") {
    if (!has("tasks.md")) fail(where, "Status is Implemented but tasks.md is missing");
    else {
      const open = (read(p("tasks.md")).match(/^\s*- \[ \]/gm) ?? []).length;
      if (open) fail(`${where}/tasks.md`, `Status is Implemented but ${open} task(s) are unchecked`);
    }
  }
}

if (errors.length) {
  console.error(`Spec check failed (${errors.length}):\n` + errors.map((e) => `  ✕ ${e}`).join("\n"));
  process.exit(1);
}
console.log(`Spec check passed: constitution OK, ${features.length} feature spec(s).`);
