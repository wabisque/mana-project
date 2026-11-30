#!/usr/bin/env node
// Starts a new Mana application: `npm create mana@latest my-school` (or `npx create-mana my-school`).
import { run } from "../lib/new.mjs";

process.exitCode = await run(process.argv.slice(2));
