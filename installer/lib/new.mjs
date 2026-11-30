// `create-mana <folder>`: asks what the application is to have, makes the folder from the starter and the kit chosen, and — if asked — installs what it needs. Everything it asks can be said on the
// command line (`--kit`, `--name`, `--no-install`, `--yes`), so it runs with no one there.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { check, compose, KITS } from "./compose.mjs";
import { confirm, select, text } from "./prompts.mjs";

const here = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// Published, the starter and the kits are beside this file's folder (`template/`, `kits/`, made by `npm pack`); in the repository they're the repository itself.
const packed = existsSync(join(here, "template"));
const skeleton = packed ? join(here, "template") : resolve(here, "..");
const kitsFolder = packed ? join(here, "kits") : resolve(here, "..", "kits");

const TITLES = { none: "None", auth: "Auth", organisations: "Organisations" };
const dim = text => `\x1b[2m${text}\x1b[22m`;
const bold = text => `\x1b[1m${text}\x1b[22m`;

// The kits' own words, from their kit.json.
const about = id => JSON.parse(readFileSync(join(kitsFolder, id, "kit.json"), "utf8"));

// "my-school" is "my_school" to a package name: lower case, letters and digits, and not starting with a digit.
export function slugOf(text) {
  const slug = text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "app";

  return /^[0-9]/.test(slug) ? `app_${slug}` : slug;
}

// "my-school" as people read it: "My School".
export function titleOf(text) {
  return slugOf(text).split("_").map(word => word[0].toUpperCase() + word.slice(1)).join(" ");
}

function parse(argv) {
  const flags = {};
  const words = [];

  for(const arg of argv) {
    if(arg.startsWith("--")) {
      const [key, ...rest] = arg.slice(2).split("=");

      flags[key] = rest.length ? rest.join("=") : true;
    } else if(arg == "-y")
      flags.yes = true;
    else
      words.push(arg);
  }

  return { flags, words };
}

export const USAGE = `Usage: npm create mana@latest <folder> -- [options]      (or: npx create-mana <folder> [options])

  <folder>            where to make the application; its name makes the app's
  --name="My School"  the app's name as people see it, if the folder's isn't it
  --kit=<kit>         none, auth or organisations
  --no-install        don't run npm install
  --yes, -y           ask nothing: take what's said, and the defaults for the rest (the Auth kit)
  --force             make it in a folder that has things in it, writing over files of the same name

The kits: none (Vite, the router, a home page), auth (+ sign in, register, password reset, email confirmation, a profile), organisations (+ workspaces: create, switch, members, roles, invitations). The
pages are for the API the Coven starter makes (\`coven new\`), which they reach at /api.`;

// Runs `create-mana`. `io` is { input, output } for the prompts (a test types into them); the answer is the exit code.
export async function run(argv, io = {}) {
  const input = io.input ?? process.stdin;
  const output = io.output ?? process.stdout;
  const say = line => output.write(`${line}\n`);
  const { flags, words } = parse(argv);

  if(flags.help || flags.h) {
    say(USAGE);

    return 0;
  }

  if(Number(process.versions.node.split(".")[0]) < 22) {
    say(`Mana's tooling needs Node 22 or later (24 is current); this is ${process.versions.node}.`);

    return 1;
  }

  const interactive = Boolean(input.isTTY && output.isTTY) && !flags.yes;
  const options = { input, output };
  let target = words[0];

  if(!target) {
    if(!interactive) {
      say(USAGE);

      return 1;
    }

    say(`\n ${bold("Mana")} ${dim("— a new application")}\n`);
    target = await text("What is the application's folder called?", { ...options, initial: "my-app", check: answer => /^[\w.-]+$/.test(answer) ? null : "Letters, digits, dots, dashes and underscores." });
  } else if(interactive)
    say(`\n ${bold("Mana")} ${dim("— a new application")}\n`);

  const folder = resolve(target);

  if(!flags.force && existsSync(folder) && readdirSync(folder).length) {
    say(`${folder} isn't empty: choose a folder that doesn't exist, an empty one, or say --force.`);

    return 1;
  }

  const slug = slugOf(basename(folder));
  const name = typeof flags.name == "string" ? flags.name : titleOf(basename(folder));
  let kit = typeof flags.kit == "string" ? flags.kit : null;

  if(kit !== null && !KITS.includes(kit)) {
    say(`The starter kit must be one of ${KITS.join(", ")}; "${kit}" isn't.`);

    return 1;
  }

  if(kit === null)
    kit = interactive ? await select("Which starter kit would you like?", KITS.map(id => ({ value: id, label: TITLES[id], hint: id == "none" ? "Vite, the router and a home page: nothing about users." : about(id).description })), { ...options, initial: 1 }) : "auth";

  try {
    check({ kit, options: [] }, kitsFolder);
  } catch(error) {
    say(error.message);

    return 1;
  }

  const install = flags["no-install"] ? false : interactive ? await confirm("Install the dependencies now (npm install)?", options) : Boolean(flags.install ?? flags.yes ?? false);

  mkdirSync(folder, { recursive: true });

  const versions = packed ? JSON.parse(readFileSync(join(here, "versions.json"), "utf8")) : { mana: JSON.parse(readFileSync(resolve(here, "..", "..", "mana-framework", "packages", "mana", "package.json"), "utf8")).version };
  const { applied, notes } = compose({ skeleton, kits: kitsFolder, target: folder, answers: { name, slug, kit, options: [] }, frameworkRange: `^${versions.mana}` });

  say(`\n ${bold(name)} is in ${folder}${applied.length ? ` ${dim(`(${applied.map(id => about(id).title).join(", ")})`)}` : ""}\n`);

  let installed = false;

  if(install) {
    say(dim(" Installing what it needs (npm install)…\n"));

    const done = spawnSync("npm", ["install", "--no-audit", "--no-fund"], { cwd: folder, stdio: ["ignore", "inherit", "inherit"], shell: process.platform == "win32" });

    installed = done.status === 0;

    if(!installed)
      say("\n npm install failed; fix what it said, then run it again in the folder.");
  }

  const relative = target.startsWith("/") ? folder : target;

  say(` Next:\n\n   cd ${relative}${installed ? "" : "\n   npm install"}\n   npm run dev          ${dim("# http://localhost:5173 — it passes /api on to the API on port 3000 (`coven new` makes one)")}\n   npm test\n`);

  for(const note of notes)
    say(` ${dim("•")} ${note}`);

  say(`\n The README says what's where.\n`);

  return 0;
}
