/*
 * Ledger's books, answered as hex-project answers them, for the suites that use them: the fake API (tests/support/api.mjs) is
 * given the routes under `/api/organisations/{organisation}` — the chart of accounts, the journal and its opening balances and
 * settings, contacts and tax rates, invoices, bills, payments and credit notes, the reports and the dashboard — each answering
 * through the stub's calls (tests/support/stub.ts, the logic Ledger's books ran on before they were the API's), in the API's
 * shape: snake case, a 404 for what isn't there, 204 for nothing to say, a 422 on the field a refusal is about, 403 for a role
 * that can't. The organization in the path is the one the stub works in while it answers. The real API is checked by
 * hex-project's own tests, and src/api's modules against it by the contract check (tests/support/contract.mjs).
 */
import { readNames, snake } from "@/api/scope";

const stubApi = await import("./stub.ts");
const { default: ApiError } = await import("@/api/ApiError");

// What the stub's calls answer, written as the API does: snake case, `part_paid`.
function written(data) {
  if(Array.isArray(data))
    return data.map(written);

  if(typeof data != "object" || data === null)
    return data;

  return Object.fromEntries(Object.entries(data).map(([name, value]) => [snake(name), name == "status" && value == "partPaid" ? "part_paid" : written(value)]));
}

// The general ledger as the API answers it (hex-project's Statements.paged): every account whole, or, with `page`, that page of
// `per_page` lines (1 to 500, 100 unless said) running on through the accounts — an account with a balance and no lines taking a place
// — each account with `lineCount` and where its lines here `offset`; `paging` says which page of how many, and is null unpaged.
export function pagedLedger(full, search) {
  if(!search.has("page"))
    return { ...full, accounts: full.accounts.map(account => ({ ...account, lineCount: account.lines.length, offset: 0 })), paging: null };

  const size = Math.min(500, Math.max(1, Number(search.get("per_page") ?? 100) || 100));
  const slots = full.accounts.reduce((sum, account) => sum + Math.max(1, account.lines.length), 0);
  const pages = Math.max(1, Math.ceil(slots / size));
  const page = Math.min(Math.max(1, Number(search.get("page")) || 1), pages);
  const accounts = [];
  let position = 0;

  for(const account of full.accounts) {
    const count = Math.max(1, account.lines.length);
    const first = Math.max((page - 1) * size, position) - position;
    const last = Math.min(page * size, position + count) - position;

    position += count;

    if(last > first)
      accounts.push({ ...account, lines: account.lines.slice(first, last), lineCount: account.lines.length, offset: first });
  }

  return { ...full, accounts, paging: { page, pageSize: size, total: full.accounts.reduce((sum, account) => sum + account.lines.length, 0), pages } };
}

// A refusal as the API answers it: by role 403, what couldn't be loaded 500, what's gone 404, a field 422 on it, the rest 422.
function refusal(error) {
  const field = error.field === null ? null : snake(error.field);

  if(field)
    return { status: 422, json: { message: error.message, errors: { [field]: [error.message] } } };

  if(/^Viewers can't|^Only the organization's/.test(error.message))
    return { status: 403, json: { message: error.message } };

  if(/couldn't be loaded/.test(error.message))
    return { status: 500, json: { message: error.message } };

  if(/no longer exists/.test(error.message))
    return { status: 404, json: { message: error.message } };

  return { status: 422, json: { message: error.message } };
}

// A route that works in the organization the path names, calls the stub with what was sent (read into the pages' names), and
// answers with what it gave: nothing, 204; no one (null), 404; the rest as the API writes it.
// Organisations the signed-in user has been taken out of: the API's answer to anything about them is 404, as it is for
// an organisation that isn't theirs (hex-project's H26). A suite adds one to say someone was removed while they had it open.
export const removedFrom = new Set();

function answering(call, { status = 200 } = {}) {
  return async (body, url, params) => {
    const me = await stubApi.me();
    const id = Number(params.organisation);

    if(removedFrom.has(id))
      return { status: 404, json: { message: "Not Found" } };

    if(me.organizationId != id)
      stubApi.adopt({ ...me, organizationId: id });

    try {
      const result = await call(body === undefined ? undefined : readNames(body), url.searchParams, params);

      if(result === undefined)
        return { status: 204 };

      if(result === null)
        return { status: 404, json: { message: "Not Found" } };

      if(result.file)
        return { status, file: result.file };

      return { status, json: written(result) };
    } catch(error) {
      if(error instanceof ApiError)
        return refusal(error);

      throw error;
    }
  };
}

const text = (search, name, fallback = "") => search.get(name) ?? fallback;
const maybe = (search, name) => search.get(name) || null;
const number = (search, name) => search.get(name) ? Number(search.get(name)) : null;
const range = search => ({ period: text(search, "period", "this-month"), from: maybe(search, "from"), to: maybe(search, "to"), compare: text(search, "compare", "none") });
const filters = search => ({ show: text(search, "show", "all"), from: maybe(search, "from"), to: maybe(search, "to"), search: text(search, "search"), page: Number(text(search, "page", "1")) });
const id = (params, name) => Number(params[name]);

// Gives the fake API the books' routes.
export function useBooksApi({ get, post, patch, put, delete: remove }) {
  const base = "/api/organisations/{organisation}";

  // The chart of accounts
  get(`${base}/accounts`, answering(() => stubApi.accounts()));
  post(`${base}/accounts`, answering(body => stubApi.createAccount(body), { status: 201 }));
  patch(`${base}/accounts/{account}`, answering((body, _, params) => stubApi.updateAccount(id(params, "account"), body)));
  post(`${base}/accounts/{account}/archive`, answering((_, __, params) => stubApi.archiveAccount(id(params, "account"))));
  post(`${base}/accounts/{account}/restore`, answering((_, __, params) => stubApi.restoreAccount(id(params, "account"))));
  remove(`${base}/accounts/{account}`, answering((_, __, params) => stubApi.deleteAccount(id(params, "account"))));
  get(`${base}/accounts/{account}/entries`, answering((_, search, params) => stubApi.accountEntries(id(params, "account"), { from: maybe(search, "from"), to: maybe(search, "to"), page: Number(text(search, "page", "1")) })));
  post(`${base}/chart/review`, answering(() => stubApi.markChartReviewed()));

  // The journal, its opening balances and its settings
  get(`${base}/entries`, answering((_, search) => stubApi.entries({ from: maybe(search, "from"), to: maybe(search, "to"), accountId: number(search, "account"), search: text(search, "search"), page: Number(text(search, "page", "1")) })));
  get(`${base}/entries/setup`, answering(() => stubApi.entrySetup()));
  post(`${base}/entries`, answering(body => stubApi.createEntry(body), { status: 201 }));
  get(`${base}/entries/{entry}`, answering((_, __, params) => stubApi.entry(id(params, "entry"))));
  patch(`${base}/entries/{entry}`, answering((body, _, params) => stubApi.updateEntry(id(params, "entry"), body)));
  remove(`${base}/entries/{entry}`, answering((_, __, params) => stubApi.deleteEntry(id(params, "entry"))));
  get(`${base}/opening-balances`, answering(() => stubApi.openingBalances()));
  put(`${base}/opening-balances`, answering(async body => (await stubApi.saveOpeningBalances(body)) ?? undefined));
  get(`${base}/books`, answering(() => stubApi.bookSettings()));
  patch(`${base}/books`, answering(body => stubApi.updateBooks(body)));

  // Contacts and tax rates
  get(`${base}/contacts`, answering(() => stubApi.contacts()));
  get(`${base}/contacts/{contact}`, answering((_, __, params) => stubApi.contact(id(params, "contact"))));
  post(`${base}/contacts`, answering(body => stubApi.createContact(body), { status: 201 }));
  patch(`${base}/contacts/{contact}`, answering((body, _, params) => stubApi.updateContact(id(params, "contact"), body)));
  post(`${base}/contacts/{contact}/archive`, answering((_, __, params) => stubApi.archiveContact(id(params, "contact"))));
  post(`${base}/contacts/{contact}/restore`, answering((_, __, params) => stubApi.restoreContact(id(params, "contact"))));
  remove(`${base}/contacts/{contact}`, answering((_, __, params) => stubApi.deleteContact(id(params, "contact"))));
  get(`${base}/contacts/{contact}/parties`, answering((_, __, params) => stubApi.documentParties(id(params, "contact"))));
  get(`${base}/tax-rates`, answering(() => stubApi.taxRates()));
  post(`${base}/tax-rates`, answering(body => stubApi.createTaxRate(body), { status: 201 }));
  patch(`${base}/tax-rates/{taxRate}`, answering((body, _, params) => stubApi.updateTaxRate(id(params, "taxRate"), body)));
  post(`${base}/tax-rates/{taxRate}/archive`, answering((_, __, params) => stubApi.archiveTaxRate(id(params, "taxRate"))));
  post(`${base}/tax-rates/{taxRate}/restore`, answering((_, __, params) => stubApi.restoreTaxRate(id(params, "taxRate"))));
  remove(`${base}/tax-rates/{taxRate}`, answering((_, __, params) => stubApi.deleteTaxRate(id(params, "taxRate"))));

  // The files the API makes (H43): the reports as csv, xlsx or pdf, and an invoice's or credit note's PDF — stand-in bytes, named as the API names them.
  const types = { csv: "text/csv; charset=UTF-8", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pdf: "application/pdf" };
  const made = (name, type, content) => ({ file: { name, type, bytes: new TextEncoder().encode(content) } });
  get(`${base}/reports/{report}/export`, answering((_, search, params) => {
    const format = text(search, "format", "csv");

    return made(`${params.report}.${format}`, types[format], `${params.report} as ${format}`);
  }));
  get(`${base}/invoices/{invoice}/pdf`, answering(async (_, __, params) => made(`${(await stubApi.invoice(id(params, "invoice"))).number}.pdf`, types.pdf, `invoice ${params.invoice}`)));
  get(`${base}/credit-notes/{creditNote}/pdf`, answering(async (_, __, params) => made(`${(await stubApi.creditNote(id(params, "creditNote"))).number}.pdf`, types.pdf, `credit note ${params.creditNote}`)));

  // Reports and the dashboard
  get(`${base}/reports/profit-and-loss`, answering((_, search) => stubApi.profitAndLoss(range(search))));
  get(`${base}/reports/balance-sheet`, answering((_, search) => stubApi.balanceSheet({ asAt: maybe(search, "as_at"), compare: text(search, "compare", "none") })));
  get(`${base}/reports/trial-balance`, answering((_, search) => stubApi.trialBalance({ asAt: maybe(search, "as_at"), compare: text(search, "compare", "none") })));
  get(`${base}/reports/general-ledger`, answering(async (_, search) => pagedLedger(await stubApi.generalLedger({ ...range(search), accountId: number(search, "account") }), search)));
  get(`${base}/reports/cash-flow`, answering((_, search) => stubApi.cashFlow(range(search))));
  get(`${base}/reports/vat-summary`, answering((_, search) => stubApi.vatSummary(range(search))));
  get(`${base}/reports/ageing`, answering((_, search) => stubApi.ageing({ side: text(search, "side", "Receivables"), asAt: maybe(search, "as_at") })));
  get(`${base}/dashboard`, answering((_, search) => stubApi.dashboard(text(search, "period", "month"))));

  // Invoices and bills
  get(`${base}/invoices`, answering((_, search) => stubApi.invoices(filters(search))));
  get(`${base}/invoices/payment-account`, answering(async () => ({ accountId: await stubApi.paymentAccount("invoice") })));
  post(`${base}/invoices`, answering(body => stubApi.createInvoice(body), { status: 201 }));
  get(`${base}/invoices/{invoice}`, answering((_, __, params) => stubApi.invoice(id(params, "invoice"))));
  patch(`${base}/invoices/{invoice}`, answering((body, _, params) => stubApi.updateInvoice(id(params, "invoice"), body)));
  remove(`${base}/invoices/{invoice}`, answering((_, __, params) => stubApi.deleteInvoice(id(params, "invoice"))));
  post(`${base}/invoices/{invoice}/issue`, answering((_, __, params) => stubApi.issueInvoice(id(params, "invoice"))));
  post(`${base}/invoices/{invoice}/void`, answering((_, __, params) => stubApi.voidInvoice(id(params, "invoice"))));
  post(`${base}/invoices/{invoice}/email`, answering((body, _, params) => stubApi.emailInvoice(id(params, "invoice"), { message: body?.message ?? "", copy: body?.copy === true })));
  post(`${base}/invoices/{invoice}/sent`, answering((_, __, params) => stubApi.markSent(id(params, "invoice"))));
  remove(`${base}/invoices/{invoice}/sent`, answering((_, __, params) => stubApi.markNotSent(id(params, "invoice"))));
  post(`${base}/invoices/{invoice}/payments`, answering((body, _, params) => stubApi.recordPayment(id(params, "invoice"), body)));
  post(`${base}/invoices/{invoice}/credit-notes`, answering((body, _, params) => stubApi.createCreditNote(id(params, "invoice"), body), { status: 201 }));
  get(`${base}/bills`, answering((_, search) => stubApi.bills(filters(search))));
  get(`${base}/bills/payment-account`, answering(async () => ({ accountId: await stubApi.paymentAccount("bill") })));
  post(`${base}/bills`, answering(body => stubApi.createBill(body), { status: 201 }));
  get(`${base}/bills/{bill}`, answering((_, __, params) => stubApi.bill(id(params, "bill"))));
  patch(`${base}/bills/{bill}`, answering((body, _, params) => stubApi.updateBill(id(params, "bill"), body)));
  remove(`${base}/bills/{bill}`, answering((_, __, params) => stubApi.deleteBill(id(params, "bill"))));
  post(`${base}/bills/{bill}/enter`, answering((_, __, params) => stubApi.enterBill(id(params, "bill"))));
  post(`${base}/bills/{bill}/void`, answering((_, __, params) => stubApi.voidBill(id(params, "bill"))));
  post(`${base}/bills/{bill}/payments`, answering((body, _, params) => stubApi.recordPayment(id(params, "bill"), body)));
  post(`${base}/bills/{bill}/credit-notes`, answering((body, _, params) => stubApi.createSupplierCreditNote(id(params, "bill"), body), { status: 201 }));
  remove(`${base}/payments/{entry}`, answering((_, __, params) => stubApi.removePayment(id(params, "entry"))));

  // Credit notes
  get(`${base}/credit-notes`, answering((_, search) => stubApi.creditNotes(filters(search))));
  get(`${base}/supplier-credit-notes`, answering((_, search) => stubApi.supplierCreditNotes(filters(search))));
  get(`${base}/credit-notes/{creditNote}`, answering((_, __, params) => stubApi.creditNote(id(params, "creditNote"))));
  post(`${base}/credit-notes/{creditNote}/email`, answering((body, _, params) => stubApi.emailCreditNote(id(params, "creditNote"), { message: body?.message ?? "", copy: body?.copy === true })));
  post(`${base}/credit-notes/{creditNote}/void`, answering((_, __, params) => stubApi.voidCreditNote(id(params, "creditNote"))));
}
