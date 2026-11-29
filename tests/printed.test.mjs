import { check } from "./support/check.mjs";
import { useDom } from "./support/dom.mjs";

useDom('<main id="app"></main>', { url: "http://ledger.test/" });

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const { stub } = await import("./support/stub.ts");
stub.delay = 0;
const api = await import("./support/stub.ts");
const { printedInvoice, printedCreditNote } = await import("@/shared/printed");
const err = promise => promise.then(() => null, error => error);
const ascii = data => Array.from(data, byte => String.fromCharCode(byte)).join("");

await api.signIn("ama@mensah.test", "password");
const accounts = (await api.accounts()).accounts;
const byCode = code => accounts.find(account => account.code == code).id;
const rates = await api.taxRates();
const VAT = rates.find(rate => rate.name == "VAT 20%").id;

// ---------- Mark as sent (I10) ----------
const october = await api.invoice(10);
check("the sample's issued invoices went out the day they were issued; the draft and the voided one didn't", october.sentAt == "2026-10-10T15:30:00Z" && october.sentBy == "Ama Mensah" && (await api.invoice(11)).sentAt === null && (await api.invoice(12)).sentAt === null && (await api.bill(32)).sentAt === null);
check("an invoice already sent isn't marked again; a draft or a voided one can't be", (await err(api.markSent(10))).message == "INV-0010 is already marked as sent." && (await err(api.markSent(12))).message == "Issue the invoice before marking it as sent." && (await err(api.markSent(11))).message == "INV-0011 is void." && (await err(api.markSent(32))).message == "This invoice no longer exists.");
let unsent = await api.markNotSent(10);
check("Mark as not sent clears it", unsent.sentAt === null && unsent.sentBy === null && (await err(api.markNotSent(10))).message == "INV-0010 isn't marked as sent.");
await api.updateBooks({ ...(await api.bookSettings()), lockDate: "2026-11-02" });
const sent = await api.markSent(10);
check("Mark as sent: today, and who — in the locked period too, as it doesn't touch the books", sent.sentAt !== null && sent.sentAt.slice(0, 4) == "2026" && sent.sentBy !== null && sent.owed == october.owed);
await api.updateBooks({ ...(await api.bookSettings()), lockDate: null });

// ---------- Who a document is from and to (I9) ----------
const parties = await api.documentParties(october.contactId);
check("from: the organization's name and what invoices show; to: the customer's", parties.currency == "GHS" && parties.from.name == "Mensah & Sons Trading" && parties.from.tin != "" && parties.from.vatNumber != "" && parties.from.address != "" && parties.to.name == "Kumasi Traders" && parties.to.address == "Adum, Kumasi" && parties.to.tin == "C0007654321" && parties.to.vatNumber == "", JSON.stringify(parties));

// ---------- The printed invoice ----------
await api.recordPayment(10, { date: "2026-11-02", amount: 100000, accountId: byCode("1010"), reference: "" });
await api.createCreditNote(10, { date: "2026-11-02", reason: "Short delivery", lines: [{ line: 0, quantity: 0.1 }] });
const paidPart = await api.invoice(10);
let printed = printedInvoice(paidPart, parties, rates);
check("an invoice printed: INVOICE, its number, who it's from and to", printed.title == "INVOICE" && printed.number == "INV-0010" && printed.from.slice(0, 3).join(" | ") == "Mensah & Sons Trading | 14 Liberation Road, Accra | GA-123-4567" && printed.from.some(l => l.startsWith("TIN ") && l.includes(" · VAT reg. ")) && printed.toHeading == "Bill to" && printed.to.join(" | ") == "Kumasi Traders | Adum, Kumasi | 032 555 0142 · orders@kumasitraders.test | TIN C0007654321", printed.to.join(" | "));
check("…the dates and what's due beside them, in GHS", printed.facts.map(f => `${f.label} ${f.value}`).join(" | ") == "Issued 10 Oct 2026 | Due 24 Oct 2026 | Amount due GHS 4,984.82" && printed.facts[2].strong, printed.facts.map(f => `${f.label} ${f.value}`).join(" | "));
check("…its lines", printed.lines.map(l => [l.description, l.quantity, l.price, l.tax, l.amount].join(" | ")).join() == "Wholesale order, October | 1 | 5,541.50 | VAT 20% | 5,541.50");
check("…what it adds up to, each payment and credit note, and what's due", printed.totals.map(t => `${t.label} ${t.value}`).join(" | ") == "Before tax 5,541.50 | VAT 20% 1,108.30 | Total GHS 6,649.80 | Paid 2 Nov 2026 −1,000.00 | Credit note CN-0001 −664.98 | Amount due GHS 4,984.82" && printed.totals.at(-1).kind == "due" && printed.totals[2].kind == "total", printed.totals.map(t => `${t.label} ${t.value}`).join(" | "));
check("…its notes and foot, and its file's name", printed.notes == october.notes && printed.foot == "Mensah & Sons Trading · INV-0010" && printed.fileName == "INV-0010.pdf");
const pooled = printedInvoice(await api.invoice(9), await api.documentParties(1), rates);
check("one paid by a payment recorded on it: paid, nothing due", pooled.totals.map(t => `${t.label} ${t.value}`).slice(-2).join(" | ") == "Paid 15 Oct 2026 −8,250.60 | Amount due GHS 0.00", pooled.totals.map(t => `${t.label} ${t.value}`).join(" | "));

// ---------- A credit note printed ----------
const note = (await api.creditNotes({ show: "all", from: null, to: null, search: "", page: 1 })).rows[0];
printed = printedCreditNote(note, parties, rates);
check("a credit note printed: CREDIT NOTE, what it credits and comes to, and why", printed.title == "CREDIT NOTE" && printed.number == "CN-0001" && printed.toHeading == "Credit to" && printed.facts.map(f => `${f.label} ${f.value}`).join(" | ") == "Date 2 Nov 2026 | Credits INV-0010 | Credit GHS 664.98" && printed.totals.map(t => `${t.label} ${t.value}`).join(" | ") == "Before tax 554.15 | VAT 20% 110.83 | Credit GHS 664.98" && printed.notes == "Reason: Short delivery" && printed.fileName == "CN-0001.pdf", printed.facts.map(f => `${f.label} ${f.value}`).join(" | "));

// ---------- Who ----------
await api.signIn("viewer@mensah.test", "password");
check("a viewer reads who a document's from and to, but can't mark it as sent", (await api.documentParties(4)).to.name == "Kumasi Traders" && (await err(api.markNotSent(10))).message == "Viewers can't change the books. The owner or an admin can give you another role.");

check("no errors", !errors.length, errors.join(" | "));
check("no warnings", !warnings.length, warnings.join(" | "));
