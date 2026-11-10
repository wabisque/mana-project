/*
 * An invoice or credit note as it prints (I9): the page's Print shows this
 * and nothing else, laid out as the PDF is — both made from the same printed
 * document (src/shared/printed.ts), so the two never disagree. Its title and
 * number, who it's from on the right; who it's to, with the facts beside
 * them; its lines; what they add up to, with what's paid and credited and
 * what's due; its notes. On screen it's hidden.
 * Every printed page is footed by the document's foot ("Mensah & Sons
 * Trading · INV-0010") and the page, as the PDF's are: the foot is the
 * `--print-foot` custom property the print stylesheet's page margin box
 * reads, set while this is on the page, as ExportMenu does for a report.
 *
 * Props: printed (the printed document).
 */
import { defineComponent, onUnmounted, watch } from "@ighx/mana";

import { isPrintedDocument } from "@/shared/printed";

export default defineComponent({
  name: "PrintedSheet",
  props: {
    printed: { type: Object, required: true, validator: isPrintedDocument },
  },
  setup(props) {
    watch(() => props.printed.foot, foot => document.documentElement.style.setProperty("--print-foot", JSON.stringify(foot)), { immediate: true });

    onUnmounted(() => document.documentElement.style.removeProperty("--print-foot"));

    return {};
  },
  template: /* HTML */ `
<article class="invoice-sheet">
  <header class="sheet-head">
    <div>
      <p class="sheet-title">{{ printed.title }}</p>
      <p class="sheet-number">{{ printed.number }}</p>
    </div>
    <div class="sheet-from">
      <p m-for="(line, index) in printed.from" :key="index" :class="{ strong: index == 0 }">{{ line }}</p>
    </div>
  </header>
  <div class="sheet-parties">
    <div class="sheet-to">
      <p class="sheet-heading">{{ printed.toHeading }}</p>
      <p m-for="(line, index) in printed.to" :key="index" :class="{ strong: index == 0 }">{{ line }}</p>
    </div>
    <dl class="sheet-facts">
      <div m-for="fact in printed.facts" :key="fact.label" :class="{ strong: fact.strong }"><dt>{{ fact.label }}</dt><dd>{{ fact.value }}</dd></div>
    </dl>
  </div>
  <table class="sheet-lines">
    <thead>
      <tr><th scope="col">Description</th><th scope="col" class="num">Qty</th><th scope="col" class="num">Price</th><th scope="col">Tax</th><th scope="col" class="num">Amount</th></tr>
    </thead>
    <tbody>
      <tr m-for="(line, index) in printed.lines" :key="index">
        <td>{{ line.description }}</td>
        <td class="num">{{ line.quantity }}</td>
        <td class="num">{{ line.price }}</td>
        <td>{{ line.tax }}</td>
        <td class="num">{{ line.amount }}</td>
      </tr>
    </tbody>
  </table>
  <table class="sheet-totals">
    <tbody>
      <tr m-for="(total, index) in printed.totals" :key="index" :class="total.kind"><th scope="row">{{ total.label }}</th><td class="num">{{ total.value }}</td></tr>
    </tbody>
  </table>
  <p class="sheet-notes" m-if="printed.notes">{{ printed.notes }}</p>
</article>
`,
});
