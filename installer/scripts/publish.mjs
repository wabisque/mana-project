// Publishes `create-mana`: `node scripts/publish.mjs` checks what would be sent and sends nothing; `--publish` publishes it, from a terminal where you're logged in (`npm login`), or from CI
// (`.github/workflows/ci.yml`: trusted publishing, OIDC, no token). A version npm has already is skipped, so a run can be repeated.
//
// The installer is versioned on its own (Mana's packages have theirs), so it doesn't have to match the framework's. It refuses to go on if the Mana a new project would ask for (`versions.json` at pack time:
// the framework's version beside this repository, or MANA_VERSION) isn't on npm, the changelog has no dated entry for the installer's version, or the tarball lacks what `create-mana` needs
// (the starter, the kit, the changelog) or holds a key or a test of the installer's own.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const publish = process.argv.includes("--publish");
const run = (command, args, options = {}) => spawnSync(command, args, { cwd: here, encoding: "utf8", shell: process.platform == "win32", ...options });
const problems = [];
const manifest = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));
const framework = resolve(here, "..", "..", "mana-framework", "packages", "mana", "package.json");
const manaVersion = process.env.MANA_VERSION ?? (existsSync(framework) ? JSON.parse(readFileSync(framework, "utf8")).version : null);

if(!manaVersion)
  problems.push("The version of Mana the starter asks for isn't known: put mana-framework beside mana-project, or set MANA_VERSION.");
else {
  const there = run("npm", ["view", `@mana-js/mana@${manaVersion}`, "version"]);

  if(there.status !== 0 || there.stdout.trim() != manaVersion)
    problems.push(`@mana-js/mana@${manaVersion}, the Mana a new project would ask for, isn't on npm: release the framework first, or say which Mana with MANA_VERSION.`);
}

const changelog = join(here, "CHANGELOG.md");

if(!existsSync(changelog) || !new RegExp(`^## \\[${manifest.version.replaceAll(".", "\\.")}\\] - \\d{4}-\\d{2}-\\d{2}$`, "m").test(readFileSync(changelog, "utf8")))
  problems.push(`CHANGELOG.md has no dated entry for ${manifest.version}.`);

if(manifest.publishConfig?.access != "public" || manifest.license != "MIT" || !existsSync(join(here, "LICENSE")))
  problems.push("The installer needs publishConfig.access \"public\", \"license\": \"MIT\" and a LICENSE file.");

if(!/github\.com\/wabisque\/mana-project(\.git)?$/.test(manifest.repository?.url ?? ""))
  problems.push("repository.url must be the GitHub repository (wabisque/mana-project): npm's trusted publishing checks it.");

// What would be packed: prepack's copy of the starter, the kits and the version (run here, so its words stay out of npm's JSON), then npm's own list.
const prepared = run(process.execPath, ["scripts/prepack.mjs"], { env: { ...process.env, ...(manaVersion ? { MANA_VERSION: manaVersion } : {}) } });
const packed = prepared.status === 0 ? run("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"]) : prepared;
let paths = [];

if(packed.status !== 0)
  problems.push(`packing failed: ${(packed.stderr.trim() || packed.stdout.trim()).split("\n").at(-1)}`);
else {
  const parsed = JSON.parse(packed.stdout);

  paths = (Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0]).files.map(file => file.path);

  for(const needed of ["bin/create-mana.mjs", "lib/new.mjs", "lib/compose.mjs", "lib/prompts.mjs", "versions.json", "CHANGELOG.md", "template/package.json", "template/src/api/page.ts", "kits/auth/kit.json"])
    if(!paths.includes(needed))
      problems.push(`The tarball lacks ${needed}.`);

  const bad = paths.filter(path => /(^|\/)\.env$|\.(pem|key|p12)$/.test(path) || /^kits\/(none|organisations)\//.test(path) || (/\.test\.(mjs|ts)$/.test(path) && !/^(template|kits)\//.test(path)));

  if(bad.length)
    problems.push(`The tarball would hold ${bad.slice(0, 3).join(", ")}.`);
}

// prepack's work is taken away again, so the repository holds one copy.
run(process.execPath, ["scripts/prepack.mjs", "--clean"]);

console.log(`${manifest.name}@${manifest.version}: ${paths.length} files, for Mana ${manaVersion ?? "?"}`);

if(problems.length) {
  console.error(`\n${problems.length} problem${problems.length == 1 ? "" : "s"}:\n${problems.map(problem => `  - ${problem}`).join("\n")}`);
  process.exit(1);
}

if(!publish) {
  console.log("\nNothing was published (a dry run). To publish: node scripts/publish.mjs --publish");
  process.exit(0);
}

const spec = `${manifest.name}@${manifest.version}`;
const there = run("npm", ["view", spec, "version"]);

if(there.status === 0 && there.stdout.trim() == manifest.version) {
  console.log(`skip ${spec} (already published)`);
  process.exit(0);
}

// Under a workflow npm trusts (OIDC) there's no login to look for; anywhere else, someone has to be signed in.
const trusted = Boolean(process.env.ACTIONS_ID_TOKEN_REQUEST_URL) && !process.env.NODE_AUTH_TOKEN;

if(!trusted && run("npm", ["whoami"]).status !== 0) {
  console.error("You're not logged in to npm: run `npm login` (or set NODE_AUTH_TOKEN), then this again.");
  process.exit(1);
}

console.log(`publish ${spec}`);
// `MANA_VERSION` goes to prepack (run by npm's `prepack` hook) so the version written is the one checked above.
process.exit(spawnSync("npm", ["publish", "--access", "public"], { cwd: here, stdio: "inherit", shell: process.platform == "win32", env: { ...process.env, ...(manaVersion ? { MANA_VERSION: manaVersion } : {}) } }).status ?? 1);
