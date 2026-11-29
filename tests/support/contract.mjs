/*
 * The contract check: src/api's books modules against the real hex-project, seeded (`APP_ENV=testing node hex.ts migrate:fresh
 * --seed`, then `APP_ENV=testing APP_PORT=7790 node server.ts` there), compared with the stub's own answers for the same sample
 * year — each call's shape (keys, kinds of values) and, for figures, their values. Run by hand, not with the suites:
 *   LEDGER_API=http://localhost:7790 node --import ./tests/support/paths.mjs tests/support/contract.mjs
 * It prints what differs for each call, and "same" for each that doesn't.
 */
import { useDom } from "./dom.mjs";

const realFetch = globalThis.fetch;

useDom('<main id="app"></main>', { url: "http://ledger.test/" });

const server = process.env.LEDGER_API ?? "http://localhost:7790";
const jar = new Map();

globalThis.fetch = async (input, init = {}) => {
  const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  const response = await realFetch(`${server}${String(input)}`, { ...init, redirect: "manual", headers: { ...init.headers, cookie, origin: server, referer: `${server}/` } });

  for(const line of response.headers.getSetCookie()) {
    const [pair = ""] = line.split(";");
    const at = pair.indexOf("=");
    const name = pair.slice(0, at);
    const value = pair.slice(at + 1);

    jar.set(name, value);

    if(name == "XSRF-TOKEN")
      document.cookie = `XSRF-TOKEN=${value}; path=/`;
  }

  return response;
};

const store = new Map();

globalThis.sessionStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: key => store.delete(key), clear: () => store.clear() };

const { stub, ...stubApi } = await import("./stub.ts");
const auth = await import("@/api/auth");
const { workIn } = await import("@/api/scope");
const books = await import("@/api/books");

stub.delay = 0;

const user = await auth.signIn("ama@mensah.test", "password");

workIn(user.organizationId);
await stubApi.signIn("ama@mensah.test", "password");

const kind = value => value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
let differences = 0;

// What differs in shape between what the API gave and the stub's, at each path.
function compare(real, expected, path, out, values) {
  if(kind(real) != kind(expected)) {
    // A null where the stub has a value (or the reverse) is a difference worth seeing only when the stub's isn't null.
    out.push(`${path}: API ${kind(real)} ${JSON.stringify(real)?.slice(0, 40)}, stub ${kind(expected)} ${JSON.stringify(expected)?.slice(0, 40)}`);

    return;
  }

  if(Array.isArray(real)) {
    if(values && real.length != expected.length)
      out.push(`${path}: ${real.length} items, stub ${expected.length}`);

    if(real.length && expected.length)
      compare(real[0], expected[0], `${path}[0]`, out, values);

    if(values)
      for(let index = 1; index < Math.min(real.length, expected.length); index++)
        compare(real[index], expected[index], `${path}[${index}]`, out, values);

    return;
  }

  if(real && typeof real == "object") {
    for(const key of new Set([...Object.keys(real), ...Object.keys(expected)])) {
      if(!(key in real))
        out.push(`${path}.${key}: missing from the API`);
      else if(!(key in expected))
        out.push(`${path}.${key}: not in the stub's`);
      else
        compare(real[key], expected[key], `${path}.${key}`, out, values);
    }

    return;
  }

  if(values && real !== expected)
    out.push(`${path}: API ${JSON.stringify(real)}, stub ${JSON.stringify(expected)}`);
}

async function check(name, real, expected, values = false) {
  const out = [];

  compare(await real(), await expected(), name, out, values);
  console.log(out.length ? out.slice(0, 14).join("\n") + (out.length > 14 ? `\n  … and ${out.length - 14} more` : "") : `same  ${name}`);
  differences += out.length;
}

const none = { from: null, to: null };
const filters = { show: "all", from: null, to: null, search: "", page: 1 };
const chart = await books.accounts();
const cash = chart.accounts.find(account => account.code == "1010");
const accra = (await books.contacts()).contacts.find(contact => contact.name == "Accra Wholesale");
// The same document or entry in each: ids aren't the same in the two, which number them in their own way.
const theirInvoice = (await books.invoices(filters)).rows[0];
const stubInvoice = (await stubApi.invoices(filters)).rows[0];
const theirBill = (await books.bills(filters)).rows[0];
const stubBill = (await stubApi.bills(filters)).rows[0];
const entry = (await books.entries({ ...none, accountId: null, search: "", page: 1 })).rows[0];
const stubEntry = (await stubApi.entries({ ...none, accountId: null, search: "", page: 1 })).rows[0];

await check("accounts", () => books.accounts(), () => stubApi.accounts(), true);
await check("entries", () => books.entries({ ...none, accountId: null, search: "", page: 1 }), () => stubApi.entries({ ...none, accountId: null, search: "", page: 1 }));
await check("entry", () => books.entry(entry.id), () => stubApi.entry(stubEntry.id));
await check("entrySetup", () => books.entrySetup(), () => stubApi.entrySetup());
await check("accountEntries", () => books.accountEntries(cash.id, { ...none, page: 1 }), () => stubApi.accountEntries(cash.id, { ...none, page: 1 }));
await check("openingBalances", () => books.openingBalances(), () => stubApi.openingBalances());
await check("bookSettings", () => books.bookSettings(), () => stubApi.bookSettings());
await check("contacts", () => books.contacts(), () => stubApi.contacts(), true);
await check("contact", () => books.contact(accra.id), () => stubApi.contact(accra.id));
await check("taxRates", () => books.taxRates(), () => stubApi.taxRates(), true);
await check("dashboard(year)", () => books.dashboard("year"), () => stubApi.dashboard("year"));
const range = { period: "this-year", from: null, to: null, compare: "year" };
await check("profitAndLoss", () => books.profitAndLoss(range), () => stubApi.profitAndLoss(range), true);
await check("balanceSheet", () => books.balanceSheet({ asAt: "2026-11-02", compare: "previous" }), () => stubApi.balanceSheet({ asAt: "2026-11-02", compare: "previous" }), true);
await check("trialBalance", () => books.trialBalance({ asAt: "2026-11-02", compare: "none" }), () => stubApi.trialBalance({ asAt: "2026-11-02", compare: "none" }), true);
const month = { period: "custom", from: "2026-10-01", to: "2026-10-31", compare: "none", accountId: null };
const { pagedLedger } = await import("./books.mjs");
const year = { period: "this-year", from: null, to: null, compare: "none", accountId: null };
const asked = params => new URLSearchParams(params);
await check("generalLedger", () => books.generalLedger(month), async () => pagedLedger(await stubApi.generalLedger(month), asked({})));
await check("generalLedger, page 1 of a year", () => books.generalLedger({ ...year, page: 1 }), async () => pagedLedger(await stubApi.generalLedger(year), asked({ page: "1" })));
await check("generalLedger, page 3 of a year", () => books.generalLedger({ ...year, page: 3 }), async () => pagedLedger(await stubApi.generalLedger(year), asked({ page: "3" })));
await check("generalLedger, a page past the last", () => books.generalLedger({ ...year, page: 99 }), async () => pagedLedger(await stubApi.generalLedger(year), asked({ page: "99" })));
await check("cashFlow", () => books.cashFlow(range), () => stubApi.cashFlow(range), true);
await check("vatSummary", () => books.vatSummary(range), () => stubApi.vatSummary(range), true);
await check("ageing(Receivables)", () => books.ageing({ side: "Receivables", asAt: "2026-11-02" }), () => stubApi.ageing({ side: "Receivables", asAt: "2026-11-02" }), true);
await check("ageing(Payables)", () => books.ageing({ side: "Payables", asAt: "2026-11-02" }), () => stubApi.ageing({ side: "Payables", asAt: "2026-11-02" }), true);
// What the app has told the user (H32): none yet in a freshly seeded database, as the fake answers when no suite has added any.
const told = await import("@/api/notifications");
await check("notifications", () => told.notifications(), () => ({ notifications: [], total: 0, unread: 0, page: 1, pageSize: 25 }));
await check("unreadCount", () => told.unreadCount(), () => 0);
await check("invoices", () => books.invoices(filters), () => stubApi.invoices(filters));
await check("invoice", () => books.invoice(theirInvoice.id), () => stubApi.invoice(stubInvoice.id));
await check("bills", () => books.bills(filters), () => stubApi.bills(filters));
await check("bill", () => books.bill(theirBill.id), () => stubApi.bill(stubBill.id));
await check("creditNotes", () => books.creditNotes({ ...filters }), () => stubApi.creditNotes({ ...filters }));
await check("documentParties", () => books.documentParties(accra.id), () => stubApi.documentParties(accra.id));
await check("paymentAccount(invoice)", () => books.paymentAccount("invoice"), () => stubApi.paymentAccount("invoice"), true);


// ---------- What changes things ----------
// A call on each side: what it gave, or the ApiError it raised (its field and message), compared by shape.
async function outcome(call) {
  try {
    return { gave: await call() };
  } catch(error) {
    return { refused: `${error.field ?? "-"}: ${error.message}` };
  }
}

async function both(name, real, expected) {
  const [them, us] = [await outcome(real), await outcome(expected)];

  if("refused" in them || "refused" in us) {
    const same = them.refused === us.refused;

    console.log(same ? `same  ${name} refused: ${them.refused}` : `${name}:\n  API  ${them.refused ?? "gave an answer"}\n  stub ${us.refused ?? "gave an answer"}`);
    differences += same ? 0 : 1;

    return { them, us };
  }

  const out = [];

  compare(them.gave, us.gave, name, out, false);
  console.log(out.length ? out.slice(0, 14).join("\n") : `same  ${name}`);
  differences += out.length;

  return { them, us };
}

const code = (side, list) => code => list.accounts.find(account => account.code == code).id;
const mine = code(null, chart);
const theirs = code(null, await stubApi.accounts());
const rent = { type: "expense", subType: "Operating expenses", name: "Insurance", code: "6080", currency: "GHS", description: "Yearly", cashFlow: null };

const made = await both("createAccount", () => books.createAccount(rent), () => stubApi.createAccount(rent));
await both("createAccount (a name taken)", () => books.createAccount(rent), () => stubApi.createAccount(rent));
await both("createAccount (no name)", () => books.createAccount({ ...rent, name: " ", code: "6081" }), () => stubApi.createAccount({ ...rent, name: " ", code: "6081" }));
await both("updateAccount", () => books.updateAccount(made.them.gave.id, { ...rent, description: "Insured" }), () => stubApi.updateAccount(made.us.gave.id, { ...rent, description: "Insured" }));
await both("archiveAccount", () => books.archiveAccount(made.them.gave.id), () => stubApi.archiveAccount(made.us.gave.id));
await both("restoreAccount", () => books.restoreAccount(made.them.gave.id), () => stubApi.restoreAccount(made.us.gave.id));
await both("deleteAccount", () => books.deleteAccount(made.them.gave.id), () => stubApi.deleteAccount(made.us.gave.id));
await both("deleteAccount (one with entries)", () => books.deleteAccount(mine("1010")), () => stubApi.deleteAccount(theirs("1010")));
await both("deleteAccount (a system one)", () => books.deleteAccount(mine("1100")), () => stubApi.deleteAccount(theirs("1100")));
await both("markChartReviewed", () => books.markChartReviewed(), () => stubApi.markChartReviewed());

const entryOf = (find, lines, more = {}) => ({ date: "2026-11-02", reference: "JE-9001", description: "Float", rate: null, lines: lines.map(([account, debit, credit]) => ({ accountId: find(account), memo: "", debit, credit, contactId: null, dueDate: null })), ...more });
const float = [["1000", 5000, 0], ["1010", 0, 5000]];
const recorded = await both("createEntry", () => books.createEntry(entryOf(mine, float)), () => stubApi.createEntry(entryOf(theirs, float)));
await both("createEntry (unbalanced)", () => books.createEntry(entryOf(mine, [["1000", 5000, 0], ["1010", 0, 4000]], { reference: "JE-9002" })), () => stubApi.createEntry(entryOf(theirs, [["1000", 5000, 0], ["1010", 0, 4000]], { reference: "JE-9002" })));
await both("createEntry (a reference taken)", () => books.createEntry(entryOf(mine, float)), () => stubApi.createEntry(entryOf(theirs, float)));
await both("updateEntry", () => books.updateEntry(recorded.them.gave.id, entryOf(mine, float, { description: "Float, again" })), () => stubApi.updateEntry(recorded.us.gave.id, entryOf(theirs, float, { description: "Float, again" })));
await both("deleteEntry", () => books.deleteEntry(recorded.them.gave.id), () => stubApi.deleteEntry(recorded.us.gave.id));

const booksNow = await books.bookSettings();
await both("updateBooks", () => books.updateBooks({ ...booksNow, nextReference: 900, lockDate: null }), () => stubApi.updateBooks({ ...booksNow, nextReference: 900, lockDate: null }));
await both("updateBooks (a bad prefix)", () => books.updateBooks({ ...booksNow, referencePrefix: "!!" }), () => stubApi.updateBooks({ ...booksNow, referencePrefix: "!!" }));

const person = { name: "Contract Co", kind: "customer", email: "co@example.test", phone: "", address: "", tin: "", terms: 14, notes: "" };
const contact = await both("createContact", () => books.createContact(person), () => stubApi.createContact(person));
await both("createContact (a name taken)", () => books.createContact(person), () => stubApi.createContact(person));
await both("updateContact", () => books.updateContact(contact.them.gave.id, { ...person, terms: 30 }), () => stubApi.updateContact(contact.us.gave.id, { ...person, terms: 30 }));
await both("archiveContact", () => books.archiveContact(contact.them.gave.id), () => stubApi.archiveContact(contact.us.gave.id));
await both("restoreContact", () => books.restoreContact(contact.them.gave.id), () => stubApi.restoreContact(contact.us.gave.id));
await both("deleteContact", () => books.deleteContact(contact.them.gave.id), () => stubApi.deleteContact(contact.us.gave.id));

const rate = (find) => ({ name: "Levy 5%", rate: 500, accountId: find("2100"), isDefault: false });
const levy = await both("createTaxRate", () => books.createTaxRate(rate(mine)), () => stubApi.createTaxRate(rate(theirs)));
await both("createTaxRate (a name taken)", () => books.createTaxRate(rate(mine)), () => stubApi.createTaxRate(rate(theirs)));
await both("updateTaxRate", () => books.updateTaxRate(levy.them.gave.id, { ...rate(mine), rate: 750 }), () => stubApi.updateTaxRate(levy.us.gave.id, { ...rate(theirs), rate: 750 }));
await both("archiveTaxRate", () => books.archiveTaxRate(levy.them.gave.id), () => stubApi.archiveTaxRate(levy.us.gave.id));
await both("restoreTaxRate", () => books.restoreTaxRate(levy.them.gave.id), () => stubApi.restoreTaxRate(levy.us.gave.id));
await both("deleteTaxRate", () => books.deleteTaxRate(levy.them.gave.id), () => stubApi.deleteTaxRate(levy.us.gave.id));

// A sale, issued, paid in part, credited in part, with each undone.
const vat = { mine: (await books.taxRates()).find(one => one.name == "VAT 20%").id, theirs: (await stubApi.taxRates()).find(one => one.name == "VAT 20%").id };
const sale = (find, rateId, more = {}) => ({ contactId: find.accra, date: "2026-11-02", dueDate: "2026-12-02", pricesIncludeTax: false, notes: "", lines: [{ description: "Goods", accountId: find("4000"), quantity: 2, price: 5000, taxRateId: rateId }], ...more });
const accraTheirs = (await stubApi.contacts()).contacts.find(one => one.name == "Accra Wholesale").id;
mine.accra = accra.id;
theirs.accra = accraTheirs;
const draft = await both("createInvoice", () => books.createInvoice(sale(mine, vat.mine)), () => stubApi.createInvoice(sale(theirs, vat.theirs)));
await both("createInvoice (no lines)", () => books.createInvoice(sale(mine, vat.mine, { lines: [] })), () => stubApi.createInvoice(sale(theirs, vat.theirs, { lines: [] })));
await both("updateInvoice", () => books.updateInvoice(draft.them.gave.id, sale(mine, vat.mine, { notes: "Thanks" })), () => stubApi.updateInvoice(draft.us.gave.id, sale(theirs, vat.theirs, { notes: "Thanks" })));
const issued = await both("issueInvoice", () => books.issueInvoice(draft.them.gave.id), () => stubApi.issueInvoice(draft.us.gave.id));
await both("markSent", () => books.markSent(draft.them.gave.id), () => stubApi.markSent(draft.us.gave.id));
await both("markNotSent", () => books.markNotSent(draft.them.gave.id), () => stubApi.markNotSent(draft.us.gave.id));
await both("recordPayment", () => books.recordPayment("invoice", draft.them.gave.id, { date: "2026-11-02", amount: 4000, accountId: mine("1010"), reference: "MoMo 1" }), () => stubApi.recordPayment(draft.us.gave.id, { date: "2026-11-02", amount: 4000, accountId: theirs("1010"), reference: "MoMo 1" }));
await both("recordPayment (too much)", () => books.recordPayment("invoice", draft.them.gave.id, { date: "2026-11-02", amount: 400000, accountId: mine("1010"), reference: "" }), () => stubApi.recordPayment(draft.us.gave.id, { date: "2026-11-02", amount: 400000, accountId: theirs("1010"), reference: "" }));
const paying = (await books.invoice(draft.them.gave.id)).payments[0];
const stubPaying = (await stubApi.invoice(draft.us.gave.id)).payments[0];
await both("removePayment", () => books.removePayment(paying.entryId), () => stubApi.removePayment(stubPaying.entryId));
const note = await both("createCreditNote", () => books.createCreditNote(draft.them.gave.id, { date: "2026-11-02", reason: "Returned", lines: [{ line: 0, quantity: 1 }] }), () => stubApi.createCreditNote(draft.us.gave.id, { date: "2026-11-02", reason: "Returned", lines: [{ line: 0, quantity: 1 }] }));
await both("createCreditNote (too much)", () => books.createCreditNote(draft.them.gave.id, { date: "2026-11-02", reason: "Again", lines: [{ line: 0, quantity: 5 }] }), () => stubApi.createCreditNote(draft.us.gave.id, { date: "2026-11-02", reason: "Again", lines: [{ line: 0, quantity: 5 }] }));
await both("creditNote", () => books.creditNote(note.them.gave.id), () => stubApi.creditNote(note.us.gave.id));
await both("creditNotes", () => books.creditNotes(filters), () => stubApi.creditNotes(filters));
await both("voidCreditNote", () => books.voidCreditNote(note.them.gave.id), () => stubApi.voidCreditNote(note.us.gave.id));
await both("voidInvoice", () => books.voidInvoice(draft.them.gave.id), () => stubApi.voidInvoice(draft.us.gave.id));
const spare = await both("createInvoice (to delete)", () => books.createInvoice(sale(mine, vat.mine)), () => stubApi.createInvoice(sale(theirs, vat.theirs)));
await both("deleteInvoice", () => books.deleteInvoice(spare.them.gave.id), () => stubApi.deleteInvoice(spare.us.gave.id));

const stockUp = (find, rateId, more = {}) => ({ number: "TS-9001", contactId: find.tema, date: "2026-11-02", dueDate: "2026-12-02", pricesIncludeTax: true, notes: "", lines: [{ description: "Stock", accountId: find("1200"), quantity: 1, price: 12000, taxRateId: rateId }], ...more });
mine.tema = (await books.contacts()).contacts.find(one => one.name == "Tema Supplies").id;
theirs.tema = (await stubApi.contacts()).contacts.find(one => one.name == "Tema Supplies").id;
const bill = await both("createBill", () => books.createBill(stockUp(mine, vat.mine)), () => stubApi.createBill(stockUp(theirs, vat.theirs)));
await both("createBill (no number)", () => books.createBill(stockUp(mine, vat.mine, { number: " " })), () => stubApi.createBill(stockUp(theirs, vat.theirs, { number: " " })));
await both("enterBill", () => books.enterBill(bill.them.gave.id), () => stubApi.enterBill(bill.us.gave.id));
await both("recordPayment (a bill)", () => books.recordPayment("bill", bill.them.gave.id, { date: "2026-11-02", amount: 2000, accountId: mine("1010"), reference: "" }), () => stubApi.recordPayment(bill.us.gave.id, { date: "2026-11-02", amount: 2000, accountId: theirs("1010"), reference: "" }));
await both("paymentAccount(bill)", () => books.paymentAccount("bill"), () => stubApi.paymentAccount("bill"), true);

console.log(differences ? `\n${differences} differences` : "\nNo differences");
process.exit(0);
