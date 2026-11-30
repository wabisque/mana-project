# Mana Starter

A front end on [Mana](https://github.com/innova-ghx/mana-framework), made by `npm create mana@latest`. Vite serves it, `mana-tsc` checks its types, and its tests run in jsdom: there's nothing else to set up.

## First run

1. `npm install`, if the installer didn't.
2. `npm run dev` serves on http://localhost:5173. Anything under `/api` is passed on to the API at `http://localhost:3000` (a Coven starter, from `coven new`); to use another, `API_URL=http://localhost:7777 npm run dev`.
3. `npm test` runs every test. `npm run build` checks the types and makes the production files in `dist/`.

## What's here

| | |
|---|---|
| `src/main.ts` | Where the app starts: the router, the stores, what's asked of the API before the first page. |
| `src/router/` | `routes.ts` is the pages and their paths; `index.ts` is the guards that run between them. |
| `src/views/` | One file for each page (`.mana`). |
| `src/components/` | What pages are made of: buttons, fields, toasts, confirmations. |
| `src/stores/`, `src/composables/` | State kept across pages, and the logic pages share. |
| `src/api/` | Talking to the API: `client.ts` sends the requests (cookie and CSRF token included) and `ApiError.ts` is what a failed one throws. |
| `src/assets/styles/` | The stylesheets. |
| `tests/` | Tests that load pages in jsdom against a fake API, to copy the style of. |
{{#if auth}}

## Signing in

`src/stores/session.ts` knows who's signed in: it's asked of the API before the first page (`session.load()` in `src/main.ts`), so the router's guards — `auth` for pages that need someone, `guest` for sign-in and register — decide at once.
Put `meta: { middleware: ["auth"] }` on a route to close it to anyone signed out. The pages for registering, signing in, forgot and reset password, confirming an email and the profile are in `src/views/`.
{{/if}}
{{#if organisations}}

## Organisations

The user works in one organisation at a time, which `OrganisationSwitcher` in the layout changes. `src/api/scope.ts` makes `workIn(organisation)`, which the calls for what belongs to an organisation go through, so each names
the organisation it's for. Routes with the `organisation` middleware wait for one to be chosen (and send someone with none to the page for it); the `role` middleware is for pages only owners or admins may open. Members,
invitations, settings and notifications are in `src/views/`.
{{/if}}

Pages are made for an API like the Coven starter's. If yours differs, `src/api/` is where to change what's sent and what's expected.
