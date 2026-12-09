// The pager (Pager.mana) and the call that gives it its list (getPage): a page as Coven's paginate() answers it, turned by number.
import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

useDom('<main id="app"></main>', { url: "http://app.test/" });

const api = useFakeApi();
const { createApp } = await import("@mana-js/mana");
const { default: Host } = await import("./support/PagerHost.mana");
const { state } = await import("./support/pager-state.mjs");
const { getPage } = await import("@/api/page");

// What Coven answers for a counted page (45 students, 15 to a page) and for a simplePaginate() one (no total).
const counted = (page, perPage = 15, total = 45) => {
  const last = Math.max(1, Math.ceil(total / perPage));
  const from = (page - 1) * perPage + 1;

  return {
    data: [],
    links: { first: "/api/students?page=1", last: `/api/students?page=${last}`, prev: page > 1 ? `/api/students?page=${page - 1}` : null, next: page < last ? `/api/students?page=${page + 1}` : null },
    meta: { current_page: page, from: from <= total ? from : null, last_page: last, path: "/api/students", per_page: perPage, to: from <= total ? Math.min(page * perPage, total) : null, total },
  };
};
const simple = (page, more) => ({
  data: [],
  links: { first: "/api/students?page=1", prev: page > 1 ? `/api/students?page=${page - 1}` : null, next: more ? `/api/students?page=${page + 1}` : null },
  meta: { current_page: page, from: (page - 1) * 10 + 1, path: "/api/students", per_page: 10, to: page * 10 },
});

state.list = counted(2);
createApp(Host).mount("#app");
await settle();

const root = document.getElementById("app");
const text = selector => root.querySelector(selector)?.textContent.replace(/\s+/g, " ").trim() ?? null;
const buttons = () => [...root.querySelectorAll("button")];
const button = label => buttons().find(each => each.textContent.includes(label));
const show = async list => { state.list = list; await settle(); };

check("a counted page: the range of the whole, the page of the last, and both ways open", text(".muted") == "16–30 of 45" && text(".pager-buttons .muted") == "Page 2 of 3" && !button("Previous").disabled && !button("Next").disabled);

button("Next").click();
await settle();
check("Next asks for the page after, by its number", state.turned.join() == "3");

button("Previous").click();
await settle();
check("Previous asks for the one before", state.turned.join() == "3,1");

await show(counted(1));
check("the first page can't go back", button("Previous").disabled && !button("Next").disabled && text(".muted") == "1–15 of 45");

button("Previous").click();
await settle();
check("…and a disabled button asks for nothing", state.turned.join() == "3,1");

await show(counted(3));
check("the last page can't go on, and its range ends at the total", button("Next").disabled && !button("Previous").disabled && text(".muted") == "31–45 of 45");

await show(counted(1, 15, 9));
check("a list of one page shows no pager", root.querySelector("nav") === null);

await show(counted(1, 15, 0));
check("…nor does an empty one", root.querySelector("nav") === null);

await show(counted(9));
check("a page past the last says it's empty, and can only go back", text(".muted") == "Nothing on this page" && text(".pager-buttons .muted") == "Page 9 of 3" && button("Next").disabled && !button("Previous").disabled);

state.turned.length = 0;
button("Previous").click();
await settle();
check("…Previous going to the last page there is, not the one before", state.turned.join() == "3");

await show(simple(3, true));
check("a list with no count: the range and the page, Next while there's one", text(".muted") == "21–30" && text(".pager-buttons .muted") == "Page 3" && !button("Next").disabled);

await show(simple(3, false));
check("…and Next stops where the API says there's no more", button("Next").disabled && !button("Previous").disabled);

await show(simple(1, false));
check("…a one-page simple list shows no pager", root.querySelector("nav") === null);

// getPage: the question it asks, and the answer it accepts.
api.get("/api/students", (_body, url) => ({ json: counted(Number(url.searchParams.get("page") ?? 1), Number(url.searchParams.get("per_page") ?? 15)) }));
api.get("/api/odd", () => ({ json: { data: "no" } }));

const first = await getPage("/students");
check("the first page is asked for with no query", api.calls.at(-1).path == "/api/students" && first.meta.current_page == 1);

const later = await getPage("/students", { page: 3, perPage: 20, filters: { grade: 3, search: "ama", empty: "", none: null } });
const asked = new URL(api.calls.at(-1).path, "http://app.test").searchParams;
check("a later page, with how many and the filters; what is empty or null is left out", asked.get("page") == "3" && asked.get("per_page") == "20" && asked.get("grade") == "3" && asked.get("search") == "ama" && !asked.has("empty") && !asked.has("none") && later.meta.per_page == 20);

let failure = null;

await getPage("/odd").catch(error => { failure = error; });
check("an answer that isn't a page is an ApiError, not a crash further on", failure?.name == "Error" && /isn't one this app can read/.test(failure?.message ?? ""));
