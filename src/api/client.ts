/*
 * the API, over HTTP (H8's next step): a request to `/api/…` on the
 * page's own origin — Vite's dev server passes it on to coven-project, and in
 * production one host serves both — with its body as JSON (or, for a
 * `FormData`, as the form it is, which is how a file is sent), giving back what
 * the API answered (undefined for 204). An answer that isn't a success is an
 * ApiError: a 422's first message, about its field
 * (`{ message, errors: { email: [...] } }`, Laravel's shape), or the API's
 * message for anything else; one with no message, an ApiError saying so.
 * Each area of the app has its module over it (src/api/auth.ts, accounts.ts and the rest).
 *
 * The API keeps a session for the browser in a cookie, and refuses what
 * changes something unless it carries the session's CSRF token (Coven's H16,
 * H17), as Laravel's Sanctum does for an SPA: the API sends the token as the
 * XSRF-TOKEN cookie, which is read here and sent back as X-XSRF-TOKEN. With
 * no such cookie yet, it's asked for first (GET /api/csrf-cookie); and a
 * 419, the session having expired since, asks for a new one and tries once
 * more. `requestFile()` is the same for a file (a PDF, a workbook) the API makes.
 */
import ApiError from "@/api/ApiError";

// The methods that only read, which the API doesn't ask a CSRF token of.
const READING = ["GET", "HEAD", "OPTIONS"];

export async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  let response = await send(method, path, body);

  if(response.status == 419) {
    await askForToken();
    response = await send(method, path, body);
  }

  if(response.status == 204)
    return undefined;

  const data: unknown = await response.json().catch(() => null);

  if(response.ok)
    return data;

  throw errorOf(response.status, data);
}

// A file the API makes: its bytes and the name it says it's to be saved under (Content-Disposition, `filename*` in UTF-8 if it has it, else `filename`). What isn't a success is
// an ApiError, as any call's — a report too long for a PDF is a 422 saying so.
export async function requestFile(path: string): Promise<{ blob: Blob; name: string }> {
  const response = await send("GET", path, undefined);

  if(!response.ok)
    throw errorOf(response.status, await response.json().catch(() => null));

  const disposition = response.headers.get("content-disposition") ?? "";
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  const plain = /filename="([^"]*)"/i.exec(disposition)?.[1];
  let name = plain ?? "download";

  if(utf8)
    try {
      name = decodeURIComponent(utf8);
    } catch {
      // A name that isn't valid percent-encoding: the plain one stands.
    }

  return { blob: await response.blob(), name };
}

async function send(method: string, path: string, body: unknown): Promise<Response> {
  const reading = READING.includes(method.toUpperCase());

  if(!reading && xsrfToken() === null)
    await askForToken();

  const token = reading ? null : xsrfToken();
  // A FormData goes as it is, with no content-type of ours: the browser sets `multipart/form-data` itself, with the boundary its parts are split by, which only it knows. Anything else is JSON.
  const form = body instanceof FormData;

  return fetch(`/api${path}`, {
    method,
    headers: {
      accept: "application/json",
      ...(body === undefined || form ? {} : { "content-type": "application/json" }),
      ...(token === null ? {} : { "x-xsrf-token": token }),
    },
    body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    credentials: "same-origin",
  });
}

// Asks the API for a session and its CSRF token, which it sets as the XSRF-TOKEN cookie.
async function askForToken() {
  await fetch("/api/csrf-cookie", { headers: { accept: "application/json" }, credentials: "same-origin" });
}

// The XSRF-TOKEN cookie's token, or null when there's none.
function xsrfToken(): string | null {
  const value = /(?:^|;\s*)XSRF-TOKEN=([^;]*)/.exec(document.cookie)?.[1];

  return value === undefined ? null : decodeURIComponent(value);
}

// The ApiError an answer stands for: a 422's first field and its first message, or the API's message.
function errorOf(status: number, data: unknown) {
  const message = field(data, "message");
  const errors = field(data, "errors");

  if(status == 422 && typeof errors == "object" && errors !== null) {
    const [name, messages] = Object.entries(errors)[0] ?? [];
    const first: unknown = Array.isArray(messages) ? messages[0] : undefined;

    if(name !== undefined && typeof first == "string")
      return new ApiError(first, name, status);
  }

  return new ApiError(typeof message == "string" ? message : `The server answered ${status}.`, null, status);
}

function field(data: unknown, name: string): unknown {
  return typeof data == "object" && data !== null ? Reflect.get(data, name) : undefined;
}
