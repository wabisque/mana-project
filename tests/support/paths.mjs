/*
 * Ledger's `@/` paths for Node (Q4), as Vite's alias resolves them: `@/api/stub`
 * is src/api/stub.ts, `@/router` is src/router/index.ts, and a path with its
 * extension is that file (`@/components/Button.mana`). And `.mana` files (F9),
 * compiled as Vite's plugin compiles them: the file's module, its script's
 * TypeScript, and its styles, empty here, since jsdom applies no CSS. Loaded
 * before the suites with `node --import`.
 */
import { compile, componentModule, filePart, partSource } from "@mana-js/mana/compiler";
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const source = new URL("../../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if(!specifier.startsWith("@/"))
      return nextResolve(specifier, context);

    if(/\.\w+$/.test(specifier))
      return nextResolve(new URL(specifier.slice(2), source).href, context);

    const file = new URL(`${specifier.slice(2)}.ts`, source);

    return nextResolve(existsSync(file) ? file.href : new URL(`${specifier.slice(2)}/index.ts`, source).href, context);
  },
  load(url, context, nextLoad) {
    const address = new URL(url);

    if(address.protocol != "file:" || !address.pathname.endsWith(".mana"))
      return nextLoad(url, context);

    const path = fileURLToPath(address);
    const compiled = compile(readFileSync(path, "utf8"), { file: relative(root, path) });
    const part = filePart(address.search.slice(1));

    if(!part) {
      return {
        format: "module",
        source: componentModule(compiled),
        shortCircuit: true,
      };
    }

    return {
      format: part.type == "script" && compiled.script?.lang == "ts" ? "module-typescript" : "module",
      source: part.type == "style" ? "" : partSource(compiled, part) ?? "",
      shortCircuit: true,
    };
  },
});
