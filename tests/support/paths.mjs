/*
 * Ledger's `@/` paths for Node (Q4), as Vite's alias resolves them: `@/api/stub`
 * is src/api/stub.ts, and `@/router` is src/router/index.ts. Loaded before the
 * suites with `node --import`.
 */
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";

const source = new URL("../../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if(!specifier.startsWith("@/"))
      return nextResolve(specifier, context);

    const file = new URL(`${specifier.slice(2)}.ts`, source);

    return nextResolve(existsSync(file) ? file.href : new URL(`${specifier.slice(2)}/index.ts`, source).href, context);
  }
});
