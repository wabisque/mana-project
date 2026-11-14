/*
 * One account's page, at /accounts/{id} (named "accounts.show"), inside
 * AppLayout (G9): its name, code and tags; its type, sub-type and currency;
 * its balance today (in the base currency too, for an account in another,
 * G7); its description; Edit, which opens its Edit page (G4); and the
 * entries that moved it, with the balance after each (AccountEntries, T8).
 * Archive (an account with entries) or Delete (one without) asks to confirm,
 * from here or from its Edit page (G5); a deleted account's page goes
 * back to the list, an archived one's stays, tagged, with Restore. The
 * system's own accounts offer neither. A viewer sees the account only (S11):
 * no Edit, Archive, Delete or Restore.
 * The account comes from the accounts store, so coming from the list shows it
 * at once, and a save on its Edit page shows here as soon as the store
 * reloads.
 * An id that isn't in the chart says so, with the way back.
 */
import { computed, defineComponent, ref, useRoute, useRouter } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import { CURRENCIES } from "@/api/stub";
import AccountEntries from "@/components/AccountEntries.mana";
import ArchiveAccountDialog from "@/components/ArchiveAccountDialog.mana";
import { ACCOUNT_TYPES } from "@/shared/accounts";
import { useAccounts } from "@/stores/accounts";
import { useSession } from "@/stores/session";
import { useToasts } from "@/stores/toasts";
import { money } from "@/utilities/format";

export default defineComponent({
  name: "Account",
  components: {
    AccountEntries,
    ArchiveAccountDialog,
  },
  setup() {
    const route = useRoute();
    const router = useRouter();
    const accountsStore = useAccounts();
    const sessionStore = useSession();
    const toastStore = useToasts();
    const { chart } = accountsStore;
    const retiring = ref(false);
    const restoring = ref(false);

    const account = computed(() => accountsStore.find(Number(route.params.id)));

    // "Asset · Cash and bank · Ghanaian cedi"
    const about = computed(() => {
      const current = account.value;

      if(!current)
        return "";

      const currency = CURRENCIES.find(({ code }) => code == current.currency)?.name ?? current.currency;

      return [ACCOUNT_TYPES[current.type].one, current.subType, currency].join(" · ");
    });

    const balance = computed(() => account.value ? money(account.value.balance, account.value.currency) : "");

    // The balance in the base currency, for an account in another.
    const baseBalance = computed(() => {
      const current = account.value;
      const base = chart.data?.currency;

      return current && base && current.currency != base ? money(current.baseBalance, base) : null;
    });

    // Archive for an account with entries, Delete for one without; neither for the system's own, or an archived one.
    const retireLabel = computed(() => {
      const current = account.value;

      if(!current || current.system || current.archived)
        return null;

      return current.hasEntries ? "Archive" : "Delete";
    });

    function deleted() {
      void router.push({ name: "accounts.index" });
    }

    async function restore(id: number) {
      restoring.value = true;

      try {
        await accountsStore.restore(id);
      } catch(error) {
        toastStore.error("Couldn't restore the account", error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        restoring.value = false;
      }
    }

    return {
      about,
      account,
      balance,
      baseBalance,
      chart,
      deleted,
      restore,
      restoring,
      retireLabel,
      retiring,
      sessionStore,
    };
  },
  template: /* HTML */ `
<RouterLink class="back" :to="{ name: 'accounts.index' }">← Accounts</RouterLink>

<div class="alert" role="alert" m-if="chart.error">
  We couldn't load this account.
  <button type="button" class="link-button" @click="chart.reload()">Try again</button>.
</div>

<div m-else-if="account">
  <div class="page-head">
    <div>
      <h1>
        {{ account.name }}
        <span class="tag" m-if="account.code">{{ account.code }}</span>
        <span class="tag" m-if="account.system">System</span>
        <span class="tag" m-if="account.archived">Archived</span>
      </h1>
      <p class="meta">{{ about }}</p>
    </div>
    <div class="spacer"></div>
    <Template m-if="sessionStore.canRecord">
      <RouterLink class="btn" :to="{ name: 'accounts.edit', params: { id: account.id } }">Edit</RouterLink>
      <button type="button" class="btn" m-if="retireLabel" @click="retiring = true">{{ retireLabel }}</button>
      <button type="button" class="btn" m-if="account.archived" :disabled="restoring" @click="restore(account.id)">{{ restoring ? "Restoring…" : "Restore" }}</button>
    </Template>
  </div>

  <div class="account-summary">
    <section class="card" aria-labelledby="balance-title">
      <div class="card-head"><h2 id="balance-title">Balance today</h2></div>
      <div class="balance">{{ balance }}</div>
      <span class="base" m-if="baseBalance">{{ baseBalance }}</span>
    </section>
    <section class="card" aria-labelledby="description-title">
      <div class="card-head"><h2 id="description-title">Description</h2></div>
      <p class="description" m-if="account.description">{{ account.description }}</p>
      <p class="description muted" m-else>None yet. <RouterLink :to="{ name: 'accounts.edit', params: { id: account.id } }" m-if="sessionStore.canRecord">Add one</RouterLink></p>
    </section>
  </div>

  <AccountEntries :account-id="account.id" />

  <ArchiveAccountDialog m-model="retiring" :account-id="account.id" @deleted="deleted()" />
</div>

<div class="card empty" m-else-if="chart.data">
  There's no account here. <RouterLink :to="{ name: 'accounts.index' }">See your accounts</RouterLink>
</div>

<div aria-busy="true" aria-label="Loading the account" m-else>
  <div class="page-head"><span class="skeleton" style="width: 40%; height: 28px"></span></div>
  <div class="account-summary">
    <div class="card"><span class="skeleton" style="width: 50%; height: 14px"></span><span class="skeleton" style="width: 70%; height: 28px; margin-top: 10px"></span></div>
    <div class="card"><span class="skeleton" style="width: 30%; height: 14px"></span><span class="skeleton" style="width: 90%; height: 14px; margin-top: 10px"></span></div>
  </div>
</div>
`,
});
