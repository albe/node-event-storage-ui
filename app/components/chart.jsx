import { useEffect, useState } from 'react';

let chartModules = null;

function loadChartModules() {
  chartModules ??= Promise.all([import('react-chartjs-2'), import('chart.js')]).then(([components, chartJs]) => {
    const { Chart, LineElement, BarElement, PointElement, LineController, BarController, CategoryScale, LinearScale, Filler, Tooltip } = chartJs;
    Chart.register(LineElement, BarElement, PointElement, LineController, BarController, CategoryScale, LinearScale, Filler, Tooltip, crosshair);
    return { line: components.Line, bar: components.Bar };
  });
  return chartModules;
}

const crosshair = {
  id: 'crosshair',
  beforeDatasetsDraw(chart) {
    const active = chart.tooltip?.getActiveElements() ?? [];
    if (chart.config.type !== 'line' || active.length === 0) {
      return;
    }
    const { ctx, chartArea } = chart;
    ctx.save();
    ctx.strokeStyle = chart.options.scales.x.ticks.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(active[0].element.x, chartArea.top);
    ctx.lineTo(active[0].element.x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  }
};

/** The canvas can not use CSS variables, so the chart colors of the active theme are read from the document. */
function readColors() {
  const style = getComputedStyle(document.documentElement);
  const read = (name) => style.getPropertyValue(name).trim();
  return {
    series: [read('--series-1'), read('--series-2')],
    grid: read('--chart-grid'),
    text: read('--chart-text'),
    surface: read('--chart-surface')
  };
}

function useChartColors() {
  const [colors, setColors] = useState(null);

  useEffect(() => {
    const update = () => setColors(readColors());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    systemTheme.addEventListener('change', update);
    return () => {
      observer.disconnect();
      systemTheme.removeEventListener('change', update);
    };
  }, []);

  return colors;
}

/**
 * @param {'line'|'bar'} type
 * @param {string[]} labels The label of each position on the x axis, from left to right.
 * @param {{label: string, data: number[]}[]} series At most two series.
 * @param {string} title Describes the chart for screen readers.
 * @param {function(number): string} [format] Formats the values on the axis and in the tooltip.
 * @param {number} [max] A fixed upper end of the y axis.
 * @param {number} [suggestedMax] The upper end of the y axis as long as all values are below it.
 */
export default function Chart({ type, labels, series, title, format = String, max, suggestedMax, tall = false }) {
  const [components, setComponents] = useState(null);
  const colors = useChartColors();

  useEffect(() => {
    let active = true;
    loadChartModules().then((loaded) => active && setComponents(loaded));
    return () => {
      active = false;
    };
  }, []);

  const className = `chart${tall ? ' chart--tall' : ''}`;
  if (!components || !colors) {
    return <div className={className} />;
  }

  const Component = components[type];
  const font = { family: "'Inter Variable', system-ui, sans-serif", size: 11 };
  const data = {
    labels,
    datasets: series.map(({ label, data: values }, index) => ({
      label,
      data: values,
      borderColor: colors.series[index],
      backgroundColor:
        type === 'bar' ? colors.series[index] : `color-mix(in srgb, ${colors.series[index]} 10%, transparent)`,
      ...(type === 'bar'
        ? { maxBarThickness: 24, borderRadius: { topLeft: 4, topRight: 4 } }
        : { borderWidth: 2, fill: series.length === 1, tension: 0, pointRadius: 0, pointHoverRadius: 4, pointHoverBackgroundColor: colors.series[index] })
    }))
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      tooltip: {
        backgroundColor: colors.surface,
        borderColor: colors.text,
        borderWidth: 1,
        titleColor: colors.text,
        bodyColor: colors.text,
        titleFont: { ...font, weight: 400 },
        bodyFont: { ...font, weight: 600 },
        padding: 8,
        boxHeight: 2,
        boxWidth: 12,
        callbacks: { label: ({ dataset, parsed }) => ` ${format(parsed.y)} ${dataset.label}` }
      }
    },
    scales: {
      x: {
        ticks: { color: colors.text, font, maxRotation: 0, autoSkipPadding: 16 },
        grid: { display: false },
        border: { color: colors.grid }
      },
      y: {
        beginAtZero: true,
        max,
        suggestedMax,
        ticks: { color: colors.text, font, maxTicksLimit: 5, callback: (value) => format(value) },
        grid: { color: colors.grid },
        border: { display: false }
      }
    }
  };

  return (
    <div className={className}>
      <Component data={data} options={options} role="img" aria-label={title} />
    </div>
  );
}

export function Legend({ labels }) {
  return (
    <div className="legend">
      {labels.map((label, index) => (
        <span key={label}>
          <i style={{ background: `var(--series-${index + 1})` }} />
          {label}
        </span>
      ))}
    </div>
  );
}
