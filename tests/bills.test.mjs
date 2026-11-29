import { check } from "./support/check.mjs";
import { useDom } from "./support/dom.mjs";

useDom('<main id="app"></main>', { url: "http://ledger.test/" });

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
const VAT = rates.find(one => one.name == "VAT 20%").id;
const filters = (extra = {}) => ({ show: "all", from: null, to: null, search: "", page: 1, ...extra });
const tema = contact("Tema Supplies"), volta = contact("Volta Packaging");
const line = (extra = {}) => ({ description: "Rice, 50 kg bags", accountId: byCode("1200"), quantity: 10, price: 50000, taxRateId: VAT, ...extra });
const input = (extra = {}) => ({ contactId: tema, number: " TS-4471 ", date: "2026-11-02", dueDate: "2026-12-02", pricesIncludeTax: false, lines: [line()], notes: "", ...extra });
const payablesOf = async name => (await api.ageing({ side: "Payables", asAt: "2026-11-02" })).rows.find(row => row.name == name)?.ageing.total ?? 0;
const lines = detail => detail.lines.map(l => `${l.account.code} ${l.debit}/${l.credit} ${l.memo} ${l.contact?.name ?? ""} ${l.dueDate ?? ""}`.trim()).join(" | ");

// ---------- A bill (I1, I2, I8) ----------
check("bills are kept apart from invoices: the sample's 20 from Tema Supplies", (await api.bills(filters())).recorded == 20 && (await api.bills(filters())).rows.every(b => b.contactName == "Tema Supplies") && (await api.invoices(filters())).recorded == 12);
check("a bill is from a supplier (or someone who's both)", await fieldOf(api.createBill(input({ contactId: contact("Kumasi Traders") }))) == "contactId: Choose a supplier.");
check("…with the supplier's own number, at most 40 characters", await fieldOf(api.createBill(input({ number: "  " }))) == "number: Enter the supplier's number for the bill." && await fieldOf(api.createBill(input({ number: "x".repeat(41) }))) == "number: Keep the number to 40 characters.");
check("…its lines on expense or asset accounts, not income, cash or what customers owe", await fieldOf(api.createBill(input({ lines: [line({ accountId: byCode("4000") })] }))) == "lines: choose an expense or asset account." && await fieldOf(api.createBill(input({ lines: [line({ accountId: byCode("1010") })] }))) == "lines: choose an expense or asset account." && await fieldOf(api.createBill(input({ lines: [line({ accountId: byCode("1100") })] }))) == "lines: choose an expense or asset account.");
check("…checked as an invoice is, in a bill's words", await fieldOf(api.createBill(input({ lines: [] }))) == "lines: A bill needs a line." && await fieldOf(api.createBill(input({ date: "" }))) == "date: Enter the bill's date." && await fieldOf(api.createBill(input({ dueDate: "2026-11-01" }))) == "dueDate: Enter a due date on or after the bill's date.");
let draft = await api.createBill(input());
check("saved as a draft: a bill, the supplier's number tidied, not in the books", draft.kind == "bill" && draft.number == "TS-4471" && draft.status == "draft" && draft.entryId === null && draft.total == 600000 && draft.contactName == "Tema Supplies", JSON.stringify({ k: draft.kind, n: draft.number, t: draft.total }));
check("…a bill, not an invoice", (await api.bill(draft.id))?.number == "TS-4471" && await api.invoice(draft.id) === null && (await err(api.issueInvoice(draft.id))).message == "This invoice no longer exists." && (await err(api.enterBill(1))).message == "This bill no longer exists.");
check("…a supplier's number once per supplier; another supplier may use it", await fieldOf(api.createBill(input({ number: "ts-4471" }))) == "number: Tema Supplies' bill ts-4471 is already in." && (await api.createBill(input({ contactId: volta, number: "TS-4471", lines: [line({ description: "Sacks", accountId: byCode("6040") })] }))).number == "TS-4471");
draft = await api.updateBill(draft.id, input({ number: "TS-4472", lines: [line(), line({ description: "Delivery", accountId: byCode("6030"), quantity: 1, price: 20000 })] }));
check("a draft changes freely, its number too", draft.number == "TS-4472" && draft.total == 624000 && draft.lines.length == 2);
const temaBefore = await payablesOf("Tema Supplies");
const vatBefore = (await api.accounts()).accounts.find(a => a.code == "2100").balance;
let entered = await api.enterBill(draft.id);
check("Enter bill: in the books under the supplier's number, all of it owed", entered.status == "issued" && entered.number == "TS-4472" && entered.entryId !== null && entered.owed == 624000 && entered.issuedAt !== null);
const billEntry = await api.entry(entered.entryId);
check("…its entry: each line's account and the VAT against Accounts payable, naming the supplier with the due date", billEntry.entry.reference == "TS-4472" && billEntry.entry.description == "Bill from Tema Supplies" && lines(billEntry) == "2000 0/624000 TS-4472 Tema Supplies 2026-12-02 | 1200 500000/0 Rice, 50 kg bags | 6030 20000/0 Delivery | 2100 104000/0 VAT 20%" && JSON.stringify(billEntry.entry.source) == JSON.stringify({ kind: "bill", id: entered.id, number: "TS-4472" }), lines(billEntry));
check("…what's owed to the supplier goes up, and the VAT paid comes off VAT payable", await payablesOf("Tema Supplies") == temaBefore + 624000 && (await api.accounts()).accounts.find(a => a.code == "2100").balance == vatBefore - 104000);
check("…read-only in Transactions; not entered twice or deleted", (await err(api.deleteEntry(entered.entryId))).message == "Bill TS-4472 made this entry: change it there." && (await err(api.enterBill(entered.id))).message == "TS-4472 has already been entered." && (await err(api.deleteBill(entered.id))).message == "TS-4472 has been entered, so it stays in the books.");
check("…listed under Bills, with what's owed", (await api.bills(filters())).rows.slice(0, 3).map(b => `${b.number} ${b.contactName} ${b.status}`).join() == "TS-4471 Volta Packaging draft,TS-4472 Tema Supplies issued,TS-4320 Tema Supplies issued" && (await api.bills(filters())).owed == 1180100 + 624000 && (await api.bills(filters({ search: "volta" }))).total == 1);
check("Books' next invoice number isn't moved by suppliers' numbers", (await api.bookSettings()).nextInvoice == 12);

// ---------- Editing and voiding (I6) ----------
entered = await api.updateBill(entered.id, input({ number: "TS-4472", lines: [line({ quantity: 12 })] }));
check("while nothing's paid it can be edited: its entry rewritten", entered.total == 720000 && lines(await api.entry(entered.entryId)).startsWith("2000 0/720000 TS-4472 Tema Supplies 2026-12-02 | 1200 600000/0"));
const spare = await api.enterBill((await api.createBill(input({ number: "TS-4480" }))).id);
const spareVoided = await api.voidBill(spare.id);
check("…or voided: its entry out, its number kept", spareVoided.status == "void" && spareVoided.number == "TS-4480" && await api.entry(spare.entryId) === null && (await api.bills(filters({ show: "void" }))).total == 1);

// ---------- Payments (I7) ----------
const pay = (id, extra = {}) => api.recordPayment(id, { date: "2026-11-02", amount: 200000, accountId: byCode("1010"), reference: "Transfer 88", ...extra });
check("a payment on a bill: in a bill's words", await fieldOf(pay(entered.id, { accountId: byCode("6030") })) == "accountId: Choose the cash or bank account it was paid from." && await fieldOf(pay(entered.id, { accountId: byCode("1030") })) == "accountId: Payments on bills come from GHS accounts." && await fieldOf(pay(entered.id, { amount: 720001 })) == "amount: Only 7,200.00 is owed on TS-4472. A larger payment goes in Transactions, where it settles the supplier's oldest bills first." && (await err(pay((await api.bills(filters({ show: "draft" }))).rows[0].id))).message == "Enter the bill before recording a payment on it.");
const temaOwed = await payablesOf("Tema Supplies");
const paid = await pay(entered.id);
const paymentEntry = await api.entry(paid.payments[0].entryId);
check("recorded: Accounts payable debited, the bank credited, naming the supplier", paymentEntry.entry.description == "Payment to Tema Supplies" && lines(paymentEntry) == "1010 0/200000 Transfer 88 | 2000 200000/0 TS-4472 Tema Supplies" && JSON.stringify(paymentEntry.entry.source) == JSON.stringify({ kind: "payment", id: entered.id, number: "TS-4472", on: "bill" }), lines(paymentEntry));
check("…it settles this bill first, not the supplier's oldest", paid.owed == 520000 && paid.status == "partPaid" && paid.payments.map(p => `${p.amount} ${p.accountName} ${p.reference}`).join() == "200000 GCB current account Transfer 88" && await payablesOf("Tema Supplies") == temaOwed - 200000);
check("…and now it can't be edited or voided", (await err(api.updateBill(entered.id, input({ number: "TS-4472" })))).message == "Something's paid on TS-4472, so it can't be changed." && (await err(api.voidBill(entered.id))).message == "Something's paid on TS-4472, so it can't be voided." && (await err(api.deleteEntry(paymentEntry.entry.id))).message == "This is a payment on bill TS-4472: remove it there.");

// ---------- Suppliers' credit notes (I1) ----------
const credit = (extra = {}) => api.createSupplierCreditNote(entered.id, { number: "TS-CN-12", date: "2026-11-02", reason: "2 bags short", lines: [{ line: 0, quantity: 2 }], ...extra });
check("a supplier's credit note has their own number", await fieldOf(credit({ number: "" })) == "number: Enter the supplier's number for the credit note." && (await err(api.createCreditNote(entered.id, { date: "2026-11-02", reason: "x", lines: [{ line: 0, quantity: 1 }] }))).message == "This invoice no longer exists.");
const note = await credit();
check("…made from the bill at its prices and tax", note.kind == "bill" && note.number == "TS-CN-12" && note.invoiceNumber == "TS-4472" && note.contactName == "Tema Supplies" && note.total == 120000 && (await api.bookSettings()).nextCreditNote == 1, JSON.stringify({ n: note.number, t: note.total }));
const noteEntry = await api.entry(note.entryId);
check("…its entry the bill's reversed: Accounts payable debited", noteEntry.entry.description == "Credit note from Tema Supplies" && lines(noteEntry) == "1200 0/100000 Rice, 50 kg bags | 2100 0/20000 VAT 20% | 2000 120000/0 TS-4472 Tema Supplies" && noteEntry.entry.source.on == "bill", lines(noteEntry));
check("…less owed on the bill; once per supplier; listed apart from ours", (await api.bill(entered.id)).owed == 400000 && await fieldOf(credit({ number: "ts-cn-12", lines: [{ line: 0, quantity: 1 }] })) == "number: Tema Supplies' credit note ts-cn-12 is already in." && (await api.supplierCreditNotes(filters())).rows.map(n => n.number).join() == "TS-CN-12" && (await api.creditNotes(filters())).recorded == 0);

// ---------- Who ----------
await api.signIn("viewer@mensah.test", "password");
check("a viewer reads bills but can't make them", (await api.bill(entered.id))?.number == "TS-4472" && (await err(api.createBill(input({ number: "TS-9" })))).message == "Viewers can't change the books. The owner or an admin can give you another role.");
stub.failBills = true;
check("when the bills can't be loaded, it says so", (await err(api.bills(filters()))).message == "The bills couldn't be loaded.");
stub.failBills = false;

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
