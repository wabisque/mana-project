// Composes a combination into a scratch folder and proves it: installs from the tarballs of the Mana packages given (`--tarballs <folder>`), or from the registry, typechecks (`mana-tsc`), runs the
// tests and builds. `node installer/lib/verify.mjs auth` — the kit (auth, the only one).
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compose, KITS } from "./compose.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const args = process.argv.slice(2);
const tarballs = args.includes("--tarballs") ? resolve(args[args.indexOf("--tarballs") + 1]) : null;
const keep = args.includes("--keep");
const kit = args.find((arg, index) => KITS.includes(arg) && args[index - 1] != "--tarballs") ?? KITS[0];
// The Mana the project is for: MANA_VERSION, or the framework's, from the folder beside this repository (as `new.mjs` and the prepack do).
const mana = process.env.MANA_VERSION ?? JSON.parse(readFileSync(join(root, "..", "mana-framework", "packages", "mana", "package.json"), "utf8")).version;
const target = mkdtempSync(join(tmpdir(), `mana-verify-${kit}-`));
const run = (command, commandArgs, options = {}) => spawnSync(command, commandArgs, { cwd: target, encoding: "utf8", ...options });
const step = (label, result) => {
  const ok = result.status === 0;

  console.log(`${ok ? "ok  " : "FAIL"} ${label}`);

  if(!ok) {
    console.log((result.stdout + result.stderr).split("\n").slice(-25).join("\n"));
    process.exitCode = 1;
  }

  return ok;
};

console.log(`\n== ${kit}  (${target})`);

const { applied } = compose({ skeleton: root, kits: join(root, "kits"), target, answers: { name: "Verify App", slug: `verify_${kit}`, kit, options: [] }, frameworkRange: `^${mana}` });

console.log(`   applied: ${applied.join(", ") || "nothing"}`);

if(tarballs) {
  const manifest = JSON.parse(readFileSync(join(target, "package.json"), "utf8"));
  const files = Object.fromEntries(readdirSync(tarballs).map(file => [`@mana-js/${file.replace(/^mana-js-/, "").replace(/-\d+\.\d+\.\d+\.tgz$/, "")}`, join(tarballs, file)]));

  for(const name of Object.keys(manifest.dependencies ?? {}))
    if(files[name])
      manifest.dependencies[name] = `file:${files[name]}`;

  manifest.overrides = Object.fromEntries(Object.entries(files).map(([name, file]) => [name, `file:${file}`]));
  writeFileSync(join(target, "package.json"), JSON.stringify(manifest, null, 2));
}

const installed = step("npm install", run("npm", ["install", "--no-audit", "--no-fund"]));
const typed = installed && step("typecheck (mana-tsc)", run("npx", ["mana-tsc"]));
const tested = typed && step("tests", run("npm", ["test"], { timeout: 240000, killSignal: "SIGKILL" }));
const built = tested && step("build", run("npm", ["run", "build"]));

if(tested) {
  const summary = /ℹ pass (\d+)/.exec(run("npm", ["test"]).stdout)?.[1];

  console.log(`   ${summary ?? "?"} tests passed`);
}

if(!keep && built)
  rmSync(target, { recursive: true, force: true });
