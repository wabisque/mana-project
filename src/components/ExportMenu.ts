/*
 * A report's Export menu (P7, P8): Print, which prints the page as the print
 * stylesheet shows it — just the report, headed by the organization, the
 * report and what it covers, and footed on every page by who printed it and
 * when, and the page (the browser's own Save as PDF works from it too); and
 * the report's sheet (src/exports/sheet.ts) as a file: CSV, Excel (.xlsx) or
 * PDF, the last two written by Ledger itself (src/exports/xlsx.ts,
 * src/exports/pdf.ts).
 * The printed foot is a page margin box (`@page { @bottom-left }`) whose
 * text is the `--print-foot` custom property, which this sets on the page
 * while it's showing — so printing from the browser's own menu has it too.
 *
 * It follows the ARIA menu button pattern, as the organization switcher
 * does: the button says it has a menu and whether it's open; opening it
 * focuses the first item (the up arrow, the last); the arrow keys, Home and
 * End move; Escape closes it back to the button; Tab or a click elsewhere
 * closes it.
 *
 * Props: sheet (the report as it leaves), off (nothing to export yet).
 */
import { computed, defineComponent, onUnmounted, ref, useTemplateRef, watch } from "@ighx/mana";

import { csvOf } from "@/exports/csv";
import { pdfOf } from "@/exports/pdf";
import { download, isReportSheet } from "@/exports/sheet";
import { xlsxOf } from "@/exports/xlsx";
import { useSession } from "@/stores/session";
import { fullDate } from "@/utilities/format";

export default defineComponent({
  name: "ExportMenu",
  props: {
    sheet: { type: Object, validator: isReportSheet },
    off: { type: Boolean },
  },
  setup(props) {
    const sessionStore = useSession();
    const root = useTemplateRef("root", HTMLElement);
    const button = useTemplateRef("button", HTMLElement);
    const menu = useTemplateRef("menu", HTMLElement);

    const open = ref(false);
    // The item to focus once the menu is on the page: the first, or one at an index.
    let wanted = 0;

    // Who printed it and when, for the printed page's foot.
    const printed = computed(() => `Printed from Ledger on ${fullDate(new Date().toISOString().slice(0, 10))} by ${sessionStore.user?.name ?? sessionStore.user?.email ?? ""}`);

    watch(printed, text => document.documentElement.style.setProperty("--print-foot", JSON.stringify(text)), { immediate: true });

    function items() {
      return [...menu.value?.querySelectorAll("button") ?? []];
    }

    function outside(event: PointerEvent) {
      if(event.target instanceof Node && !root.value?.contains(event.target))
        close(false);
    }

    function show(index = 0) {
      wanted = index;
      open.value = true;
      document.addEventListener("pointerdown", outside);
    }

    // The item to focus, once the menu is on the page (after the handler that opened it, R5).
    watch(menu, element => {
      if(element)
        items().at(wanted)?.focus();
    });

    function close(refocus: boolean) {
      open.value = false;
      document.removeEventListener("pointerdown", outside);

      if(refocus)
        button.value?.focus();
    }

    function toggle() {
      if(open.value)
        close(true);
      else
        show();
    }

    function move(event: KeyboardEvent) {
      const all = items();
      const index = all.findIndex(item => item == document.activeElement);
      const target = {
        ArrowDown: (index + 1) % all.length,
        ArrowUp: (index - 1 + all.length) % all.length,
        Home: 0,
        End: all.length - 1,
      }[event.key];

      if(target !== undefined) {
        event.preventDefault();
        all[target]?.focus();
      } else if(event.key == "Escape") {
        event.preventDefault();
        close(true);
      } else if(event.key == "Tab") {
        close(false);
      }
    }

    function print() {
      close(true);
      window.print();
    }

    function csv() {
      close(true);

      if(props.sheet)
        download(`${props.sheet.filename}.csv`, csvOf(props.sheet), "text/csv;charset=utf-8");
    }

    function excel() {
      close(true);

      if(props.sheet)
        download(`${props.sheet.filename}.xlsx`, xlsxOf(props.sheet), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    }

    function pdf() {
      close(true);

      if(props.sheet)
        download(`${props.sheet.filename}.pdf`, pdfOf(props.sheet, printed.value), "application/pdf");
    }

    onUnmounted(() => {
      document.removeEventListener("pointerdown", outside);
      document.documentElement.style.removeProperty("--print-foot");
    });

    return {
      csv,
      excel,
      move,
      open,
      pdf,
      print,
      show,
      toggle,
    };
  },
  template: /* HTML */ `
<div class="export" ref="root">
  <button type="button" class="btn" ref="button" aria-haspopup="menu" aria-controls="export-menu" :aria-expanded="open ? 'true' : 'false'" :disabled="off || !sheet" @click="toggle()" @keydown.down.prevent="show()" @keydown.up.prevent="show(-1)">Export <span aria-hidden="true">▾</span></button>
  <ul class="export-menu" id="export-menu" role="menu" aria-label="Export" ref="menu" m-if="open" @keydown="move">
    <li role="none"><button type="button" role="menuitem" tabindex="-1" @click="print()">Print <small>or Save as PDF</small></button></li>
    <li role="none"><button type="button" role="menuitem" tabindex="-1" @click="csv()">CSV <small>.csv</small></button></li>
    <li role="none"><button type="button" role="menuitem" tabindex="-1" @click="excel()">Excel <small>.xlsx</small></button></li>
    <li role="none"><button type="button" role="menuitem" tabindex="-1" @click="pdf()">PDF <small>.pdf</small></button></li>
  </ul>
</div>
`,
});
