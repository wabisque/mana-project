// `create-mana`: a project made with everything said on the command line (nothing installed, no one asked), the ones it refuses, and a whole interactive session typed into a terminal — the
// install declined — that makes the same project the flags would.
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
  const code = await run([path, "--kit=auth", "--no-install"], io);

  assert.equal(code, 0, io.text());
  assert.ok(existsSync(join(path, "src/views/Register.mana")) && existsSync(join(path, "src/views/SignIn.mana")) && existsSync(join(path, "vite.config.ts")) && existsSync(join(path, ".gitignore")));
  assert.match(read(path, "index.html"), /<title>North Star Web<\/title>/);
  assert.equal(JSON.parse(read(path, "package.json")).name, "north_star_web");
  assert.match(JSON.parse(read(path, "package.json")).dependencies["@mana-js/mana"], /^\^\d+\.\d+\.\d+/);
  assert.match(io.text(), /North Star Web is in/);
  assert.match(io.text(), /npm install/);
  assert.match(io.text(), /npm run dev/);
});

test("--name names the app; Auth is the kit made when none is said, with no profile page and no organisations", async () => {
  const path = folder();
  const io = terminal();

  await run([path, "--name=Gradebook", "--no-install"], io);

  assert.match(read(path, "index.html"), /<title>Gradebook<\/title>/);
  assert.ok(existsSync(join(path, "src/stores/session.ts")) && existsSync(join(path, "src/views/SignIn.mana")), "the sign-in");
  assert.ok(!existsSync(join(path, "src/views/Profile.mana")) && !existsSync(join(path, "src/api/profile.ts")), "no profile");
  assert.ok(!existsSync(join(path, "src/views/Members.mana")), "no organisations");
});

test("it refuses what can't be: a kit that isn't one, a folder with things in it", async () => {
  const io = terminal();

  assert.equal(await run([folder(), "--kit=teams", "--no-install"], io), 1);
  assert.match(io.text(), /starter kit must be one of/);

  for(const gone of ["none", "organisations"])
    assert.equal(await run([folder(), `--kit=${gone}`, "--no-install"], terminal()), 1, `${gone} is gone`);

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

test("an interactive session asks for the install and nothing about kits — the same project the flags make", async () => {
  const path = folder();
  const io = terminal(true);
  const done = run([path], io);

  // Install: no.
  await io.press("n", "\r");

  assert.equal(await done, 0, io.text());
  assert.ok(!/starter kit/.test(io.text()), "no question about kits");
  assert.ok(existsSync(join(path, "src/views/SignIn.mana")), "Auth");
});
