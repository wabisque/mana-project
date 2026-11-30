// Every starter kit, each composed, installed, typechecked, tested and built by verify.mjs — what has to be green before a release. `node installer/lib/matrix.mjs --tarballs <folder>`.
import { spawn } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { KITS } from "./compose.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const args = process.argv.slice(2);
const passed = args.includes("--tarballs") ? ["--tarballs", args[args.indexOf("--tarballs") + 1]] : [];
let failed = 0;

for(const kit of KITS) {
  const output = await new Promise(resolveRun => {
    let text = "";
    const child = spawn(process.execPath, [join(root, "installer/lib/verify.mjs"), kit, ...passed], { cwd: root });

    child.stdout.on("data", chunk => text += chunk);
    child.stderr.on("data", chunk => text += chunk);
    child.on("close", code => resolveRun({ code, text }));
  });
  const ok = output.code === 0 && !/^FAIL/m.test(output.text);

  failed += ok ? 0 : 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${kit.padEnd(16)} ${ok ? `${/(\d+) tests passed/.exec(output.text)?.[1]} tests` : ""}`);

  if(!ok)
    console.log(output.text.split("\n").slice(-25).join("\n"));
}

console.log(`\n${KITS.length - failed} of ${KITS.length} kits pass`);
process.exit(failed ? 1 : 0);
