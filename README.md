# Mana starter

The project [`npm create mana@latest`](installer/README.md) makes new Mana applications from: a small, working front end on [Mana](https://github.com/innova-ghx/mana-framework) — Vite, the router, the toasts and
confirmations, a client for the API and tests — that builds and passes its tests as it stands. It pairs with the [Coven starter](https://github.com/innova-ghx/coven-project)'s API.

```sh
npm create mana@latest school-web      # asks for a starter kit, makes the folder and (if you say) installs it
```

A **starter kit** (None, Auth, Organisations) is laid over this project by the installer: each is in [`kits/`](kits) as the files it adds and the lines it adds to this project's at its markers (the comments
`@mana:imports`, `@mana:routes` and the like). [`installer/`](installer/README.md) is the installer; `node installer/lib/verify.mjs organisations` makes one kit's project, installs it, builds it and runs its tests,
which has to be green before a release.

## Working on the starter itself

```sh
npm install
npm test                                   # the bare project's own tests
node installer/lib/verify.mjs auth --tarballs <folder of packed Mana packages>   # one kit, installed, built, tested
```

Its `package.json` asks for Mana by path (`file:../mana-framework/…`) so it can be worked on beside the framework; the installer writes the published version in its place.
What a project made from it says about itself is [`kits/base/files/README.md`](kits/base/files/README.md).
