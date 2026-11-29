import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/login" });

// Ledger's API, answered as hex-project answers it: signing in and its kin through the stub.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
const api = await import("./support/stub.ts");
const aged = (side, asAt = null) => api.ageing({ side, asAt });
const brackets = a => [a.notDue, a.upTo30, a.upTo60, a.upTo90, a.over90].join();

// ---------- The stub (P13) ----------
await api.signIn("ama@mensah.test", "password");
let report = await aged("Receivables");
check("aged receivables today: Kumasi Traders' October sale, 9 days overdue; totals agree with the account", report.rows.map(r => r.name).join() == "Kumasi Traders" && brackets(report.rows[0].ageing) == "0,664980,0,0,0" && report.totals.total == 664980 && report.balance == 664980 && report.asAt == "2026-11-02");
report = await aged("Payables");
check("aged payables today: Tema Supplies' October stock, not yet due", report.rows.map(r => r.name).join() == "Tema Supplies" && brackets(report.totals) == "1180100,0,0,0,0" && report.balance == report.totals.total);
report = await aged("Receivables", "2026-08-31");
check("as at an earlier day: only lines by then count, aged on that day", report.rows.map(r => r.name).join() == "Tamale Stores" && report.totals.total == report.balance && report.asAt == "2026-08-31");
check("before the books start: nothing recorded", !(await aged("Payables", "2025-12-31")).recorded);

const accounts = (await api.accounts()).accounts;
const id = code => accounts.find(a => a.code == code).id;
const osu = await api.createContact({ name: "Osu Mart", kind: "customer", email: "", phone: "", address: "", tin: "", terms: 30, notes: "" });
const line = (code, debit, credit, extra = {}) => ({ accountId: id(code), memo: "", debit, credit, contactId: null, dueDate: null, ...extra });
const entry = (date, lines) => api.createEntry({ date, reference: `AG-${date}`, description: "Test", lines, rate: null });
await entry("2026-06-01", [line("1100", 40000, 0, { contactId: osu.id, dueDate: "2026-07-01" }), line("4000", 0, 40000)]);
await entry("2026-08-20", [line("1100", 30000, 0, { contactId: osu.id, dueDate: "2026-08-25" }), line("4000", 0, 30000)]);
await entry("2026-09-25", [line("1100", 20000, 0, { contactId: osu.id, dueDate: "2026-10-01" }), line("4000", 0, 20000)]);
await entry("2026-10-28", [line("1100", 10000, 0, { contactId: osu.id, dueDate: "2026-11-27" }), line("4000", 0, 10000)]);
await entry("2026-10-30", [line("1010", 25000, 0), line("1100", 0, 25000, { contactId: osu.id })]);
report = await aged("Receivables");
const osuRow = report.rows.find(r => r.name == "Osu Mart");
check("a payment settles the oldest charge first; what's left by days overdue", brackets(osuRow.ageing) == "10000,0,20000,30000,15000" && osuRow.ageing.total == 75000, brackets(osuRow.ageing));
check("…in name order, totals still agreeing with the account", report.rows.map(r => r.name).join() == "Kumasi Traders,Osu Mart" && report.totals.total == report.balance && report.totals.over90 == 15000);

// ---------- The pages ----------
api.stub.start();
w.sessionStorage.removeItem("mana:session");
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
const { useSession } = await import("@/stores/session");
let sessionStore;
const Probe = { setup() { sessionStore = useSession(); return {}; }, template: `<i></i>` };
createApp({ components: { App, Probe }, template: `<div><App /><Probe /></div>` }).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = el => el?.textContent.replace(/\s+/g, " ").trim() ?? null;
const change = (el, value) => { el.value = value; el.dispatchEvent(new w.Event("change", { bubbles: true })); };
const go = async path => { await router.push(path); await settle(); };
const rows = () => [...root.querySelectorAll("table.ageing tbody tr")].map(tr => [...tr.children].map(td => text(td)).join(";"));

await sessionStore.signIn("ama@mensah.test", "password");
await go("/reports/aged-receivables");
check("aged receivables: under Reports, as at today, no Compare with or switches", text($("nav.nav a[aria-current='page']")) == "Aged receivables" && $("#report-as-at")?.value == "2026-11-02" && !$("#report-compare") && !$(".switches") && text($(".content h1")) == "Aged receivables");
check("…a row per customer, the brackets, the totals", [...root.querySelectorAll("table.ageing thead th")].map(text).join() == "Customer,Not yet due,1–30 days,31–60 days,61–90 days,Over 90 days,Total" && rows().join(" | ") == "Kumasi Traders;;6,649.80;;;;6,649.80 | Osu Mart;100.00;;200.00;300.00;150.00;750.00 | Totals;100.00;6,649.80;200.00;300.00;150.00;7,399.80", rows().join(" | "));
check("…agreeing with Accounts receivable; a name opens the contact", text($(".balanced")) == "✓ Agrees with Accounts receivable's balance on 2 Nov 2026." && /^\/contacts\/\d+$/.test($("table.ageing tbody a")?.getAttribute("href") ?? ""));
change($("#report-as-at"), "2026-08-31"); await settle();
check("as at another day, in the URL", w.location.search == "?as-at=2026-08-31" && rows()[0].startsWith("Osu Mart;") && rows().some(r => r.startsWith("Tamale Stores;")), rows().join(" | "));
await go("/reports/aged-payables");
check("aged payables: suppliers", text($(".content h1")) == "Aged payables" && [...root.querySelectorAll("table.ageing thead th")][0].textContent == "Supplier" && rows()[0] == "Tema Supplies;11,801.00;;;;;11,801.00" && text($(".balanced")) == "✓ Agrees with Accounts payable's balance on 2 Nov 2026.", rows().join(" | "));
change($("#report-as-at"), "2025-12-31"); await settle();
check("before the books start: nothing recorded", text($(".report .empty")) == "Nothing was recorded by 31 Dec 2025. Try a later day.");

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
