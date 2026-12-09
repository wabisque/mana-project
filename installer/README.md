# create-mana

```sh
npm create mana@latest school-web
```

Or `npx create-mana school-web`. It makes Vite, the router, and the **Auth kit** (sign in, register, forgot and reset password, email confirmation), then, if you say so, runs `npm install`. Auth is the only kit; others will be added when they're needed. The pages are for the API the [Coven installer](https://github.com/wabisque/coven-project) makes, at `/api`.

Everything it asks can be said on the command line, so it runs with no one there:

```sh
npm create mana@latest school-web -- --no-install -y
```

| | |
|---|---|
| `--name="My School"` | the app's name as people see it (the folder's, unless said) |
| `--kit=auth` | the starter kit (the only one) |
| `--no-install` | don't run npm install |
| `--yes`, `-y` | ask nothing: take what's said, and the defaults for the rest |
| `--force` | make it in a folder that has things in it |

## How it's made

This folder is part of the starter's own repository: the repository *is* the project a kit is laid over, so it builds and is tested as it stands. `kits/<id>/` is each kit's `kit.json` (what it needs, the lines it adds at the
markers — `@mana:imports`, `@mana:routes` — in the files it patches) and its `files/` (copied over the project, replacing what's there). `lib/compose.mjs` lays them over; `lib/verify.mjs` makes one kit's project and
installs, builds and tests it. `npm pack` copies the starter and the kits beside the installer (`scripts/prepack.mjs`), so what's published is complete; `MANA_VERSION` says which Mana the starter asks for when the
framework isn't beside it.
