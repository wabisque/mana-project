/*
 * Settings › Tax rates (I3): /settings/tax-rates ("settings.tax-rates"), for
 * the organization's owner and admins (its route middleware, S11).
 *
 * Every rate, in the order it was added: its name (marked Default, or
 * Archived), its percentage, the Tax account its tax goes to, and how many
 * invoice and bill lines use it. New tax rate and each rate's Edit open the
 * dialog (TaxRateDialog). A rate lines use can be archived (hidden from new
 * lines, kept on the old ones) and restored; one none use, deleted. The
 * default is neither, until another rate takes over. Each is confirmed
 * first; a refusal shows as a toast (A4).
 * The rates come from their store, which loads for the organization you're
 * in; the accounts store names their accounts.
 */
import { computed, defineComponent, ref } from "@ighx/mana";

import ApiError from "@/api/ApiError";
import TaxRateDialog from "@/components/TaxRateDialog.mana";
import { useAccounts } from "@/stores/accounts";
import { useConfirm } from "@/stores/confirm";
import { useTaxRates } from "@/stores/taxRates";
import { useToasts } from "@/stores/toasts";
import { ratePercent } from "@/utilities/format";

interface TaxRateRow {
  id: number;
  name: string;
  isDefault: boolean;
  archived: boolean;
  percent: string;
  account: string;
  used: string;
  canArchive: boolean;
  canDelete: boolean;
}

export default defineComponent({
  name: "SettingsTaxRates",
  components: {
    TaxRateDialog,
  },
  setup() {
    const accountsStore = useAccounts();
    const confirmStore = useConfirm();
    const taxRatesStore = useTaxRates();
    const toastStore = useToasts();
    const { list } = taxRatesStore;

    const dialogOpen = ref(false);
    const editingId = ref<number | null>(null);
    const busy = ref(false);

    const rows = computed((): TaxRateRow[] => (list.data ?? []).map(rate => {
      const account = accountsStore.find(rate.accountId);

      return {
        id: rate.id,
        name: rate.name,
        isDefault: rate.isDefault,
        archived: rate.archived,
        percent: ratePercent(rate.rate),
        account: account ? `${account.code} ${account.name}` : "—",
        used: rate.usedOn ? `${rate.usedOn} ${rate.usedOn == 1 ? "line" : "lines"}` : "None yet",
        canArchive: !rate.isDefault && rate.usedOn > 0,
        canDelete: !rate.isDefault && rate.usedOn == 0,
      };
    }));

    function open(id: number | null) {
      editingId.value = id;
      dialogOpen.value = true;
    }

    async function change(work: () => Promise<unknown>, title: string) {
      busy.value = true;

      try {
        await work();
      } catch(error) {
        toastStore.error(title, error instanceof ApiError ? error.message : "Something went wrong. Try again.");
      } finally {
        busy.value = false;
      }
    }

    async function archive(row: TaxRateRow) {
      const yes = await confirmStore.ask({ title: `Archive ${row.name}?`, text: "New lines can't choose it. Lines that use it keep it, and you can restore it here.", confirm: "Archive" });

      if(yes)
        await change(() => taxRatesStore.archive(row.id), "Couldn't archive the rate");
    }

    async function restore(row: TaxRateRow) {
      await change(() => taxRatesStore.restore(row.id), "Couldn't restore the rate");
    }

    async function remove(row: TaxRateRow) {
      const yes = await confirmStore.ask({ title: `Delete ${row.name}?`, text: "No line uses it, so it'll be removed for good.", confirm: "Delete", danger: true });

      if(yes)
        await change(() => taxRatesStore.remove(row.id), "Couldn't delete the rate");
    }

    return {
      archive,
      busy,
      dialogOpen,
      editingId,
      list,
      open,
      remove,
      restore,
      rows,
    };
  },
  template: /* HTML */ `
<div class="page-head">
  <h1>Tax rates</h1>
  <div class="spacer"></div>
  <button type="button" class="btn primary" @click="open(null)">New tax rate</button>
</div>

<div class="alert" role="alert" m-if="list.error">
  We couldn't load the tax rates.
  <button type="button" class="link-button" @click="list.reload()">Try again</button>.
</div>

<div class="card" aria-busy="true" aria-label="Loading the tax rates" m-else-if="!list.data">
  <span class="skeleton" style="width:60%;height:14px"></span>
  <span class="skeleton" style="width:100%;height:120px;margin-top:12px"></span>
</div>

<section class="card" aria-labelledby="tax-rates-title" :aria-busy="busy" m-else>
  <div class="card-head"><h2 id="tax-rates-title">Rates</h2><span class="muted">{{ rows.length }}</span></div>
  <p class="card-text">Each line of an invoice or bill picks one. Its tax goes to the rate's account, so the VAT summary shows it.</p>
  <div class="table-wrap">
    <table class="tax-rates">
      <thead>
        <tr><th scope="col">Name</th><th scope="col" class="num">Rate</th><th scope="col">Account</th><th scope="col" class="num">Used on</th><th scope="col" aria-label="Actions"></th></tr>
      </thead>
      <tbody>
        <tr m-for="row in rows" :key="row.id" :class="{ archived: row.archived }">
          <td>{{ row.name }}<span class="tag" m-if="row.isDefault">Default</span><span class="tag" m-if="row.archived">Archived</span></td>
          <td class="num">{{ row.percent }}</td>
          <td>{{ row.account }}</td>
          <td class="num">{{ row.used }}</td>
          <td class="actions">
            <button type="button" class="link-button" @click="open(row.id)">Edit</button>
            <button type="button" class="link-button" :disabled="busy" m-if="row.archived" @click="restore(row)">Restore</button>
            <button type="button" class="link-button" :disabled="busy" m-else-if="row.canArchive" @click="archive(row)">Archive</button>
            <button type="button" class="link-button" :disabled="busy" m-else-if="row.canDelete" @click="remove(row)">Delete</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <p class="hint table-note">A rate that lines use keeps its percentage, since issued invoices keep the rate they were issued at: add a new one instead. The default can't be archived or deleted until another rate is the default.</p>
</section>

<TaxRateDialog m-model="dialogOpen" :rate-id="editingId" />
`,
});
