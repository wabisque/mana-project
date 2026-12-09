/*
 * The API, faked for a suite: `fetch` answers the routes a suite gives, after a moment, so suites stay fast and need no server. `api.post("/api/login", body => ({ status: 200, json: {…} }))`; a route not
 * given is a 404. What was asked is in `calls`. As the real API does, it answers GET /api/csrf-cookie by setting the XSRF-TOKEN cookie, and refuses with 419 what changes something without that
 * token. The real API is checked by its own tests. While an answer is on its way it's counted as pending, so settle() waits for it too.
 */
export const pending = { count: 0 };

export function useFakeApi({ delay = 5 } = {}) {
  const routes = new Map();
  const calls = [];
  const route = method => (path, answer) => routes.set(`${method} ${path}`, answer);

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input), "http://app.test");
    const method = (init.method ?? "GET").toUpperCase();
    const form = init.body instanceof FormData ? init.body : undefined;
    const body = typeof init.body == "string" ? JSON.parse(init.body) : undefined;
    const headers = new Headers(init.headers);
    const sent = headers.get("x-xsrf-token");

    // `form` is the FormData a call sent, `contentType` the content-type it set (none for a form: the browser's is the one with the boundary), and `token` the X-XSRF-TOKEN it carried.
    calls.push({ method, path: url.pathname + url.search, body, form, contentType: headers.get("content-type"), token: sent });
    pending.count++;

    try {
      await new Promise(resolve => setTimeout(resolve, delay));

      if(method == "GET" && url.pathname == "/api/csrf-cookie") {
        document.cookie = "XSRF-TOKEN=token-1; path=/";

        return new Response(null, { status: 204 });
      }

      if(!["GET", "HEAD", "OPTIONS"].includes(method) && sent !== "token-1")
        return new Response(JSON.stringify({ message: "CSRF token mismatch." }), { status: 419, headers: { "content-type": "application/json" } });

      const answer = routes.get(`${method} ${url.pathname}`);
      const { status = 200, json } = answer ? await answer(form ?? body, url) : { status: 404, json: { message: "Not Found" } };

      return new Response(status == 204 || json === undefined ? null : JSON.stringify(json), { status, headers: json === undefined ? {} : { "content-type": "application/json" } });
    } finally {
      pending.count--;
    }
  };

  return { calls, get: route("GET"), post: route("POST"), put: route("PUT"), patch: route("PATCH"), delete: route("DELETE") };
}
