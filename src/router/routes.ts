/*
 * Ledger's pages (C5), with Laravel-style routes. Each has a name, which
 * links and redirects use instead of its path (router.url("login"),
 * { name: "dashboard" }), following Laravel's own names for the auth pages.
 * Who may see a page is its middleware, registered in ./index.ts:
 *   auth    only a signed-in user (anyone else goes to the sign-in page,
 *           with the way back in ?redirect)
 *   organization
 *           only someone who works in an organization (S12): anyone in none
 *           goes to the page for it, /no-organization
 *   without-organization
 *           only someone in none (that page): anyone else goes to the dashboard
 *   guest   only someone signed out (a signed-in user goes to the dashboard)
 *   role    only the roles it lists (S11): `role:owner,admin`; anyone else
 *           is told they don't have access. The pages that record or change
 *           the books are for every role but viewer.
 *   redirect
 *           a way into another page, as Laravel's Route::redirect():
 *           `redirect:settings.profile`
 * Pages with neither (the legal ones, confirming an email, an invitation) are open to anyone.
 * The signed-in pages are children of AppLayout (C11): it stays while they
 * change, shows them through its nested <RouterView> beside the sidebar, and
 * its middleware runs for them all. Settings is a page per section (S1), and
 * Reports a page per report (P2); /settings and /reports only redirect, to
 * their first, as /sales does to its invoices and /purchases to its bills
 * (I11).
 * Each page is loaded when it's first visited (C13), so the first download
 * stays small; AppLayout, which frames every signed-in page, comes with the
 * app.
 */
import AppLayoutComponent from "@/components/AppLayout.mana";
import SignInView from "@/views/SignIn.mana";

export default [
  {
    path: "/",
    component: AppLayoutComponent,
    middleware: ["auth", "organization"],
    children: [
      {
        path: "",
        name: "dashboard",
        component: () => import("@/views/Dashboard.mana"),
      },
      {
        path: "accounts",
        name: "accounts.index",
        component: () => import("@/views/Accounts.mana"),
      },
      {
        path: "accounts/new",
        name: "accounts.create",
        component: () => import("@/views/AccountForm.mana"),
        middleware: "role:owner,admin,accountant",
      },
      {
        path: "accounts/{id}/edit",
        name: "accounts.edit",
        where: { id: "\\d+" },
        component: () => import("@/views/AccountForm.mana"),
        middleware: "role:owner,admin,accountant",
      },
      {
        path: "accounts/{id}",
        name: "accounts.show",
        where: { id: "\\d+" },
        component: () => import("@/views/Account.mana"),
      },
      {
        path: "transactions",
        name: "transactions.index",
        component: () => import("@/views/Transactions.mana"),
      },
      {
        path: "transactions/new",
        name: "transactions.create",
        component: () => import("@/views/EntryForm.mana"),
        middleware: "role:owner,admin,accountant",
      },
      {
        path: "transactions/opening",
        name: "transactions.opening",
        component: () => import("@/views/OpeningBalances.mana"),
        middleware: "role:owner,admin,accountant",
      },
      {
        path: "transactions/{id}/edit",
        name: "transactions.edit",
        where: { id: "\\d+" },
        component: () => import("@/views/EntryForm.mana"),
        middleware: "role:owner,admin,accountant",
      },
      {
        path: "transactions/{id}",
        name: "transactions.show",
        where: { id: "\\d+" },
        component: () => import("@/views/Entry.mana"),
      },
      {
        path: "contacts",
        name: "contacts.index",
        component: () => import("@/views/Contacts.mana"),
      },
      {
        path: "contacts/new",
        name: "contacts.create",
        component: () => import("@/views/ContactForm.mana"),
        middleware: "role:owner,admin,accountant",
      },
      {
        path: "contacts/{id}/edit",
        name: "contacts.edit",
        where: { id: "\\d+" },
        component: () => import("@/views/ContactForm.mana"),
        middleware: "role:owner,admin,accountant",
      },
      {
        path: "contacts/{id}",
        name: "contacts.show",
        where: { id: "\\d+" },
        component: () => import("@/views/Contact.mana"),
      },
      {
        path: "organizations/new",
        name: "organizations.create",
        component: () => import("@/views/OrganizationForm.mana"),
      },
      {
        path: "reports",
        name: "reports",
        component: () => import("@/views/Section.mana"),
        middleware: "redirect:reports.profit-and-loss",
      },
      {
        path: "reports/profit-and-loss",
        name: "reports.profit-and-loss",
        component: () => import("@/views/ProfitAndLoss.mana"),
      },
      {
        path: "reports/balance-sheet",
        name: "reports.balance-sheet",
        component: () => import("@/views/BalanceSheet.mana"),
      },
      {
        path: "reports/trial-balance",
        name: "reports.trial-balance",
        component: () => import("@/views/TrialBalance.mana"),
      },
      {
        path: "reports/general-ledger",
        name: "reports.general-ledger",
        component: () => import("@/views/GeneralLedger.mana"),
      },
      {
        path: "reports/cash-flow",
        name: "reports.cash-flow",
        component: () => import("@/views/CashFlow.mana"),
      },
      {
        path: "reports/vat",
        name: "reports.vat",
        component: () => import("@/views/VatSummary.mana"),
      },
      {
        path: "reports/aged-receivables",
        name: "reports.aged-receivables",
        component: () => import("@/views/Ageing.mana"),
        meta: { side: "Receivables" },
      },
      {
        path: "reports/aged-payables",
        name: "reports.aged-payables",
        component: () => import("@/views/Ageing.mana"),
        meta: { side: "Payables" },
      },
      {
        path: "sales",
        name: "sales",
        component: () => import("@/views/Section.mana"),
        middleware: "redirect:sales.invoices.index",
      },
      {
        path: "sales/invoices",
        name: "sales.invoices.index",
        component: () => import("@/views/Invoices.mana"),
      },
      {
        path: "sales/invoices/new",
        name: "sales.invoices.create",
        component: () => import("@/views/InvoiceForm.mana"),
        middleware: "role:owner,admin,accountant",
      },
      {
        path: "sales/invoices/{id}/edit",
        name: "sales.invoices.edit",
        where: { id: "\\d+" },
        component: () => import("@/views/InvoiceForm.mana"),
        middleware: "role:owner,admin,accountant",
      },
      {
        path: "sales/invoices/{id}/credit",
        name: "sales.invoices.credit",
        where: { id: "\\d+" },
        component: () => import("@/views/CreditNoteForm.mana"),
        middleware: "role:owner,admin,accountant",
      },
      {
        path: "sales/invoices/{id}",
        name: "sales.invoices.show",
        where: { id: "\\d+" },
        component: () => import("@/views/Invoice.mana"),
      },
      {
        path: "sales/credit-notes",
        name: "sales.credit-notes.index",
        component: () => import("@/views/CreditNotes.mana"),
      },
      {
        path: "sales/credit-notes/{id}",
        name: "sales.credit-notes.show",
        where: { id: "\\d+" },
        component: () => import("@/views/CreditNote.mana"),
      },
      // Purchases (I11): the same pages for bills and suppliers' credit notes, the route's meta saying so.
      {
        path: "purchases",
        name: "purchases",
        component: () => import("@/views/Section.mana"),
        middleware: "redirect:purchases.bills.index",
      },
      {
        path: "purchases/bills",
        name: "purchases.bills.index",
        component: () => import("@/views/Invoices.mana"),
        meta: { kind: "bill" },
      },
      {
        path: "purchases/bills/new",
        name: "purchases.bills.create",
        component: () => import("@/views/InvoiceForm.mana"),
        middleware: "role:owner,admin,accountant",
        meta: { kind: "bill" },
      },
      {
        path: "purchases/bills/{id}/edit",
        name: "purchases.bills.edit",
        where: { id: "\\d+" },
        component: () => import("@/views/InvoiceForm.mana"),
        middleware: "role:owner,admin,accountant",
        meta: { kind: "bill" },
      },
      {
        path: "purchases/bills/{id}/credit",
        name: "purchases.bills.credit",
        where: { id: "\\d+" },
        component: () => import("@/views/CreditNoteForm.mana"),
        middleware: "role:owner,admin,accountant",
        meta: { kind: "bill" },
      },
      {
        path: "purchases/bills/{id}",
        name: "purchases.bills.show",
        where: { id: "\\d+" },
        component: () => import("@/views/Invoice.mana"),
        meta: { kind: "bill" },
      },
      {
        path: "purchases/credit-notes",
        name: "purchases.credit-notes.index",
        component: () => import("@/views/CreditNotes.mana"),
        meta: { kind: "bill" },
      },
      {
        path: "purchases/credit-notes/{id}",
        name: "purchases.credit-notes.show",
        where: { id: "\\d+" },
        component: () => import("@/views/CreditNote.mana"),
        meta: { kind: "bill" },
      },
      {
        path: "notifications",
        name: "notifications",
        component: () => import("@/views/Notifications.mana"),
      },
      {
        path: "settings",
        name: "settings",
        component: () => import("@/views/Section.mana"),
        middleware: "redirect:settings.profile",
      },
      {
        path: "settings/profile",
        name: "settings.profile",
        component: () => import("@/views/SettingsProfile.mana"),
      },
      {
        path: "settings/organization",
        name: "settings.organization",
        component: () => import("@/views/SettingsOrganization.mana"),
        middleware: "role:owner,admin",
      },
      {
        path: "settings/books",
        name: "settings.books",
        component: () => import("@/views/SettingsBooks.mana"),
        middleware: "role:owner,admin",
      },
      {
        path: "settings/tax-rates",
        name: "settings.tax-rates",
        component: () => import("@/views/SettingsTaxRates.mana"),
        middleware: "role:owner,admin",
      },
      {
        path: "settings/members",
        name: "settings.members",
        component: () => import("@/views/SettingsMembers.mana"),
        middleware: "role:owner,admin",
      },
      {
        path: "settings/members/invite",
        name: "settings.members.invite",
        component: () => import("@/views/SettingsInvite.mana"),
        middleware: "role:owner,admin",
      },
      {
        path: "forbidden",
        name: "forbidden",
        component: () => import("@/views/Forbidden.mana"),
      },
    ],
  },
  {
    path: "/no-organization",
    name: "organizations.none",
    component: () => import("@/views/NoOrganization.mana"),
    middleware: ["auth", "without-organization"],
  },
  {
    path: "/login",
    name: "login",
    component: SignInView,
    middleware: "guest",
  },
  {
    path: "/register",
    name: "register",
    component: () => import("@/views/Register.mana"),
    middleware: "guest",
  },
  {
    path: "/forgot-password",
    name: "password.request",
    component: () => import("@/views/ForgotPassword.mana"),
    middleware: "guest",
  },
  {
    path: "/reset-password",
    name: "password.reset",
    component: () => import("@/views/ResetPassword.mana"),
    middleware: "guest",
  },
  {
    path: "/invite",
    name: "invitation",
    component: () => import("@/views/Invite.mana"),
  },
  {
    path: "/verify-email",
    name: "verification.verify",
    component: () => import("@/views/VerifyEmail.mana"),
  },
  {
    path: "/terms",
    name: "terms",
    component: () => import("@/views/Legal.mana"),
    meta: { title: "Terms of Service" },
  },
  {
    path: "/privacy",
    name: "privacy",
    component: () => import("@/views/Legal.mana"),
    meta: { title: "Privacy Policy" },
  },
];
