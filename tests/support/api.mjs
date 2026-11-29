/*
 * Ledger's API, faked for a suite: `fetch` answers the routes a suite gives,
 * as hex-project would, after a moment, so suites stay fast and need no
 * server. `api.post("/api/forgot-password", body => ({ status: 204 }))`; a
 * route not given is a 404. A path may have `{names}` in it, as hex-project's
 * routes do (`api.patch("/api/organisations/1/members/{user}", (body, url,
 * params) => …)`), and the answer is given what they matched. What was asked is in `calls`, each with the
 * X-XSRF-TOKEN it sent, if any. The real API is checked by hex-project's own
 * tests. While an answer is on its way, the stub counts it as pending, so
 * settle() waits for it too.
 *
 * As hex-project does, it answers GET /api/csrf-cookie by setting the
 * XSRF-TOKEN cookie, and refuses with 419 what changes something without
 * that token; expireToken() changes the token it expects, as a session
 * expiring does.
 *
 * Signing in and its kin (module A, hex-project's H23) it answers by itself,
 * unless the suite gives a route of its own: through the stub's own
 * signIn(), register(), me(), resetPassword() and verifyEmail() — the stub's
 * rules (the password "password", an email starting with "viewer", a reset
 * token "expired") — in the API's words and shape (UserResource's snake case,
 * a 422 on `email`, 401 for no one signed in). `auth.signedIn` says whether
 * GET /api/user has someone: it starts so, as the suites that put a user in
 * sessionStorage have one; a link signed "expired" is refused, 403.
 */
const stubApi = await import("./stub.ts");
const { default: ApiError } = await import("@/api/ApiError");
const { useBooksApi } = await import("./books.mjs");
const { useNotificationsApi } = await import("./notifications.mjs");
const { useFakeSocket } = await import("./socket.mjs");

export function useFakeApi({ delay = 20 } = {}) {
  const routes = new Map();
  const calls = [];
  const auth = { signedIn: true };
  const route = method => (path, answer) => routes.set(`${method} ${path}`, answer);
  let token = "token-1";
  let tokens = 1;

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input), "http://ledger.test");
    const method = (init.method ?? "GET").toUpperCase();
    const body = typeof init.body == "string" ? JSON.parse(init.body) : undefined;
    const sent = new Headers(init.headers).get("x-xsrf-token");
    const { answer, params } = find(routes, method, url.pathname);

    calls.push({ method, path: url.pathname + url.search, body, ...(sent === null ? {} : { xsrf: sent }) });
    stubApi.stub.pending++;

    try {
      await new Promise(resolve => setTimeout(resolve, delay));

      if(method == "GET" && url.pathname == "/api/csrf-cookie") {
        document.cookie = `XSRF-TOKEN=${token}; path=/`;

        return new Response(null, { status: 204 });
      }

      if(!["GET", "HEAD", "OPTIONS"].includes(method) && sent !== token)
        return new Response(JSON.stringify({ message: "CSRF token mismatch." }), { status: 419, headers: { "content-type": "application/json" } });

      const { status = 200, json, file } = answer ? await answer(body, url, params) : await signingIn(auth, method, url, body) ?? { status: 404, json: { message: "Not Found" } };

      // A file, as the API sends one: its bytes, type and the name it gives (`{ file: { name, type, bytes } }`).
      if(file)
        return new Response(file.bytes, { status, headers: { "content-type": file.type, "content-disposition": `attachment; filename="${file.name}"; filename*=UTF-8''${encodeURIComponent(file.name)}` } });

      // Whoever the API now says is signed in, working where, is who the stub's books are asked as: the one thing the pages used to
      // do for them when the user came back.
      if(json && typeof json == "object" && "current_organisation_id" in json && Array.isArray(json.organisations))
        stubApi.adopt({ email: json.email, name: json.name, verified: json.verified, pendingEmail: json.pending_email, organizationId: json.current_organisation_id, organizations: json.organisations });

      return new Response(status == 204 || json === undefined ? null : JSON.stringify(json), {
        status,
        headers: json === undefined ? {} : { "content-type": "application/json; charset=utf-8" },
      });
    } finally {
      stubApi.stub.pending--;
    }
  };

  const expireToken = () => {
    token = `token-${++tokens}`;
  };

  const fake = { calls, auth, expireToken, get: route("GET"), post: route("POST"), put: route("PUT"), patch: route("PATCH"), delete: route("DELETE") };

  // The books (src/api/books.ts), answered through the stub's logic.
  useBooksApi(fake);

  // What the app has told the user: none, unless a suite adds some (`fake.notifications.add("…")`).
  fake.notifications = useNotificationsApi(fake);

  // The WebSocket server (H38): a stand-in that doesn't open until a suite accepts it, so a page asks as it did without one.
  fake.socket = useFakeSocket(fake);

  return fake;
}

// The route for a request: the one given for its exact path, or one whose path has `{names}` in it, as
// hex-project's routes do (`/api/organisations/1/members/{user}`), the answer given what they matched.
function find(routes, method, pathname) {
  const exact = routes.get(`${method} ${pathname}`);

  if(exact)
    return { answer: exact, params: {} };

  for(const [key, answer] of routes) {
    const [verb, pattern] = key.split(" ");

    if(verb != method || !pattern.includes("{"))
      continue;

    const names = [];
    const hit = new RegExp(`^${pattern.replace(/\{(\w+)\}/g, (_, name) => (names.push(name), "([^/]+)"))}$`).exec(pathname);

    if(hit)
      return { answer, params: Object.fromEntries(names.map((name, index) => [name, hit[index + 1]])) };
  }

  return { answer: undefined, params: {} };
}

// What hex-project answers a failed validation with, as Laravel does.
export function invalid(field, message) {
  return { status: 422, json: { message, errors: { [field]: [message] } } };
}

// The user as hex-project's UserResource writes them, from the stub's.
export function apiUser(user) {
  return {
    id: 1,
    name: user.name,
    email: user.email,
    verified: user.verified,
    pending_email: user.pendingEmail,
    current_organisation_id: user.organizationId,
    organisations: user.organizations.map(({ id, name, currency, role }) => ({ id, name, currency, role })),
  };
}

// Module A's routes, answered through the stub's calls in hex-project's shape; undefined for any other.
async function signingIn(auth, method, url, body) {
  const path = url.pathname;

  try {
    if(method == "POST" && path == "/api/login") {
      const user = await stubApi.signIn(body.email, body.password);

      auth.signedIn = true;

      return { json: apiUser(user) };
    }

    if(method == "POST" && path == "/api/register") {
      if(body.password !== body.password_confirmation)
        return invalid("password", "The password field confirmation does not match.");

      if(body.terms !== true)
        return invalid("terms", "The terms field must be accepted.");

      const user = await stubApi.register({ name: body.name, email: body.email, organization: body.organisation, currency: body.currency, password: body.password });

      auth.signedIn = true;

      return { status: 201, json: apiUser(user) };
    }

    if(method == "POST" && path == "/api/logout") {
      auth.signedIn = false;

      return { status: 204 };
    }

    if(method == "GET" && path == "/api/user")
      return auth.signedIn ? { json: apiUser(await stubApi.me()) } : { status: 401, json: { message: "Unauthenticated." } };

    if(method == "POST" && path == "/api/reset-password") {
      if(!body.email)
        return invalid("email", "The email field is required.");

      await stubApi.resetPassword(body.token, body.password);

      return { status: 204 };
    }

    if(method == "POST" && /^\/api\/verify-email\/[^/]+\/[^/]+$/.test(path)) {
      if(url.searchParams.get("signature") == "expired")
        return { status: 403, json: { message: "Invalid signature." } };

      await stubApi.verifyEmail("signed");

      return { status: 204 };
    }

    if(method == "POST" && path == "/api/email/verification-notification")
      return auth.signedIn ? { status: 204 } : { status: 401, json: { message: "Unauthenticated." } };
  } catch(error) {
    if(error instanceof ApiError)
      return invalid(error.field == "organization" ? "organisation" : error.field ?? "email", error.message);

    throw error;
  }

  return undefined;
}
