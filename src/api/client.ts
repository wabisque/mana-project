/*
 * Ledger's API, over HTTP (H8's next step): a request to `/api/…` on the
 * page's own origin — Vite's dev server passes it on to hex-project, and in
 * production one host serves both — with its body as JSON, giving back what
 * the API answered (undefined for 204). An answer that isn't a success is an
 * ApiError, as the stub's are: a 422's first message, about its field
 * (`{ message, errors: { email: [...] } }`, Laravel's shape), or the API's
 * message for anything else; one with no message, an ApiError saying so.
 * Calls move here from src/api/stub.ts area by area (src/api/auth.ts first).
 */
import ApiError from "@/api/ApiError";

export async function request(method: string, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? { accept: "application/json" } : { accept: "application/json", "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "same-origin",
  });

  if(response.status == 204)
    return undefined;

  const data: unknown = await response.json().catch(() => null);

  if(response.ok)
    return data;

  throw errorOf(response.status, data);
}

// The ApiError an answer stands for: a 422's first field and its first message, or the API's message.
function errorOf(status: number, data: unknown) {
  const message = field(data, "message");
  const errors = field(data, "errors");

  if(status == 422 && typeof errors == "object" && errors !== null) {
    const [name, messages] = Object.entries(errors)[0] ?? [];
    const first: unknown = Array.isArray(messages) ? messages[0] : undefined;

    if(name !== undefined && typeof first == "string")
      return new ApiError(first, name);
  }

  return new ApiError(typeof message == "string" ? message : `The server answered ${status}.`);
}

function field(data: unknown, name: string): unknown {
  return typeof data == "object" && data !== null ? Reflect.get(data, name) : undefined;
}
