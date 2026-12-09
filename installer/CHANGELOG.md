# Changelog

`create-mana`, the installer (`npm create mana@latest`), and the starter and the kit it makes projects from. It is versioned on its own: Mana's packages (`@mana-js/*`) keep their own version and changelog in the framework's repository, and each release of this one says which Mana a new project asks for (`versions.json`, written when the installer is packed).

A release moves what's under **Unreleased** under its own version and date, which `scripts/publish.mjs` checks. Projects already made keep what they have: nothing here is applied to them.

## [Unreleased]

## [0.2.0] - 2026-12-09

A new project asks for Mana `^0.2.0`.

### Added

- **A pager for the lists Coven pages.** `getPage<T>(path, { page, perPage, filters })` in `src/api/page.ts` asks a `paginate()` or `simplePaginate()` endpoint for one page (an answer that isn't a page is an `ApiError`), and `<Pager :list="…" @turn="…">` (`src/components/Pager.mana`) shows the range, Previous, Next and "Page N of L", and emits the page to turn to. A page is asked for by its number (`current_page ± 1`), never by `links.next`, whose links already hold `/api`. It is hidden for a list of one page, copes with a list that has no total and with a page past the last, and the project's README shows a students list built with it.
- **The API client sends `FormData`** as it is, with no content type of its own, so the browser sets `multipart/form-data` and its boundary: for the uploads Coven receives. Other bodies stay JSON, and the CSRF token and the retry after a 419 work as before.

### Changed

- **One kit, Auth** (sign in, register, forgot and reset password, email confirmation), to match the Coven starter's. `create-mana` no longer asks which kit; `--kit=auth` is accepted. The README's pages and what `src/api/` talks to were brought into line.
- `lib/verify.mjs` asks for the Mana the installer is for, not a fixed range.

### Removed

- **The Organisations and None kits**, `--kit=none` and `--kit=organisations` (refused), and the Profile page with its API and test.

## [0.1.0] - 2026-11-30

The first release: the starter, and three kits (None, Auth and Organisations) laid over it by `npm create mana@latest`.
