// The API client: JSON for most bodies, and a FormData (how a file is sent) as the form it is.
import { check } from "./support/check.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

useDom('<main id="app"></main>', { url: "http://app.test/" });

const api = useFakeApi();
const { request } = await import("@/api/client");

api.post("/api/echo", body => ({ status: 200, json: { got: body instanceof FormData ? [...body.keys()] : body } }));
api.post("/api/avatar", form => (form instanceof FormData && form.get("avatar") instanceof Blob
  ? { status: 200, json: { name: form.get("avatar").name, size: form.get("avatar").size, title: form.get("title") } }
  : { status: 422, json: { message: "no file", errors: { avatar: ["The avatar field is required."] } } }));

const answer = await request("POST", "/echo", { a: 1 });
const json = api.calls.at(-1);
check("a plain body is JSON, with its content-type", json.contentType == "application/json" && json.body?.a == 1 && json.form === undefined && answer.got.a == 1);

const form = new FormData();
form.append("title", "Me");
form.append("avatar", new File(["PNGDATA"], "me.png", { type: "image/png" }));

const uploaded = await request("POST", "/avatar", form);
const sent = api.calls.at(-1);
check("a FormData is sent as it is: no JSON, and no content-type of ours (the browser adds the boundary)", sent.form === form && sent.contentType === null && sent.body === undefined);
check("…with its file and its fields reaching the API", uploaded.name == "me.png" && uploaded.size == 7 && uploaded.title == "Me");
check("…and the CSRF token still on it", sent.token == "token-1");

let failure = null;

await request("POST", "/avatar", new FormData()).catch(error => { failure = error; });
check("a 422 for a form is an ApiError about its field", failure?.field == "avatar" && failure?.status == 422);

// A 419 (the session's token has expired) asks for a new token and sends the same form once more.
let refused = true;

api.post("/api/once", form => {
  if(refused) { refused = false; return { status: 419, json: { message: "CSRF token mismatch." } }; }

  return { status: 200, json: { name: form.get("avatar")?.name ?? null } };
});

const again = await request("POST", "/once", form);
check("a 419 retries the form, whole", again.name == "me.png" && api.calls.filter(c => c.path == "/api/once").length == 2);
