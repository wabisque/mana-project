/*
 * Ledger's API, faked for a suite: `fetch` answers the routes a suite gives,
 * as hex-project would, after a moment, so suites stay fast and need no
 * server. `api.post("/api/forgot-password", body => ({ status: 204 }))`; a
 * route not given is a 404. What was asked is in `calls`, each with the
 * X-XSRF-TOKEN it sent, if any. The real API is checked by hex-project's own
 * tests.
 *
 * As hex-project does, it answers GET /api/csrf-cookie by setting the
 * XSRF-TOKEN cookie, and refuses with 419 what changes something without
 * that token; expireToken() changes the token it expects, as a session
 * expiring does.
 */
export function useFakeApi({ delay = 20 } = {}) {
  const routes = new Map();
  const calls = [];
  const route = method => (path, answer) => routes.set(`${method} ${path}`, answer);
  let token = "token-1";
  let tokens = 1;

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input), "http://ledger.test");
    const method = (init.method ?? "GET").toUpperCase();
    const body = typeof init.body == "string" ? JSON.parse(init.body) : undefined;
    const sent = new Headers(init.headers).get("x-xsrf-token");
    const answer = routes.get(`${method} ${url.pathname}`);

    calls.push({ method, path: url.pathname + url.search, body, ...(sent === null ? {} : { xsrf: sent }) });
    await new Promise(resolve => setTimeout(resolve, delay));

    if(method == "GET" && url.pathname == "/api/csrf-cookie") {
      document.cookie = `XSRF-TOKEN=${token}; path=/`;

      return new Response(null, { status: 204 });
    }

    if(!["GET", "HEAD", "OPTIONS"].includes(method) && sent !== token)
      return new Response(JSON.stringify({ message: "CSRF token mismatch." }), { status: 419, headers: { "content-type": "application/json" } });

    const { status = 200, json } = answer ? await answer(body, url) : { status: 404, json: { message: "Not Found" } };

    return new Response(status == 204 || json === undefined ? null : JSON.stringify(json), {
      status,
      headers: json === undefined ? {} : { "content-type": "application/json; charset=utf-8" },
    });
  };

  const expireToken = () => {
    token = `token-${++tokens}`;
  };

  return { calls, expireToken, get: route("GET"), post: route("POST"), put: route("PUT"), patch: route("PATCH"), delete: route("DELETE") };
}

// What hex-project answers a failed validation with, as Laravel does.
export function invalid(field, message) {
  return { status: 422, json: { message, errors: { [field]: [message] } } };
}
