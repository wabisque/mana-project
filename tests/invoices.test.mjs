import { check } from "./support/check.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";
import { workIn } from "./support/profile.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/" });

// The books are the API's: answered by the fake, through the stub's logic.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const { stub } = await import("./support/stub.ts");
stub.delay = 0;
const api = await import("./support/stub.ts");
const err = promise => promise.then(() => null, error => error);
const fieldOf = async promise => { const e = await err(promise); return e ? `${e.field}: ${e.message}` : null; };

await api.signIn("ama@mensah.test", "password");
const accounts = (await api.accounts()).accounts;
const byCode = code => accounts.find(account => account.code == code).id;
const contacts = (await api.contacts()).contacts;
const contact = name => contacts.find(one => one.name == name).id;
const rates = await api.taxRates();
const rate = name => rates.find(one => one.name == name).id;
const VAT = rate("VAT 20%"), EXEMPT = rate("Exempt");
const all = async () => { const found = []; for(let id = 1; ; id++) { const one = await api.invoice(id); if(!one) return found; found.push(one); } };

// ---------- The sample's invoices (I13) ----------
let invoices = await all();
check("the sample's sales on credit are invoices: INV-0001 to INV-0011 in date order, and a draft", invoices.map(i => i.number ?? "draft").join() == "INV-0001,INV-0002,INV-0003,INV-0004,INV-0005,INV-0006,INV-0007,INV-0008,INV-0009,INV-0010,INV-0011,draft" && invoices.every((i, n) => n == 0 || !i.number || invoices[n - 1].date <= i.date));
check("…each wholesaler's payments settle their oldest first: nine paid, October's overdue (I7)", invoices.slice(0, 9).every(i => i.status == "paid" && i.owed == 0) && invoices[9].status == "overdue" && invoices[9].owed == invoices[9].total && invoices[9].contactName == "Kumasi Traders", invoices.map(i => i.status).join());
const october = invoices[9];
const september = invoices[8];
const septemberPaid = september.payments[0];
check("…each paid the next month, the payment recorded on it (I7)", invoices.slice(0, 9).every(i => i.payments.length == 1 && i.payments[0].amount == i.total) && september.payments.length == 1 && septemberPaid.date == "2026-10-15" && septemberPaid.accountName == "GCB current account" && septemberPaid.amount == 825060 && /^JE-\d{4}$/.test(septemberPaid.entryReference) && october.payments.length == 0 && invoices[10].payments.length == 0, JSON.stringify(septemberPaid));
const septemberEntry = (await api.entry(septemberPaid.entryId)).entry;
check("…its entry: a payment on the invoice, its Receivables line naming it", septemberEntry.source?.kind == "payment" && septemberEntry.source.id == september.id && septemberEntry.source.number == "INV-0009" && septemberEntry.description == "Payment from Accra Wholesale" && septemberEntry.lines.find(l => l.contactId)?.memo == "INV-0009", JSON.stringify(septemberEntry.source));
check("…which changes only on the invoice", (await err(api.deleteEntry(septemberEntry.id))).message == "This is a payment on invoice INV-0009: remove it there." && (await err(api.updateEntry(septemberEntry.id, { ...septemberEntry, memo: "" }))).message == "This is a payment on invoice INV-0009: remove it there.");
check("an invoice's figures: before tax, VAT 20% on it, the total", october.net == 554150 && october.taxes.map(t => `${t.name} ${t.amount}`).join() == "VAT 20% 110830" && october.total == 664980 && !october.pricesIncludeTax && october.dueDate == "2026-10-24");
check("the draft: no number, not in the books, nothing owed", invoices[11].status == "draft" && invoices[11].number === null && invoices[11].entryId === null && invoices[11].owed == 0 && invoices[11].contactName == "Adom Traders" && invoices[11].total == 120000);
const cancelled = invoices[10];
check("the voided one: Tamale Stores', numbered, its entry out of the books, nothing owed (I6)", cancelled.status == "void" && cancelled.number == "INV-0011" && cancelled.contactName == "Tamale Stores" && cancelled.total == 468000 && cancelled.entryId === null && cancelled.owed == 0 && cancelled.voidedAt == "2026-10-22T10:00:00Z" && cancelled.voidedBy == "Ama Mensah" && cancelled.payments.length == 0, JSON.stringify(cancelled));

// ---------- The list (I11) ----------
const filters = (extra = {}) => ({ show: "all", from: null, to: null, search: "", page: 1, ...extra });
let page = await api.invoices(filters());
check("every invoice, newest first: the draft (today), the voided one, then October's back to January's", page.rows.map(i => i.number ?? "draft").join() == "draft,INV-0011,INV-0010,INV-0009,INV-0008,INV-0007,INV-0006,INV-0005,INV-0004,INV-0003,INV-0002,INV-0001" && page.total == 12 && page.recorded == 12 && page.page == 1 && page.pageSize == 25 && page.today == "2026-11-02");
check("…how many each tab shows, and what's owed (all of it overdue)", JSON.stringify(page.counts) == JSON.stringify({ all: 12, draft: 1, awaiting: 0, overdue: 1, paid: 9, void: 1 }) && page.owed == 664980 && page.overdue == 664980, JSON.stringify(page.counts));
check("a tab: the overdue one, the paid ones, the drafts, the voided one", (await api.invoices(filters({ show: "overdue" }))).rows.map(i => i.number).join() == "INV-0010" && (await api.invoices(filters({ show: "paid" }))).total == 9 && (await api.invoices(filters({ show: "draft" }))).rows[0].contactName == "Adom Traders" && (await api.invoices(filters({ show: "void" }))).rows.map(i => i.number).join() == "INV-0011");
page = await api.invoices(filters({ search: " TAMALE " }));
check("a search in the customer's name or the number, and the tabs count what it matches", page.rows.map(i => i.number).join() == "INV-0011,INV-0008,INV-0005,INV-0002" && page.counts.all == 4 && page.counts.draft == 0 && (await api.invoices(filters({ search: "inv-0004" }))).rows.map(i => i.number).join() == "INV-0004");
check("dates, both ends included; a page past the last is the last", (await api.invoices(filters({ from: "2026-10-10", to: "2026-11-02" }))).rows.map(i => i.number ?? "draft").join() == "draft,INV-0011,INV-0010" && (await api.invoices(filters({ page: 9 }))).page == 1);
stub.failInvoices = true;
check("…and when they can't be loaded, it says so", (await err(api.invoices(filters()))).message == "The invoices couldn't be loaded.");
stub.failInvoices = false;

// ---------- Its entry (I5) ----------
const detail = await api.entry(october.entryId);
check("issuing made its entry: its number as the reference, the total on Accounts receivable for the customer, due, against Sales and VAT payable", detail.entry.reference == "INV-0010" && detail.entry.description == "Invoice to Kumasi Traders" && detail.entry.date == "2026-10-10" && detail.lines.map(l => `${l.account.code} ${l.memo} ${l.debit}/${l.credit} ${l.contact?.name ?? ""} ${l.dueDate ?? ""}`.trim()).join(" | ") == "1100 INV-0010 664980/0 Kumasi Traders 2026-10-24 | 4000 Wholesale order, October 0/554150 | 2100 VAT 20% 0/110830", detail.lines.map(l => `${l.account.code} ${l.memo} ${l.debit}/${l.credit}`).join(" | "));
check("…which knows it", JSON.stringify(detail.entry.source) == JSON.stringify({ kind: "invoice", id: 10, number: "INV-0010" }));
const asInput = { date: detail.entry.date, reference: "INV-0010", description: "Changed", lines: detail.entry.lines, rate: null };
check("…and can't be edited or deleted as an entry: it changes through the invoice", (await err(api.updateEntry(october.entryId, asInput))).message == "Invoice INV-0010 made this entry: change it there." && (await err(api.deleteEntry(october.entryId))).message == "Invoice INV-0010 made this entry: change it there.");

// ---------- What it adds up to (I3) ----------
const line = (extra = {}) => ({ description: "Rice, 50 kg bags", accountId: byCode("4000"), quantity: 2, price: 60000, taxRateId: VAT, ...extra });
const input = (extra = {}) => ({ contactId: contact("Accra Wholesale"), date: "2026-11-02", dueDate: "2026-12-02", pricesIncludeTax: false, lines: [line()], notes: " Thank you. ", ...extra });
let draft = await api.createInvoice(input());
check("prices before tax: 2 × 600.00 is 1,200.00, VAT 240.00 on it", draft.net == 120000 && draft.taxes[0].amount == 24000 && draft.total == 144000 && draft.notes == "Thank you.");
draft = await api.updateInvoice(draft.id, input({ pricesIncludeTax: true }));
check("prices including tax: VAT worked out of 1,200.00 — 1,000.00 and 200.00", draft.net == 100000 && draft.taxes[0].amount == 20000 && draft.total == 120000);
draft = await api.updateInvoice(draft.id, input({ lines: [line({ quantity: 2.5, price: 1000 }), line({ description: "Delivery", accountId: byCode("4100"), quantity: 1, price: 35000, taxRateId: EXEMPT })] }));
check("a quantity to places (2.5 × 10.00), and an exempt line: no tax on it, and only the rates with tax listed", draft.net == 37500 && draft.taxes.map(t => `${t.name} ${t.amount}`).join() == "VAT 20% 500" && draft.total == 38000);
check("a draft is a draft: no number, no entry, nothing owed", draft.status == "draft" && draft.number === null && draft.entryId === null && draft.owed == 0);

// ---------- What it needs (I2) ----------
check("a customer: not a supplier", await fieldOf(api.createInvoice(input({ contactId: contact("Tema Supplies") }))) == "contactId: Choose a customer." && await fieldOf(api.createInvoice(input({ contactId: 999 }))) == "contactId: Choose a customer.");
check("a date, not before the books start; a due date not before it",
  await fieldOf(api.createInvoice(input({ date: "2025-12-31" }))) == "date: Invoices can't be dated before your books start (2026-01-01)."
  && (await err(api.createInvoice(input({ date: "soon" })))).field == "date"
  && await fieldOf(api.createInvoice(input({ dueDate: "2026-11-01" }))) == "dueDate: Enter a due date on or after the invoice's date.");
check("a line, described, on an income account",
  await fieldOf(api.createInvoice(input({ lines: [] }))) == "lines: An invoice needs a line."
  && await fieldOf(api.createInvoice(input({ lines: [line({ description: " " })] }))) == "lines: describe what it's for."
  && await fieldOf(api.createInvoice(input({ lines: [line(), line({ accountId: byCode("1010") })] }))) == "lines: Line 2: choose an income account.");
check("…a quantity above 0 to three places, a price of 0 or more, a tax rate",
  (await err(api.createInvoice(input({ lines: [line({ quantity: 0 })] })))).message == "enter a quantity above 0, to at most three places."
  && (await err(api.createInvoice(input({ lines: [line({ quantity: 1.2345 })] })))).field == "lines"
  && (await err(api.createInvoice(input({ lines: [line({ price: -1 })] })))).message == "enter a price of 0 or more."
  && (await err(api.createInvoice(input({ lines: [line({ taxRateId: 99 })] })))).message == "choose a tax rate.");
check("…and a total above 0", await fieldOf(api.createInvoice(input({ lines: [line({ price: 0 })] }))) == "lines: The invoice adds up to nothing: give a line a price.");

// ---------- Issuing (I5, I6, I8) ----------
const before = (await api.contact(contact("Accra Wholesale"))).receivable.ageing.total;
const vatLines = (await api.taxRates()).find(r => r.id == VAT).usedOn;
let issued = await api.issueInvoice(draft.id);
check("issuing numbers it, the next from Books: INV-0012, past the voided INV-0011", issued.number == "INV-0012" && issued.entryId !== null && issued.issuedAt !== null && (await api.bookSettings()).nextInvoice == 13);
check("…it awaits payment, all of it owed, and the customer owes it", issued.status == "issued" && issued.owed == issued.total && (await api.contact(contact("Accra Wholesale"))).receivable.ageing.total == before + issued.total);
const entry = (await api.entry(issued.entryId)).entry;
check("…its entry, with the exempt line's income and the VAT", entry.reference == "INV-0012" && entry.lines.map(l => `${l.debit}/${l.credit}`).join() == "38000/0,0/2500,0/35000,0/500", entry.lines.map(l => `${l.debit}/${l.credit}`).join());
check("…its lines count against their tax rates", (await api.taxRates()).find(r => r.id == VAT).usedOn == vatLines);
check("an issued invoice isn't issued again, or deleted",
  (await err(api.issueInvoice(issued.id))).message == "INV-0012 has already been issued."
  && (await err(api.deleteInvoice(issued.id))).message == "INV-0012 has been issued, so it stays in the books.");
await api.createEntry({ date: "2026-11-02", reference: "INV-0013", description: "Payment from Accra Wholesale", lines: [{ accountId: byCode("1010"), memo: "", debit: 10000, credit: 0, contactId: null, dueDate: null }, { accountId: byCode("1100"), memo: "", debit: 0, credit: 10000, contactId: contact("Accra Wholesale"), dueDate: null }], rate: null });
issued = await api.invoice(issued.id);
check("a payment entered in Transactions settles the customer's oldest open invoice: part paid", issued.status == "partPaid" && issued.owed == issued.total - 10000, `${issued.status} ${issued.owed}`);
draft = await api.createInvoice(input());
issued = await api.issueInvoice(draft.id);
check("a number an entry already has is skipped: INV-0014", issued.number == "INV-0014", issued.number);
const books = await api.bookSettings();
await api.updateBooks({ ...books, nextInvoice: 50 });
issued = await api.issueInvoice((await api.createInvoice(input())).id);
check("the next number set in Books is used, and moves on", issued.number == "INV-0050" && (await api.bookSettings()).nextInvoice == 51);
await api.updateBooks({ ...(await api.bookSettings()), lockDate: "2026-10-31" });
draft = await api.createInvoice(input({ date: "2026-10-15", dueDate: "2026-11-14" }));
check("a draft dated in the locked period can be saved, but not issued (S7)", draft.status == "draft" && await fieldOf(api.issueInvoice(draft.id)) == "date: The books are locked up to 2026-10-31: date it later to issue it.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: null });
await api.deleteInvoice(draft.id);
check("a draft can be deleted", await api.invoice(draft.id) === null && (await err(api.updateInvoice(draft.id, input()))).message == "This invoice no longer exists.");

// ---------- Payments (I7) ----------
const kumasi = contact("Kumasi Traders");
const ageingOf = async name => (await api.ageing({ side: "Receivables", asAt: "2026-11-02" })).rows.find(row => row.name == name)?.ageing;
const pay = (id, extra = {}) => api.recordPayment(id, { date: "2026-11-02", amount: 100000, accountId: byCode("1010"), reference: " MoMo 4471 ", ...extra });
const nextReference = (await api.entrySetup()).reference;
check("a payment is refused on a draft or a voided invoice, and with a date before the invoice or nothing owed", (await err(pay(invoices[11].id))).message == "Issue the invoice before recording a payment on it." && (await err(pay(cancelled.id))).message == "INV-0011 is void." && await fieldOf(pay(october.id, { date: "2026-10-09" })) == "date: A payment can't be dated before its invoice." && (await err(pay(september.id))).message == "Nothing is owed on INV-0009.");
check("…with an amount of 0, or more than what's owed", await fieldOf(pay(october.id, { amount: 0 })) == "amount: Enter an amount above 0." && await fieldOf(pay(october.id, { amount: 1.5 })) == "amount: Enter an amount above 0." && await fieldOf(pay(october.id, { amount: 664981 })) == "amount: Only 6,649.80 is owed on INV-0010. A larger payment goes in Transactions, where it settles the customer's oldest invoices first.", await fieldOf(pay(october.id, { amount: 664981 })));
check("…into anything but a cash or bank account in cedis (I4)", await fieldOf(pay(october.id, { accountId: byCode("4000") })) == "accountId: Choose the cash or bank account it went into." && await fieldOf(pay(october.id, { accountId: byCode("1030") })) == "accountId: Payments on invoices go into GHS accounts." && await fieldOf(pay(october.id, { reference: "x".repeat(61) })) == "reference: Keep the reference to 60 characters.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: "2026-10-31" });
check("…in the locked period (S7)", await fieldOf(pay(october.id, { date: "2026-10-30" })) == "date: The books are locked up to 2026-10-31: date it later.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: null });
let paid = await pay(october.id);
const firstPayment = paid.payments[0];
check("a part payment on an overdue invoice: still overdue, what's left owed, the payment listed", paid.status == "overdue" && paid.owed == 564980 && paid.payments.length == 1 && firstPayment.amount == 100000 && firstPayment.reference == "MoMo 4471" && firstPayment.accountName == "GCB current account" && firstPayment.entryReference == nextReference, `${paid.status} ${paid.owed} ${JSON.stringify(firstPayment)}`);
const paymentEntry = await api.entry(firstPayment.entryId);
check("…its entry: the bank account against Accounts receivable, naming the customer; the next reference", paymentEntry.entry.description == "Payment from Kumasi Traders" && paymentEntry.entry.reference == nextReference && paymentEntry.lines.map(l => `${l.account.code} ${l.debit}/${l.credit} ${l.memo} ${l.contact?.name ?? ""}`.trim()).join(" | ") == "1010 100000/0 MoMo 4471 | 1100 0/100000 INV-0010 Kumasi Traders" && (await api.entrySetup()).reference != nextReference, paymentEntry.lines.map(l => `${l.account.code} ${l.debit}/${l.credit} ${l.memo}`).join(" | "));
check("…and ageing agrees: what's left of it, 1–30 days overdue", (await ageingOf("Kumasi Traders"))?.upTo30 == 564980 && (await ageingOf("Kumasi Traders"))?.total == 564980);
const later = await api.issueInvoice((await api.createInvoice(input({ contactId: kumasi, dueDate: "2026-11-16" }))).id);
paid = await pay(later.id, { amount: 50000 });
const octoberNow = await api.invoice(october.id);
check("a payment on an invoice settles that invoice first, not the customer's oldest", paid.owed == later.total - 50000 && paid.status == "partPaid" && octoberNow.owed == 564980 && (await ageingOf("Kumasi Traders"))?.upTo30 == 564980 && (await ageingOf("Kumasi Traders"))?.notDue == later.total - 50000, `${paid.owed} ${octoberNow.owed}`);
paid = await pay(october.id, { amount: 564980, reference: "" });
check("paying the rest: paid, two payments, oldest first", paid.status == "paid" && paid.owed == 0 && paid.payments.map(p => p.amount).join() == "100000,564980" && paid.payments[1].reference == "", paid.payments.map(p => p.amount).join());
const removed = paid.payments[1].entryId;
paid = await api.removePayment(removed);
check("removing a payment takes its entry out: owed again", paid.status == "overdue" && paid.owed == 564980 && paid.payments.length == 1 && await api.entry(removed) === null);
check("…only a payment's", (await err(api.removePayment(octoberNow.entryId))).message == "This payment no longer exists." && (await err(api.removePayment(9999))).message == "This payment no longer exists.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: "2026-11-02" });
check("…not in the locked period", (await err(api.removePayment(firstPayment.entryId))).message == "The books are locked up to 2026-11-02, so this entry can't be removed.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: null });

// ---------- Changing an issued invoice (I6) ----------
const tamale = contact("Tamale Stores");
let open = await api.issueInvoice((await api.createInvoice(input({ contactId: tamale }))).id);
const openEntry = (await api.entry(open.entryId)).entry;
let changed = await api.updateInvoice(open.id, input({ contactId: tamale, lines: [line({ quantity: 3 })] }));
check("an issued invoice with nothing paid can be edited: the same number and entry, the new figures", changed.number == open.number && changed.entryId == open.entryId && changed.total == 216000 && changed.owed == 216000 && changed.status == "issued" && changed.changedAt !== null && changed.changedBy !== null, JSON.stringify({ n: changed.number, t: changed.total }));
let rewritten = await api.entry(open.entryId);
check("…its entry rewritten: the reference and who recorded it kept, when it was changed", rewritten.entry.reference == open.number && rewritten.lines.map(l => `${l.account.code} ${l.debit}/${l.credit}`).join() == "1100 216000/0,4000 0/180000,2100 0/36000" && rewritten.entry.recordedAt == openEntry.recordedAt && rewritten.entry.changedAt !== null && JSON.stringify(rewritten.entry.source) == JSON.stringify(openEntry.source), rewritten.lines.map(l => `${l.account.code} ${l.debit}/${l.credit}`).join());
check("…and ageing follows", (await ageingOf("Tamale Stores"))?.notDue == 216000);
changed = await api.updateInvoice(open.id, input({ contactId: kumasi, dueDate: "2026-11-16", lines: [line({ quantity: 3 })] }));
rewritten = await api.entry(open.entryId);
check("…even to another customer: the receivable moves with it", rewritten.lines[0].contact.name == "Kumasi Traders" && rewritten.lines[0].dueDate == "2026-11-16" && !(await ageingOf("Tamale Stores"))?.total);
check("…checked as a draft is", await fieldOf(api.updateInvoice(open.id, input({ lines: [] }))) == "lines: An invoice needs a line.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: "2026-11-01" });
check("…not to a date in the locked period (S7)", await fieldOf(api.updateInvoice(open.id, input({ contactId: kumasi, date: "2026-10-30" }))) == "date: The books are locked up to 2026-11-01: date it later.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: "2026-11-02" });
check("…nor once it's in it", (await err(api.updateInvoice(open.id, input({ contactId: kumasi })))).message == `The books are locked up to 2026-11-02, so ${open.number} can't be changed.` && (await err(api.voidInvoice(open.id))).message == `The books are locked up to 2026-11-02, so ${open.number} can't be voided.`);
await api.updateBooks({ ...(await api.bookSettings()), lockDate: null });
const accraPart = (await api.invoices(filters({ search: "INV-0012" }))).rows[0];
check("once anything's paid on it — recorded on it, or settled from Transactions — it can't be edited or voided", (await err(api.updateInvoice(october.id, input({ contactId: kumasi })))).message == "Something's paid on INV-0010, so it can't be changed." && (await err(api.voidInvoice(october.id))).message == "Something's paid on INV-0010, so it can't be voided." && accraPart.status == "partPaid" && (await err(api.voidInvoice(accraPart.id))).message == "Something's paid on INV-0012, so it can't be voided.");
check("a draft isn't voided", (await err(api.voidInvoice(invoices[11].id))).message == "A draft isn't in the books: delete it instead.");
const kumasiBefore = (await ageingOf("Kumasi Traders")).total;
const voided = await api.voidInvoice(open.id);
check("voiding: void, its number kept, nothing owed, its entry out of the books", voided.status == "void" && voided.number == open.number && voided.owed == 0 && voided.entryId === null && voided.voidedAt !== null && await api.entry(open.entryId) === null && (await ageingOf("Kumasi Traders")).total == kumasiBefore - 216000);
check("…it stays, under Void", (await api.invoices(filters({ show: "void" }))).rows.map(i => i.number).join() == `${open.number},INV-0011`);
check("…and can't be changed, voided again, paid or deleted", (await err(api.updateInvoice(open.id, input()))).message == `${open.number} is void, so it can't be changed.` && (await err(api.voidInvoice(open.id))).message == `${open.number} is void, so it can't be voided.` && (await err(pay(open.id))).message == `${open.number} is void.` && (await err(api.deleteInvoice(open.id))).message == `${open.number} has been issued, so it stays in the books.`);
const after = await api.issueInvoice((await api.createInvoice(input())).id);
check("…its number isn't used again (I8)", after.number != open.number && Number(after.number.slice(4)) == Number(open.number.slice(4)) + 1, `${open.number} ${after.number}`);

// ---------- Credit notes (I1) ----------
const accra = contact("Accra Wholesale");
const rice = line({ quantity: 20, price: 45000 }), delivery = line({ description: "Delivery to Kumasi", accountId: byCode("4100"), quantity: 1, price: 35000 });
const credited = await api.issueInvoice((await api.createInvoice(input({ lines: [rice, delivery] }))).id);
const credit = (id, extra = {}) => api.createCreditNote(id, { date: "2026-11-02", reason: " 2 bags returned damaged ", lines: [{ line: 0, quantity: 2 }, { line: 1, quantity: 0 }], ...extra });
const vatUse = (await api.taxRates()).find(r => r.id == VAT).usedOn;
check("a credit note is made from an issued invoice: not a draft or a voided one", credited.total == 1122000 && (await err(credit(invoices[11].id))).message == "Issue the invoice before crediting it." && (await err(credit(cancelled.id))).message == "INV-0011 is void, so there's nothing to credit.");
check("…a date not before the invoice's, and a reason", await fieldOf(credit(credited.id, { date: "2026-11-01" })) == "date: A credit note can't be dated before its invoice." && await fieldOf(credit(credited.id, { reason: "  " })) == "reason: Say why it's credited." && await fieldOf(credit(credited.id, { reason: "x".repeat(201) })) == "reason: Keep the reason to 200 characters.");
check("…a line to credit, no more of it than it has, to three places", await fieldOf(credit(credited.id, { lines: [{ line: 0, quantity: 0 }] })) == "lines: Credit at least one line." && await fieldOf(credit(credited.id, { lines: [{ line: 0, quantity: 21 }] })) == "lines: Line 1: only 20 left to credit." && await fieldOf(credit(credited.id, { lines: [{ line: 0, quantity: 1.2345 }] })) == "lines: Line 1: enter a quantity of 0 or more, to at most three places." && await fieldOf(credit(credited.id, { lines: [{ line: 5, quantity: 1 }] })) == "lines: Credit the invoice's own lines.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: "2026-11-02" });
check("…not in the locked period (S7)", await fieldOf(credit(credited.id)) == "date: The books are locked up to 2026-11-02: date it later.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: null });
const accraBefore = (await ageingOf("Accra Wholesale")).total;
const first = await credit(credited.id);
check("issued at once: CN-0001, the lines credited at their price and tax, the reason tidied", first.number == "CN-0001" && first.status == "issued" && first.invoiceNumber == credited.number && first.contactName == "Accra Wholesale" && first.reason == "2 bags returned damaged" && first.net == 90000 && first.taxes.map(t => `${t.name} ${t.amount}`).join() == "VAT 20% 18000" && first.total == 108000 && first.lines.map(l => `${l.line} ${l.description} ${l.quantity} × ${l.price}`).join() == "0 Rice, 50 kg bags 2 × 45000" && (await api.bookSettings()).nextCreditNote == 2, JSON.stringify(first.lines));
const firstEntry = await api.entry(first.entryId);
check("…its entry: the invoice's reversed for those amounts, its reference its number", firstEntry.entry.reference == "CN-0001" && firstEntry.entry.description == "Credit note to Accra Wholesale" && firstEntry.lines.map(l => `${l.account.code} ${l.debit}/${l.credit} ${l.memo} ${l.contact?.name ?? ""}`.trim()).join(" | ") == `4000 90000/0 Rice, 50 kg bags | 2100 18000/0 VAT 20% | 1100 0/108000 ${credited.number} Accra Wholesale` && JSON.stringify(firstEntry.entry.source) == JSON.stringify({ kind: "credit", id: first.id, number: "CN-0001", invoiceId: credited.id, invoiceNumber: credited.number, on: "invoice" }), firstEntry.lines.map(l => `${l.account.code} ${l.debit}/${l.credit} ${l.memo}`).join(" | "));
check("…which changes only through the credit note", (await err(api.deleteEntry(first.entryId))).message == "Credit note CN-0001 made this entry: void it there.");
let creditedNow = await api.invoice(credited.id);
check("the invoice: less owed, the credit note listed, how much of each line is credited", creditedNow.owed == 1014000 && creditedNow.status == "partPaid" && creditedNow.credits.map(c => `${c.number} ${c.total}`).join() == "CN-0001 108000" && creditedNow.credited.join() == "2,0" && (await ageingOf("Accra Wholesale")).total == accraBefore - 108000, `${creditedNow.owed} ${creditedNow.credited}`);
check("…and it can no longer be edited or voided (I6)", (await err(api.updateInvoice(credited.id, input({ lines: [rice, delivery] })))).message == `${credited.number} has a credit note, so it can't be changed.` && (await err(api.voidInvoice(credited.id))).message == `${credited.number} has a credit note, so it can't be voided.`);
check("…its lines count against their tax rates", (await api.taxRates()).find(r => r.id == VAT).usedOn == vatUse + 1);
const rest = await credit(credited.id, { reason: "Order cancelled", lines: [{ line: 0, quantity: 18 }, { line: 1, quantity: 1 }] });
creditedNow = await api.invoice(credited.id);
check("crediting the rest: CN-0002, nothing owed, every line credited: Credited", rest.number == "CN-0002" && rest.total == 1014000 && creditedNow.owed == 0 && creditedNow.status == "credited" && creditedNow.credited.join() == "20,1" && await fieldOf(credit(credited.id, { lines: [{ line: 0, quantity: 1 }] })) == "lines: Line 1: it's all credited already.");
const septemberBefore = (await api.invoice(september.id)).owed;
const accraOpen = (await ageingOf("Accra Wholesale")).total;
const beyond = await api.createCreditNote(september.id, { date: "2026-11-02", reason: "Price agreed lower", lines: [{ line: 0, quantity: 0.5 }] });
check("a credit beyond what's owed (on a paid invoice) stays with the customer, settling their other charges", beyond.number == "CN-0003" && beyond.total == 412530 && septemberBefore == 0 && (await api.invoice(september.id)).owed == 0 && (await ageingOf("Accra Wholesale")).total == accraOpen - 412530 && (await api.invoice(accraPart.id)).owed == 0, `${beyond.total} ${(await ageingOf("Accra Wholesale")).total} ${accraOpen}`);
let page2 = await api.creditNotes({ show: "all", from: null, to: null, search: "", page: 1 });
check("the list: newest first, how many each shows", page2.rows.map(n => n.number).join() == "CN-0003,CN-0002,CN-0001" && JSON.stringify(page2.counts) == JSON.stringify({ all: 3, issued: 3, void: 0 }) && page2.recorded == 3 && (await api.creditNotes({ show: "all", from: null, to: null, search: credited.number.toLowerCase(), page: 1 })).total == 2 && (await api.creditNotes({ show: "all", from: null, to: null, search: "accra", page: 1 })).total == 3);
await api.updateBooks({ ...(await api.bookSettings()), lockDate: "2026-11-02" });
check("a credit note can't be voided in the locked period", (await err(api.voidCreditNote(first.id))).message == "The books are locked up to 2026-11-02, so CN-0001 can't be voided.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: null });
const voidedNote = await api.voidCreditNote(first.id);
creditedNow = await api.invoice(credited.id);
check("voiding one: void, its entry out, what it credited owed again", voidedNote.status == "void" && voidedNote.entryId === null && voidedNote.voidedAt !== null && await api.entry(first.entryId) === null && creditedNow.owed == 108000 && creditedNow.credits.map(c => c.number).join() == "CN-0002" && creditedNow.credited.join() == "18,1", `${creditedNow.owed} ${creditedNow.credited}`);
check("…not twice; it's listed under Void; its number isn't used again", (await err(api.voidCreditNote(first.id))).message == "CN-0001 is already void." && (await api.creditNotes({ show: "void", from: null, to: null, search: "", page: 1 })).rows.map(n => n.number).join() == "CN-0001" && (await credit(credited.id)).number == "CN-0004" && (await api.creditNote(first.id)).status == "void");
check("Books won't take a number a credit note has (I8)", await fieldOf(api.updateBooks({ ...(await api.bookSettings()), nextCreditNote: 2 })) == "nextCreditNote: CN-0002 is already a credit note's number." && (await api.bookSettings()).nextCreditNote == 5);

// ---------- Credited in full, where Record payment starts, and credit notes' VAT ----------
const december = async () => (await api.vatSummary({ period: "custom", from: "2026-12-01", to: "2026-12-31", compare: "none" })).rows.filter(row => row.code == "2100").map(row => `${row.collected[0]}/${row.paid[0]}/${row.net[0]}`).join();
const whole = await api.issueInvoice((await api.createInvoice(input({ date: "2026-12-01", dueDate: "2026-12-31" }))).id);
check("December: an invoice's VAT, collected", await december() == "24000/0/24000", await december());
await api.createCreditNote(whole.id, { date: "2026-12-02", reason: "All returned", lines: [{ line: 0, quantity: 2 }] });
const wholeNow = await api.invoice(whole.id);
check("an invoice credited in full is Credited, nothing owed (I1)", wholeNow.status == "credited" && wholeNow.owed == 0 && wholeNow.payments.length == 0, wholeNow.status);
const nothingOwed = await api.invoices({ show: "paid", from: "2026-12-01", to: null, search: "", page: 1 });
check("…listed under Paid, which counts it", nothingOwed.rows.map(row => `${row.number} ${row.status}`).join() == `${whole.number} credited` && nothingOwed.counts.paid == 1 && nothingOwed.counts.all == 1, JSON.stringify(nothingOwed.counts));
check("its credit note's VAT comes off what was collected, not onto what was paid; the net is as it was (P12)", await december() == "0/0/0", await december());
const mixed = await api.issueInvoice((await api.createInvoice(input({ date: "2026-12-03", dueDate: "2026-12-31" }))).id);
await api.recordPayment(mixed.id, { date: "2026-12-03", amount: 72000, accountId: byCode("1020"), reference: "" });
await api.createCreditNote(mixed.id, { date: "2026-12-03", reason: "One bag short", lines: [{ line: 0, quantity: 1 }] });
check("one paid in part and credited for the rest is Paid", (await api.invoice(mixed.id)).status == "paid" && (await api.invoice(mixed.id)).owed == 0 && await december() == "12000/0/12000", (await api.invoice(mixed.id)).status);
check("Record payment starts on the account the latest payment on an invoice went into (I7); none on a bill yet", await api.paymentAccount("invoice") == byCode("1020") && await api.paymentAccount("bill") === null);
const stock = await api.enterBill((await api.createBill({ contactId: contact("Tema Supplies"), number: "TS-9001", date: "2026-12-04", dueDate: "2026-12-31", pricesIncludeTax: false, lines: [{ description: "Rice, 50 kg bags", accountId: byCode("1200"), quantity: 1, price: 50000, taxRateId: VAT }], notes: "" })).id);
await api.recordPayment(stock.id, { date: "2026-12-04", amount: 30000, accountId: byCode("1000"), reference: "" });
check("…a bill's kept apart: paid from Cash on hand, the invoices' still MTN Mobile Money", await api.paymentAccount("bill") == byCode("1000") && await api.paymentAccount("invoice") == byCode("1020") && await december() == "12000/10000/2000", await december());
await api.createSupplierCreditNote(stock.id, { number: "TS-CN-9001", date: "2026-12-05", reason: "Returned", lines: [{ line: 0, quantity: 1 }] });
check("a supplier's credit note's VAT comes off what was paid; the bill is Credited", await december() == "12000/0/12000" && (await api.bill(stock.id)).status == "credited", await december());
await api.removePayment((await api.bill(stock.id)).payments[0].entryId);
check("removing the latest payment, the one before it is where it starts", await api.paymentAccount("bill") === null);

// ---------- Who ----------
await api.archiveContact(contact("Harbor Studio"));
check("an archived customer can't be invoiced", await fieldOf(api.createInvoice(input({ contactId: contact("Harbor Studio") }))) == "contactId: Harbor Studio is archived; restore them to invoice them.");
await api.signIn("viewer@mensah.test", "password");
check("a viewer reads invoices but can't make them, or record or remove payments", (await api.invoice(10))?.number == "INV-0010" && (await err(api.createInvoice(input()))).message == "Viewers can't change the books. The owner or an admin can give you another role." && (await err(pay(10))).message == "Viewers can't change the books. The owner or an admin can give you another role." && (await err(api.removePayment(firstPayment.entryId))).message == "Viewers can't change the books. The owner or an admin can give you another role." && (await err(api.voidInvoice(after.id))).message == "Viewers can't change the books. The owner or an admin can give you another role." && (await err(credit(credited.id))).message == "Viewers can't change the books. The owner or an admin can give you another role." && (await err(api.voidCreditNote(rest.id))).message == "Viewers can't change the books. The owner or an admin can give you another role.");
await api.signIn("ama@mensah.test", "password");
await workIn(2);
check("a new organization has no invoices", await api.invoice(1) === null);

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
