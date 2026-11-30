// `create-mana`: a project made with everything said on the command line (nothing installed, no one asked), the ones it refuses, and a whole interactive session typed into a terminal — the kit chosen
// with the arrows, the install declined — that makes the same project the flags would.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { run, slugOf, titleOf } from "../lib/new.mjs";

function terminal(tty = false) {
  const input = new PassThrough();
  const output = new PassThrough();
  let written = "";

  input.isTTY = tty;
  input.setRawMode = () => input;
  output.isTTY = tty;
  output.on("data", chunk => written += chunk);

  return { input, output, text: () => written.replace(/\x1b\[[0-9;]*[A-Za-z]/g, ""), press: async (...keys) => { for(const key of keys) { await new Promise(resolve => setImmediate(resolve)); input.write(key); } } };
}

const folder = () => join(mkdtempSync(join(tmpdir(), "mana-new-")), "north-star-web");
const read = (path, file) => readFileSync(join(path, file), "utf8");

test("names: a folder is a slug for the package, and a title for people", () => {
  assert.equal(slugOf("north-star Web"), "north_star_web");
  assert.equal(slugOf("2026-app"), "app_2026_app");
  assert.equal(titleOf("north-star-web"), "North Star Web");
});

test("with everything said: the project, named for the folder, with the kit's pages, and what to do next", async () => {
  const path = folder();
  const io = terminal();
  const code = await run([path, "--kit=organisations", "--no-install"], io);

  assert.equal(code, 0, io.text());
  assert.ok(existsSync(join(path, "src/views/Members.mana")) && existsSync(join(path, "src/views/SignIn.mana")) && existsSync(join(path, "vite.config.ts")) && existsSync(join(path, ".gitignore")));
  assert.match(read(path, "index.html"), /<title>North Star Web<\/title>/);
  assert.equal(JSON.parse(read(path, "package.json")).name, "north_star_web");
  assert.match(JSON.parse(read(path, "package.json")).dependencies["@mana-js/mana"], /^\^\d+\.\d+\.\d+/);
  assert.match(io.text(), /North Star Web is in/);
  assert.match(io.text(), /npm install/);
  assert.match(io.text(), /npm run dev/);
});

test("--name names the app; the bare kit has no sign-in", async () => {
  const path = folder();
  const io = terminal();

  await run([path, "--kit=none", "--name=Gradebook", "--no-install"], io);

  assert.match(read(path, "index.html"), /<title>Gradebook<\/title>/);
  assert.ok(!existsSync(join(path, "src/stores/session.ts")), "no session");
  assert.ok(!existsSync(join(path, "src/views/SignIn.mana")), "no sign-in page");
});

test("it refuses what can't be: a kit that isn't one, a folder with things in it", async () => {
  const io = terminal();

  assert.equal(await run([folder(), "--kit=teams", "--no-install"], io), 1);
  assert.match(io.text(), /starter kit must be one of/);

  const full = folder();

  mkdirSync(full, { recursive: true });
  writeFileSync(join(full, "keep.txt"), "mine");

  const again = terminal();

  assert.equal(await run([full, "--no-install"], again), 1);
  assert.match(again.text(), /isn't empty/);
  assert.equal(readFileSync(join(full, "keep.txt"), "utf8"), "mine");
});

test("with no folder and no one to ask: usage, and a failure; --help is usage and a success", async () => {
  const io = terminal();

  assert.equal(await run([], io), 1);
  assert.match(io.text(), /Usage: npm create mana/);
  assert.equal(await run(["--help"], terminal()), 0);
});

test("an interactive session: the arrows choose the kit, the install is declined — the same project the flags make", async () => {
  const path = folder();
  const io = terminal(true);
  const done = run([path], io);

  // Kit: Auth is lit first; down to Organisations. Install: no.
  await io.press("\x1b[B", "\r");
  await io.press("n", "\r");

  assert.equal(await done, 0, io.text());
  assert.match(io.text(), /Which starter kit would you like\?/);
  assert.ok(existsSync(join(path, "src/views/Members.mana")), "Organisations");
  assert.ok(existsSync(join(path, "src/views/SignIn.mana")), "and Auth under it");
});

test("the guided session lists the kits in order, the bare one first and Auth lit", async () => {
  const io = terminal(true);
  const done = run([folder()], io);

  await io.press("\r");
  await io.press("n", "\r");
  await done;

  const text = io.text();

  assert.ok(text.indexOf("None") < text.indexOf("Auth") && text.indexOf("Auth") < text.indexOf("Organisations"));
});
