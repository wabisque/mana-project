/*
 * The geometry of a bar chart, for a template to draw as SVG: categories
 * along the bottom (months), a group of bars in each, one per series (income,
 * expenses), on a scale from 0 rounded up to a tidy number, with gridlines.
 * Coordinates are in the chart's own units (its viewBox), so it scales to fit.
 */

export interface BarSeries {
  name: string;
  // The class each of its bars takes, for its colour.
  tone: string;
  // One value per category, 0 or more.
  values: readonly number[];
}

export interface BarChartOptions {
  width?: number;
  height?: number;
  // How a value is written on the axis (`20K`) and in a bar's title (`GH₵ 20,000.00`).
  axisLabel?: (value: number) => string;
  valueLabel?: (value: number) => string;
}

export function barChart(categories: readonly string[], series: readonly BarSeries[], options: BarChartOptions = {}) {
  const { width = 600, height = 200, axisLabel = String, valueLabel = String } = options;
  const plot = { left: 48, right: width - 10, top: 10, bottom: height - 25 };
  const tallest = Math.max(0, ...series.flatMap(({ values }) => values));
  const step = tidyStep(tallest / 3);
  const top = Math.max(step, Math.ceil(tallest / step) * step);
  const y = (value: number) => plot.bottom - (value / top) * (plot.bottom - plot.top);
  const slot = (plot.right - plot.left) / Math.max(1, categories.length);
  const gap = 4;
  const barWidth = (slot * 0.6 - gap * (series.length - 1)) / Math.max(1, series.length);

  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => ({ y: y(index * step), label: axisLabel(index * step) }));

  const groups = categories.map((label, index) => {
    const start = plot.left + index * slot + slot * 0.2;

    return {
      label,
      center: start + slot * 0.3,
      bars: series.map((one, position) => {
        const value = one.values[index] ?? 0;

        return {
          x: start + position * (barWidth + gap),
          y: y(value),
          width: barWidth,
          height: plot.bottom - y(value),
          tone: one.tone,
          title: `${label}: ${one.name.toLowerCase()} ${valueLabel(value)}`,
        };
      }),
    };
  });

  return { width, height, plot, labelY: height - 8, ticks, groups };
}

// The smallest tidy step (1, 2, 2.5 or 5 times a power of ten) at least `rough`.
function tidyStep(rough: number) {
  if(rough <= 0)
    return 1;

  const power = 10 ** Math.floor(Math.log10(rough));

  return ([1, 2, 2.5, 5, 10].find(factor => factor * power >= rough) ?? 10) * power;
}

// Type guards for a chart's props (C12): they check what's passed, and type the props without a cast.
export function isBarSeries(value: unknown): value is BarSeries {
  return typeof value == "object" && value != null
    && "name" in value && typeof value.name == "string"
    && "tone" in value && typeof value.tone == "string"
    && "values" in value && Array.isArray(value.values) && value.values.every(item => typeof item == "number" && item >= 0);
}

export function isText(value: unknown): value is string {
  return typeof value == "string";
}

