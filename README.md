# Mana starter

The project [`npm create mana@latest`](installer/README.md) makes new Mana applications from: a small, working front end on [Mana](https://github.com/wabisque/mana-framework) — Vite, the router, the toasts and
confirmations, a client for the API and tests — that builds and passes its tests as it stands. It pairs with the [Coven starter](https://github.com/wabisque/coven-project)'s API.

```sh
npm create mana@latest school-web      # makes the folder and (if you say) installs it
```

The **Auth kit** (sign in, register, forgot and reset password, email confirmation) is laid over this project by the installer: it's in [`kits/`](kits) as the files it adds and the lines it adds to this project's at its markers (the comments
`@mana:imports`, `@mana:routes` and the like). [`installer/`](installer/README.md) is the installer; `node installer/lib/verify.mjs auth` makes the kit's project, installs it, builds it and runs its tests,
which has to be green before a release.

## Working on the starter itself

```sh
npm install
npm test                                   # the bare project's own tests
node installer/lib/verify.mjs auth --tarballs <folder of packed Mana packages>   # one kit, installed, built, tested
```

Its `package.json` asks for Mana by path (`file:../mana-framework/…`) so it can be worked on beside the framework; the installer writes the published version in its place.
What a project made from it says about itself is [`kits/base/files/README.md`](kits/base/files/README.md).

## Releasing `create-mana`

The installer is versioned on its own: Mana's packages (`@mana-js/*`) have their own version and changelog in the framework's repository, and `create-mana` says which Mana a new project asks for (`installer/versions.json`, written when it is packed: the framework's version beside this repository, or `MANA_VERSION`). [`installer/CHANGELOG.md`](installer/CHANGELOG.md) is its changelog.

GitHub Actions (`.github/workflows/ci.yml`) tests a pull request into `main` and every push to it: the installer's tests on Node 22, 24 and 26, and a project made from the starter and the kit (installed with the Mana npm has, typechecked, tested and built). Pushing a version tag publishes `create-mana` once those have passed:

1. In `installer/CHANGELOG.md`, move what's under **Unreleased** under the new version, dated, and set `version` in `installer/package.json` to it. Merge that into `main` (a pull request from `staging`).
2. On `main`, tag the commit with the installer's version and push the tag: `git tag v0.2.0 && git push origin v0.2.0`.

`installer/scripts/publish.mjs` (run by the workflow; by hand, `node installer/scripts/publish.mjs` checks and publishes nothing) refuses to go on if the tag isn't on `main` or isn't the installer's version, the changelog has no dated entry for it, the Mana a new project would ask for isn't on npm, or the tarball lacks the starter or the kit. A version npm already has is skipped, so a run can be repeated.

The workflow keeps no npm token: npm trusts it ("trusted publishing", OIDC). Once, from a terminal where you're logged in (`npm login`), run `npm trust github create-mana --repo wabisque/mana-project --file ci.yml --allow-publish` (it asks for your two-factor code). While `mana-framework` is private, the workflow also needs a read-only deploy key for it: its public half added to that repository's deploy keys, the private half as the secret `MANA_FRAMEWORK_DEPLOY_KEY` here.
