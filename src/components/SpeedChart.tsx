import type { SpeedSample } from '../types';
import { formatSpeed } from '../utils/format';

interface SpeedChartProps {
  samples: SpeedSample[];
  emptyLabel: string;
}

export function SpeedChart({ samples, emptyLabel }: SpeedChartProps) {
  const width = 760;
  const height = 168;
  const padTop = 18;
  const padBottom = 24;
  const padLeft = 58;
  const padRight = 14;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const series = samples.length > 0 ? samples : [];
  const maxVal = Math.max(
    64 * 1024,
    ...series.map((s) => s.speedBps)
  );
  // Round ceiling nicely
  const ceiling = maxVal < 1024 * 1024
    ? Math.ceil(maxVal / (128 * 1024)) * (128 * 1024)
    : Math.ceil(maxVal / (1024 * 1024)) * (1024 * 1024);

  const points = series.map((sample, idx) => {
    const x = series.length === 1
      ? padLeft + plotW
      : padLeft + (idx / Math.max(1, series.length - 1)) * plotW;
    const y = padTop + plotH - (Math.min(sample.speedBps, ceiling) / ceiling) * plotH;
    return { x, y, v: sample.speedBps };
  });

  const linePath =
    points.length > 1
      ? points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const ticks = [1, 0.5, 0];

  return (
    <div className="w-full overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[168px] block"
        role="img"
        aria-label="Live download speed graph"
      >
        <defs>
          <linearGradient id="mrzSpeedGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {ticks.map((t) => {
          const y = padTop + plotH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-[#1E2733]"
                strokeWidth="1"
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 dark:fill-[#7A889A] text-[10px] font-mono tabular-nums"
              >
                {t === 0 ? '0' : formatSpeed(ceiling * t).replace(' ', '')}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#mrzSpeedGrad)" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#3B82F6"
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {series.every((s) => s.speedBps === 0) && (
          <text
            x={padLeft + plotW / 2}
            y={padTop + plotH / 2 + 4}
            textAnchor="middle"
            className="fill-slate-400 dark:fill-[#64748B] text-[12px]"
          >
            {emptyLabel}
          </text>
        )}

        <text
          x={padLeft}
          y={height - 6}
          className="fill-slate-400 dark:fill-[#64748B] text-[10px] font-mono"
        >
          -60s
        </text>
        <text
          x={width - padRight}
          y={height - 6}
          textAnchor="end"
          className="fill-slate-400 dark:fill-[#64748B] text-[10px] font-mono"
        >
          now
        </text>
      </svg>
    </div>
  );
}
