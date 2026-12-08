// Composing a project: which kits and options a choice means, the lines a patch adds at a marker (and only at one that's there once), the conditionals, a script that stays executable, and a
// whole project made into a folder — the skeleton with a kit and an option over it, named for the app.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chosen, compose, conditionals, patched } from "../lib/compose.mjs";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));

test("Auth is the only starter kit, and the one chosen when none is said (Mana has no options: Coven's installer has them)", () => {
  assert.deepEqual(chosen({ kit: "auth" }), ["auth"]);
  assert.deepEqual(chosen({}), ["auth"]);
  assert.throws(() => chosen({ kit: "none" }), /starter kit must be one of auth; "none" isn't/);
  assert.throws(() => chosen({ kit: "organisations" }), /starter kit must be one of/);
  assert.throws(() => chosen({ kit: "auth", options: ["magic"] }), /Unknown option: magic/);
});

test("a patch goes in front of its marker, which stays for the next; a marker that isn't there once is an error", () => {
  assert.equal(patched("a\n  // @mana:x\nb", "f", "x", ["  one", "  two"]), "a\n  one\n  two\n  // @mana:x\nb");
  assert.equal(patched("// @mana:routes-auth\n// @mana:routes", "f", "routes", ["X"]), "// @mana:routes-auth\nX\n// @mana:routes", "routes is not routes-auth");
  assert.throws(() => patched("a", "f", "x", []), /found it 0 times/);
  assert.throws(() => patched("// @mana:x\n// @mana:x", "f", "x", []), /found it 2 times/);
});

test("conditionals keep or drop lines and words, nested, whatever comment marker the file uses", () => {
  const on = new Set(["auth"]);

  assert.equal(conditionals("a\n// {{#if auth}}\nb\n// {{#if realtime}}\nX\n// {{/if}}\nc\n// {{/if}}\n# {{#unless auth}}\nNO\n# {{/unless}}\nz", on), "a\nb\nc\nz");
  assert.equal(conditionals("One {{#if auth}}four{{/if}}{{#unless auth}}three{{/unless}} x{{#if realtime}} and /ws{{/if}}.", on), "One four x.");
  assert.throws(() => conditionals("{{#if x}}\na", on), /never closed/);
  assert.throws(() => conditionals("{{/if}}", on), /nothing to close/);
});

test("a project: the skeleton named for the app, the kit's files and patches, no repository's own folders, Mana asked for by version", () => {
  const target = mkdtempSync(join(tmpdir(), "mana-compose-"));
  const { applied, files } = compose({ skeleton: root, kits: join(root, "kits"), target, answers: { name: "North Star", slug: "north_star", kit: "auth", options: [] }, frameworkRange: "^0.1.0" });
  const read = path => readFileSync(join(target, path), "utf8");

  assert.deepEqual(applied, ["auth"]);
  assert.ok(files.includes("src/stores/session.ts") && files.includes("src/views/SignIn.mana"), "the kit's files");
  assert.ok(!files.includes("src/views/Profile.mana") && !files.some(path => /organisation/i.test(path)), "no profile, no organisations");
  assert.ok(!files.some(path => path.startsWith("installer/") || path.startsWith("kits/") || path == "package-lock.json"), "the repository's own");
  assert.match(read("src/main.ts"), /useSession[\s\S]*session\.load\(\)[\s\S]*signedOut/, "the session loaded before the router, and signedOut sent to sign in");
  assert.match(read("src/router/index.ts"), /router\.middleware\("auth"[\s\S]*router\.middleware\("guest"/, "the guards");
  assert.match(read("index.html"), /<title>North Star<\/title>/);
  assert.match(read("src/components/AppLayout.mana"), /North Star/);
  assert.ok(!/mana_starter|Mana Starter|MANA_STARTER/i.test(files.filter(path => /\.(ts|json|md|mana|html|css)$/.test(path)).map(read).join("\n")), "no sentinel left");
  assert.ok(!/\{\{#/.test(files.filter(path => /\.(ts|md|mana|html|css)$/.test(path)).map(read).join("\n")), "no conditional left");

  const manifest = JSON.parse(read("package.json"));

  assert.equal(manifest.name, "north_star");
  assert.equal(manifest.dependencies["@mana-js/mana"], "^0.1.0");
});

test("a `_gitignore` in the packed starter is a `.gitignore` in the project: npm leaves the dotted name out of what it packs", () => {
  const skeleton = mkdtempSync(join(tmpdir(), "coven-skeleton-"));
  const kits = mkdtempSync(join(tmpdir(), "coven-kits-"));
  const target = mkdtempSync(join(tmpdir(), "mana-compose-"));

  mkdirSync(join(kits, "auth"));
  writeFileSync(join(kits, "auth", "kit.json"), JSON.stringify({ id: "auth", type: "kit" }));
  mkdirSync(join(skeleton, "nested"));
  writeFileSync(join(skeleton, "_gitignore"), "node_modules\n.env\n");
  writeFileSync(join(skeleton, "nested", "_gitignore"), "x\n");
  writeFileSync(join(skeleton, "package.json"), JSON.stringify({ name: "s", dependencies: {} }));
  compose({ skeleton, kits, target, answers: { name: "X", slug: "x", kit: "auth", options: [] }, frameworkRange: "^0.1.0" });

  assert.equal(readFileSync(join(target, ".gitignore"), "utf8"), "node_modules\n.env\n");
  assert.equal(readFileSync(join(target, "nested", ".gitignore"), "utf8"), "x\n");
});
