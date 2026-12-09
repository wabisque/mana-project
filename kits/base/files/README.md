# Mana Starter

A front end on [Mana](https://github.com/wabisque/mana-framework), made by `npm create mana@latest`. Vite serves it, `mana-tsc` checks its types, and its tests run in jsdom: there's nothing else to set up.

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
| `src/components/` | What pages are made of: buttons, fields, a pager, toasts, confirmations. |
| `src/stores/`, `src/composables/` | State kept across pages, and the logic pages share. |
| `src/api/` | Talking to the API: `client.ts` sends the requests (cookie and CSRF token included) and `ApiError.ts` is what a failed one throws, and `page.ts` asks for a list a page at a time. |
| `src/assets/styles/` | The stylesheets. |
| `tests/` | Tests that load pages in jsdom against a fake API, to copy the style of. |

## Lists a page at a time

A Coven list that uses `paginate()` answers `{ data, links, meta }`. `getPage()` in `src/api/page.ts` asks for one page of it, and `Pager` (`src/components/Pager.mana`) shows where you are and turns the pages: "16–30 of 45", Previous, Next, "Page 2 of 3". It tells its page which page is wanted (`turn`) and the page asks for it; nothing else is kept in the pager. The API's `links` are paths with `/api` already in them, which `src/api/client.ts` would add again, so a page is always asked for by its number, never by following `links.next`.

The call (`src/api/students.ts`), and a page that keeps the page and a filter in the URL, so a list can be bookmarked and Back restores it (`src/views/Students.mana`, with `{ path: "students", name: "students", component: () => import("@/views/Students.mana") }` in `src/router/routes.ts`):

```ts
// Students, from the API: one page of the list, by grade.
import { getPage } from "@/api/page";

export interface Student {
  id: number;
  full_name: string;
  grade: number;
}

export function students(page: number, grade: number | null) {
  return getPage<Student>("/students", { page, perPage: 15, filters: { grade } });
}
```

```html
<script setup lang="ts">
/*
 * Students, at /students ("students"): a page of them at a time, the page and the grade kept in the URL (`?page=2&grade=3`), so the list can be
 * bookmarked and Back restores it.
 */
import { computed, resource, useRoute, useRouter } from "@mana-js/mana";

import { students } from "@/api/students";
import Pager from "@/components/Pager.mana";
import { pageParam, queryOf } from "@/utilities/query";

defineOptions({ name: "Students" });

const route = useRoute();
const router = useRouter();

const page = computed(() => pageParam(route.query.page));
const grade = computed(() => Number(route.query.grade) || null);
// Asked again whenever the page or the grade changes.
const list = resource(() => students(page.value, grade.value));

function turnTo(next: number) {
  void router.push({ name: "students", query: queryOf({ grade: grade.value, page: next }) });
}
</script>

<template>
  <div class="page">
    <h1>Students</h1>
    <p class="alert" role="alert" m-if="list.error">We couldn't load the students.</p>
    <template m-else-if="list.data">
      <ul>
        <li m-for="student in list.data.data" :key="student.id">{{ student.full_name }} (grade {{ student.grade }})</li>
      </ul>
      <Pager :list="list.data" @turn="turnTo" />
    </template>
    <p class="muted" m-else>Loading…</p>
  </div>
</template>
```

A list from `simplePaginate()` has no total: `Pager` then shows the range and Next while the API says there is one. A page past the last (a bookmark, rows deleted since) is an empty one, which the pager says, and Previous goes to the last page there is. `per_page` is the API's to limit: Coven's guide shows how to keep it between 1 and 100.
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
