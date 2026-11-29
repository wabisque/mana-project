import { check } from "./support/check.mjs";
import { settle } from "./support/settle.mjs";
import { useDom } from "./support/dom.mjs";
import { useFakeApi } from "./support/api.mjs";

const w = useDom('<main id="app"></main>', { url: "http://ledger.test/transactions/new" });

// The books are the API's: answered by the fake, through the stub's logic.
useFakeApi();

const warnings = [], errors = []; console.warn = m => warnings.push(m); console.error = (m, e) => errors.push(`${m} ${e?.message ?? ""}`);

const wait = ms => new Promise(r => setTimeout(r, ms));
const { stub } = await import("./support/stub.ts");
stub.delay = 200;
const P = w.HTMLDialogElement.prototype;
P.showModal = function() { if(!this.isConnected) throw new Error("InvalidStateError: not connected"); this.setAttribute("open", ""); };
P.close = function() { if(!this.open) return; this.removeAttribute("open"); setTimeout(() => this.dispatchEvent(new w.Event("close"))); };
w.sessionStorage.setItem("mana:session", JSON.stringify({ _user: { email: "ama@mensah.test", name: "Ama Mensah", verified: true, pendingEmail: null, organizationId: 1, organizations: [{ id: 1, name: "Mensah & Sons Trading", currency: "GHS", role: "owner" }] }, _bannerHidden: false }));
const api = await import("./support/stub.ts");
const { parseAmount, amountText } = await import("@/utilities/format");
const { createApp, createEvents, createStores } = await import("@mana-js/mana");
const { default: App } = await import("@/App.mana");
const { default: router } = await import("@/router");
createApp(App).use(createStores()).use(createEvents()).use(router).mount("#app");
await router.isReady();
const root = document.getElementById("app");
const $ = s => root.querySelector(s);
const text = el => el?.textContent.replace(/\s+/g, " ").trim();
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true, cancelable: true }));
const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
const type = (el, value) => { el.value = value; el.dispatchEvent(new w.Event("input", { bubbles: true })); };
const blur = el => el.dispatchEvent(new w.FocusEvent("blur"));
const rows = () => [...root.querySelectorAll(".line:not(.head):not(.totals)")];
const cell = (row, part) => rows()[row].querySelector(part == "account" ? '[role="combobox"]' : `.l-${part} input`);
const pick = (row, search) => { const field = cell(row, "account"); type(field, search); key(field, "Enter"); };
const save = () => $('.form-foot button[type="submit"]');
const balance = () => text($(".balance-state"));
const go = async path => { await router.push(path); await settle(); };
const accounts = (await api.accounts()).accounts;
const byCode = code => accounts.find(a => a.code == code);

// Amounts as typed (T3)
check("amounts are read leniently, into minor units", parseAmount("1,250.50", "GHS") == 125050 && parseAmount(" 1 250.5 ", "GHS") == 125050 && parseAmount("8760", "GHS") == 876000 && parseAmount(".5", "GHS") === null);
check("…and refused when they aren't amounts above zero", [parseAmount("12a", "GHS"), parseAmount("-5", "GHS"), parseAmount("0", "GHS"), parseAmount("1.234", "GHS"), parseAmount("", "GHS")].every(v => v === null));
check("…and written out tidily", amountText(876000, "GHS") == "8,760.00" && amountText(50, "USD") == "0.50");

// New journal entry (T1, T2, T10)
await settle();
check("New journal entry: today's date, the next reference, no description, two empty lines", $("#entry-date")?.value == "2026-11-02" && $("#entry-reference").value == "JE-0236" && $("#entry-description").value == "" && rows().length == 2 && text($(".content h1")) == "New journal entry");
check("…Save off until it balances, which it says", save().disabled && balance() == "Enter the lines' debits and credits.");
check("…the way back and Cancel go to the list", $(".content a.back")?.getAttribute("href") == "/transactions" && [...root.querySelectorAll(".form-foot a.btn")].find(a => text(a) == "Cancel")?.getAttribute("href") == "/transactions");
pick(0, "inven"); type(cell(0, "debit"), "8760"); blur(cell(0, "debit"));
check("a line's account comes from the picker, and its amount is tidied on leaving", cell(0, "account").value == "1200 · Inventory" && cell(0, "debit").value == "8,760.00");
check("…the totals and the difference follow", balance() == "Out by GH₵ 8,760.00: debits are more than credits." && text($(".line.totals")) == "Totals GH₵ 8,760.00 GH₵ 0.00" && save().disabled);
pick(1, "gcb"); type(cell(1, "debit"), "100"); type(cell(1, "credit"), "8,700");
check("typing a credit clears the line's debit", cell(1, "debit").value == "" && cell(1, "credit").value == "8,700");
check("…and the difference changes side", balance() == "Out by GH₵ 60.00: debits are more than credits.");
type(cell(1, "credit"), "87x");
check("an amount that can't be read says so at once", text(rows()[1].querySelector(".line-error")) == "Enter an amount like 1,250.50." && cell(1, "credit").getAttribute("aria-invalid") == "true");
type(cell(1, "credit"), "8760");
check("balanced: it says so, and Save is on", balance() == "✓ Balanced: debits equal credits." && !save().disabled);
click($(".add-line"));
check("+ Add line adds an empty one; × is on once there are more than two", rows().length == 3 && !rows()[2].querySelector(".remove").disabled);
click(rows()[2].querySelector(".remove"));
check("× removes it; with two left, × is off", rows().length == 2 && rows().every(r => r.querySelector(".remove").disabled));
type($("#entry-date"), "2026-11-20");
check("a future date is allowed, with a note", text($("#entry-date-note")) == "This date is in the future." && !save().disabled);
type($("#entry-date"), "2025-12-31"); click(save()); await wait(5);
check("saving: a description is needed", text($("#entry-description-error")) == "Describe what the entry is for.");
check("…and no date before the books start", text($("#entry-date-error")) == "Entries can't be dated before your books start.");
type($("#entry-date"), "2026-11-02"); type($("#entry-description"), "Stock from Tema supplier"); type($("#entry-reference"), "JE-0001"); click(save()); await wait(5);
check("while it saves, the button says so", text(save()) == "Saving…" && save().disabled);
await settle();
check("a reference already used: the API's answer, on the field", text($("#entry-reference-error")) == "JE-0001 is already used by “Opening balances”." && w.location.pathname == "/transactions/new");
type($("#entry-reference"), "JE-0266"); type(rows()[0].querySelector(".l-memo input"), "Invoice TS-901"); click(save()); await settle();
check("saved: the entry's page opens, with what was entered", w.location.pathname == "/transactions/266" && text($(".content h1")) == "Stock from Tema supplier" && text($(".content .meta")) == "JE-0266 · 2 Nov 2026", w.location.pathname);
check("…recorded by whoever's signed in", text($(".history")).startsWith("Recorded by Ama Mensah on "));
const after = (await api.accounts()).accounts;
check("…and its amounts are on the accounts", after.find(a => a.code == "1200").balance - byCode("1200").balance == 876000 && byCode("1010").balance - after.find(a => a.code == "1010").balance == 876000);

// Edit
click([...root.querySelectorAll(".page-head a")].find(a => text(a) == "Edit")); await settle();
check("Edit: the form filled in, Save changes, and the way back to the entry", text($(".content h1")) == "Edit JE-0266" && $("#entry-description").value == "Stock from Tema supplier" && cell(0, "account").value == "1200 · Inventory" && cell(0, "debit").value == "8,760.00" && cell(1, "credit").value == "8,760.00" && rows()[0].querySelector(".l-memo input").value == "Invoice TS-901" && text(save()) == "Save changes" && $(".content a.back").getAttribute("href") == "/transactions/266");
type($("#entry-description"), "Stock and delivery from Tema supplier"); click(save()); await settle();
check("…saving changes it, and its history says who changed it", w.location.pathname == "/transactions/266" && text($(".content h1")) == "Stock and delivery from Tema supplier" && text($(".history")).includes("Last changed by Ama Mensah on "));

// A line in another currency (T4)
await go("/transactions/new");
pick(0, "ecobank"); type(cell(0, "debit"), "100");
check("a line on the dollar account brings in the rate, the last one used", $("#entry-rate")?.value == "12" && text($(".rate")).startsWith("Rate 1 USD ="));
check("…and shows the line's cedis", text(rows()[0].querySelector(".converted")) == "= GH₵ 1,200.00" && text($(".line.totals")).startsWith("Totals GH₵ 1,200.00"));
pick(1, "service"); type(cell(1, "credit"), "1200");
check("…and it balances in cedis", balance() == "✓ Balanced: debits equal credits.");
type($("#entry-rate"), "12.5");
check("a different rate changes it", balance() == "Out by GH₵ 50.00: debits are more than credits.");
type($("#entry-rate"), ""); 
check("…no rate: it can't tell", balance() == "Enter the rate for USD to see whether it balances." && save().disabled);
type($("#entry-rate"), "12"); type($("#entry-description"), "Payment from Harbor Studio"); click(save()); await settle();
check("saved with its rate", /^\/transactions\/\d+$/.test(w.location.pathname) && text($(".card-head .muted")) == "1 USD = GH₵ 12.00");

// A line without an account
await go("/transactions/new");
pick(0, "rent"); type(cell(0, "debit"), "100"); type(cell(1, "credit"), "100"); type($("#entry-description"), "Test"); click(save()); await wait(5);
check("a line with an amount but no account: said on the line", text(rows()[1].querySelector(".line-error")) == "Choose an account." && w.location.pathname == "/transactions/new");

// What the API refuses
const refusal = async promise => { try { await promise; return null; } catch(error) { return `${error.field}: ${error.message}`; } };
const line = (code, debit, credit) => ({ accountId: (accounts.find(a => a.code == code) ?? { id: 0 }).id, memo: "", debit, credit });
const input = lines => ({ date: "2026-11-02", reference: "JE-9001", description: "Test", lines, rate: null });
check("the API refuses an entry that doesn't balance", await refusal(api.createEntry(input([line("6000", 1000, 0), line("1010", 0, 900)]))) == "balance: Debits and credits differ by 1.00.");
check("…a line on an archived account", (await refusal(api.createEntry(input([line("1520", 1000, 0), line("1010", 0, 1000)])))) == "lines: Delivery van (sold) is archived; restore it to record on it.");
check("…a line that's both a debit and a credit", await refusal(api.createEntry(input([line("6000", 1000, 5), line("1010", 0, 995)]))) == "lines: Each line needs a debit or a credit.");
check("…fewer than two lines", await refusal(api.createEntry(input([line("6000", 1000, 0)]))) == "lines: An entry needs at least two lines.");
const euro = await api.createAccount({ type: "asset", subType: "Cash and bank", name: "Euro float", code: null, currency: "EUR", description: "" });
check("…lines in two other currencies", await refusal(api.createEntry({ ...input([line("1030", 100, 0), { accountId: euro.id, memo: "", debit: 0, credit: 100 }]), rate: 12 })) == "lines: An entry can have lines in one other currency at most.");
check("…a line in another currency without a rate", await refusal(api.createEntry(input([line("1030", 100, 0), line("4100", 0, 1200)]))) == "rate: Enter the rate for USD.");

// Unsaved changes (S4): leaving the form with what was typed asks first
const dialog = () => root.querySelector('dialog[aria-labelledby="confirm-title"]');
const answer = label => click([...dialog().querySelectorAll("button")].find(b => b.textContent.trim() == label));
void router.push("/transactions/9999/edit"); await settle();
check("leaving with unsaved changes asks first", dialog()?.open && text(dialog().querySelector("#confirm-title")) == "Leave without saving?");
answer("Stay"); await settle();
check("…Stay keeps the form as it was", w.location.pathname == "/transactions/new" && $("#entry-description").value == "Test");

// Missing, and failing
void router.push("/transactions/9999/edit"); await settle(); answer("Leave"); await settle();
check("editing an id that isn't an entry says so", text($(".content .card.empty")) == "There's no entry here. See your entries" && !$("#entry-date"));

check("no warnings or errors", !warnings.length && !errors.length, [...warnings, ...errors].join(" | "));
