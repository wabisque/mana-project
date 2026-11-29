/*
 * Ledger's profile and organizations, answered as hex-project answers them
 * (its profile endpoints and organisations; H26, S3, S12, S13, S14), for the
 * suites that use them: the fake API (tests/support/api.mjs) given the routes
 *   PATCH /api/user, POST /api/user/email/resend, DELETE /api/user/email/pending,
 *   PUT /api/user/password
 *   POST /api/organisations, PUT /api/user/organisation
 *   GET and PATCH /api/organisations/{organisation}/settings
 * over a small account of its own: who's signed in as the stub has them (the
 * suites sign in through the stub's own signIn()), with what the API keeps
 * apart — a new email waiting, organizations started, the one worked in, the
 * settings. Its rules are the API's, in its words, as far as the pages show
 * them; hex-project's own tests check them all. reset() starts over.
 */
import { apiUser, invalid } from "./api.mjs";

const stubApi = await import("./stub.ts");

export function useProfileApi(fake) {
  let account = null;
  let started = [];
  let working = null;
  let settings = new Map();

  const reset = () => {
    account = null;
    started = [];
    working = null;
    settings = new Map();
  };
  // The signed-in user as the API has them: the stub's, with what the API keeps of its own.
  const userNow = async () => {
    const me = await stubApi.me();

    account ??= { name: me.name, email: me.email, pending: me.pendingEmail };

    return apiUser({
      ...me,
      name: account.name,
      email: account.email,
      pendingEmail: account.pending,
      organizationId: working ?? me.organizationId,
      organizations: [...me.organizations.filter(one => !started.some(made => made.id == one.id)), ...started],
    });
  };
  const settingsOf = async id => {
    if(!settings.has(id)) {
      const me = await userNow();
      const organisation = me.organisations.find(one => one.id == id);
      const established = organisation?.name == "Mensah & Sons Trading";

      settings.set(id, {
        name: organisation?.name ?? "",
        currency: organisation?.currency ?? "GHS",
        fiscal_year_start: 1,
        address: established ? "14 Liberation Road, Accra\nGA-123-4567" : "",
        phone: established ? "030 200 0000" : "",
        email: established ? "accounts@mensah.test" : "",
        tin: established ? "C0001234567" : "",
        vat_number: established ? "V0012345678" : "",
        has_transactions: false,
      });
    }

    return settings.get(id);
  };

  fake.patch("/api/user", async body => {
    await userNow();

    const name = String(body.name).trim();
    const email = String(body.email).trim().toLowerCase();

    if(!name) return invalid("name", "Enter your name.");
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return invalid("email", "Enter an email address, like ama@example.com.");
    if(email == "taken@ledger.test") return invalid("email", "Another account uses this email.");

    account.name = name;

    if(email != account.email)
      account.pending = email;

    return { json: await userNow() };
  });
  fake.post("/api/user/email/resend", async () => {
    await userNow();

    return account.pending ? { status: 204 } : { status: 409, json: { message: "There's no new email waiting." } };
  });
  fake.delete("/api/user/email/pending", async () => {
    await userNow();
    account.pending = null;

    return { json: await userNow() };
  });
  fake.put("/api/user/password", body => {
    if(body.current_password != "password") return invalid("current_password", "That isn't your current password.");
    if(String(body.password).length < 8) return invalid("password", "Use at least 8 characters.");
    if(body.password == body.current_password) return invalid("password", "Choose a password you aren't using now.");
    if(body.password !== body.password_confirmation) return invalid("password", "The password field confirmation does not match.");

    return { status: 204 };
  });
  fake.post("/api/organisations", async body => {
    const name = String(body.name).trim();

    if(!name) return invalid("name", "Enter the organisation's name.");
    if(!["GHS", "NGN", "USD", "EUR", "GBP"].includes(body.currency)) return invalid("currency", "Choose one of the currencies listed.");

    const me = await userNow();
    const id = Math.max(0, ...me.organisations.map(one => one.id)) + 1;

    started.push({ id, name, currency: body.currency, role: "owner" });
    working = id;

    return { status: 201, json: await userNow() };
  });
  fake.put("/api/user/organisation", async body => {
    const me = await userNow();

    if(!me.organisations.some(one => one.id == body.organisation))
      return { status: 404, json: { message: "You're not a member of that organisation." } };

    working = body.organisation;

    return { json: await userNow() };
  });
  // Whether anything's recorded in the organization's books, which the API says as the books are its own: the stub's, here.
  const recorded = async id => {
    await workIn(id);

    return stubApi.hasTransactions();
  };

  fake.get("/api/organisations/{organisation}/settings", async (body, url, params) => {
    const id = Number(params.organisation);
    const kept = await settingsOf(id);

    return { json: { ...kept, has_transactions: await recorded(id) } };
  });
  fake.patch("/api/organisations/{organisation}/settings", async (body, url, params) => {
    const id = Number(params.organisation);
    const kept = await settingsOf(id);
    const next = {
      ...kept,
      ...body,
      name: String(body.name).trim(),
      address: String(body.address ?? "").trim(),
      phone: String(body.phone ?? "").trim(),
      email: String(body.email ?? "").trim(),
      tin: String(body.tin ?? "").trim().toUpperCase(),
      vat_number: String(body.vat_number ?? "").trim().toUpperCase(),
    };

    if(!next.name) return invalid("name", "Enter the organisation's name.");
    if(!Number.isInteger(next.fiscal_year_start) || next.fiscal_year_start < 1 || next.fiscal_year_start > 12) return invalid("fiscal_year_start", "Choose a month.");
    if(next.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(next.email)) return invalid("email", "Enter an email like name@company.com.");
    if(next.tin && !/^[A-Z0-9-]+$/.test(next.tin)) return invalid("tin", "Enter the TIN as on your tax documents, e.g. C0001234567 or GHA-123456789-0.");
    if(next.vat_number && !/^[A-Z0-9-]+$/.test(next.vat_number)) return invalid("vat_number", "Enter the VAT registration number as GRA gave it: letters, digits and hyphens.");

    settings.set(id, next);
    // What the books read of them — the fiscal year the dashboard and reports follow, the name invoices are headed with — the stub
    // is handed, as the API reads its own.
    await workIn(id);
    stubApi.applySettings(id, { name: next.name, currency: next.currency, fiscalYearStart: next.fiscal_year_start, address: next.address, phone: next.phone, email: next.email, tin: next.tin, vatNumber: next.vat_number });

    return { json: { ...next, has_transactions: await recorded(id) } };
  });

  return { reset, settingsOf };
}

// The fiscal year starting in a month (S14), as the stub is handed it after Settings › Organization saves: the
// dashboard and the reports follow it.
export async function fiscalYearFrom(month) {
  stubApi.applySettings((await stubApi.me()).organizationId, { fiscalYearStart: month });
}

// The stub's world as the API's user now says it, working in another of their organizations: for the suites that
// need the stub's books of one or the other (each organization keeps its own).
export async function workIn(id) {
  stubApi.adopt({ ...await stubApi.me(), organizationId: id });

  return stubApi.me();
}
