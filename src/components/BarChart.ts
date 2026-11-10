/*
 * A bar chart, drawn in SVG (R13): categories along the bottom, a bar per
 * series in each, on a tidy scale with gridlines — the zero line stronger,
 * a negative value's bar hanging below it — and a legend.
 * `<BarChart :categories="months" :series="series" currency="GHS" label="…" />`.
 * Its props are typed by type guards (C12): `categories` is a read-only array
 * of strings and `series` of BarSeries (src/shared/chart.ts), and a value
 * that isn't warns. Values are in the currency's minor units: the axis writes
 * them in thousands of its main unit (20K), each bar's title in full. On a
 * phone it's drawn narrower, so it shrinks less and its labels stay readable.
 *
 * Props: categories, series, currency, label (what a screen reader hears for
 * the picture), all required.
 */
import { computed, defineComponent } from "@ighx/mana";

import { useMediaQuery } from "@/composables/media";
import { barChart, isBarSeries, isText } from "@/shared/chart";
import { compact, major, money } from "@/utilities/format";

export default defineComponent({
  name: "BarChart",
  props: {
    categories: { type: Array, items: isText, required: true },
    series: { type: Array, items: isBarSeries, required: true },
    currency: { type: String, required: true },
    label: { type: String, required: true },
  },
  setup(props) {
    const narrow = useMediaQuery("(max-width: 640px)");

    const chart = computed(() => barChart(props.categories, props.series, {
      width: narrow.value ? 360 : 600,
      axisLabel: value => compact(major(value, props.currency)),
      valueLabel: value => money(value, props.currency),
    }));

    return {
      chart,
    };
  },
  template: /* HTML */ `
<svg :viewBox="'0 0 ' + chart.width + ' ' + chart.height" role="img" :aria-label="label">
  <g m-for="tick in chart.ticks">
    <line class="grid-line" :class="{ zero: tick.zero }" :x1="chart.plot.left" :x2="chart.plot.right" :y1="tick.y" :y2="tick.y" />
    <text class="axis" :x="chart.plot.left - 8" :y="tick.y + 4" text-anchor="end">{{ tick.label }}</text>
  </g>
  <g m-for="group in chart.groups">
    <rect m-for="bar in group.bars" :class="bar.tone" :x="bar.x" :y="bar.y" :width="bar.width" :height="bar.height">
      <title>{{ bar.title }}</title>
    </rect>
    <text class="axis" :x="group.center" :y="chart.labelY" text-anchor="middle">{{ group.label }}</text>
  </g>
</svg>
<div class="legend">
  <span m-for="one in series"><span class="swatch" :class="one.tone"></span>{{ one.name }}</span>
</div>
`,
});
