import { useMemo } from 'react';
import { computeSmaSeries } from '../engine/quantEngine';
import type { OhlcvBar, RiskVerdict } from '../types/trading';

interface PriceChartProps {
  ticker: string;
  bars: OhlcvBar[];
  verdict?: RiskVerdict | null;
}

export function PriceChart({ ticker, bars, verdict }: PriceChartProps) {
  const chartData = useMemo(() => {
    const closes = bars.map((b) => b.close);
    const sma50All = computeSmaSeries(closes, 50);
    const sma200All = computeSmaSeries(closes, 200);

    const windowSize = 90;
    const startIdx = Math.max(0, bars.length - windowSize);
    const sliceBars = bars.slice(startIdx);
    const sliceSma50 = sma50All.slice(startIdx);
    const sliceSma200 = sma200All.slice(startIdx);

    const allValues: number[] = [];
    sliceBars.forEach((b) => {
      allValues.push(b.high, b.low);
    });
    sliceSma50.forEach((v) => {
      if (v !== null) allValues.push(v);
    });
    sliceSma200.forEach((v) => {
      if (v !== null) allValues.push(v);
    });
    if (verdict) {
      allValues.push(verdict.stopLossPrice, verdict.takeProfitPrice);
    }

    const rawMin = Math.min(...allValues);
    const rawMax = Math.max(...allValues);
    const pad = (rawMax - rawMin) * 0.08 || 1;
    const minY = rawMin - pad;
    const maxY = rawMax + pad;

    const width = 680;
    const height = 220;
    const padLeft = 10;
    const padRight = 64;
    const padTop = 14;
    const padBottom = 24;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const toX = (idx: number) =>
      padLeft + (idx / Math.max(1, sliceBars.length - 1)) * plotW;
    const toY = (val: number) =>
      padTop + ((maxY - val) / Math.max(0.001, maxY - minY)) * plotH;

    const buildPath = (values: (number | null)[]) => {
      let path = '';
      let started = false;
      values.forEach((val, idx) => {
        if (val === null) return;
        const x = toX(idx).toFixed(1);
        const y = toY(val).toFixed(1);
        path += started ? ` L ${x} ${y}` : `M ${x} ${y}`;
        started = true;
      });
      return path;
    };

    const closePath = buildPath(sliceBars.map((b) => b.close));
    const sma50Path = buildPath(sliceSma50);
    const sma200Path = buildPath(sliceSma200);

    const areaPath = `${closePath} L ${toX(sliceBars.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${toX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

    const yTicks = [0, 0.33, 0.66, 1].map((t) => {
      const value = maxY - t * (maxY - minY);
      return { value, y: toY(value) };
    });

    const lastBar = sliceBars[sliceBars.length - 1];
    const firstDate = sliceBars[0]?.date ?? '';
    const midDate = sliceBars[Math.floor(sliceBars.length / 2)]?.date ?? '';
    const lastDate = lastBar?.date ?? '';

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      plotW,
      plotH,
      toY,
      closePath,
      areaPath,
      sma50Path,
      sma200Path,
      yTicks,
      lastBar,
      firstDate,
      midDate,
      lastDate,
    };
  }, [bars, verdict]);

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
          <span className="font-medium text-[#F1F5F9]">{ticker} Daily Price Action</span>
          <span aria-hidden="true">·</span>
          <span>90-Day Window</span>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#94A3B8]">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3 bg-[#F1F5F9]" />
            Close
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3 bg-[#0EA5E9]" />
            SMA 50
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-3 bg-[#F59E0B]" />
            SMA 200
          </span>
          {verdict && (
            <>
              <span className="flex items-center gap-1.5 text-[#10B981]">
                <span className="inline-block h-0.5 w-3 border-t border-dashed border-[#10B981]" />
                TP ${verdict.takeProfitPrice.toFixed(2)}
              </span>
              <span className="flex items-center gap-1.5 text-[#EF4444]">
                <span className="inline-block h-0.5 w-3 border-t border-dashed border-[#EF4444]" />
                SL ${verdict.stopLossPrice.toFixed(2)}
              </span>
            </>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${chartData.width} ${chartData.height}`}
        className="w-full h-56 select-none overflow-visible"
        role="img"
        aria-label={`${ticker} 90-day closing price chart with 50-day and 200-day simple moving averages`}
      >
        <defs>
          <linearGradient id={`area-${ticker}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {chartData.yTicks.map((tick, i) => (
          <g key={i}>
            <line
              x1={chartData.padLeft}
              x2={chartData.width - chartData.padRight}
              y1={tick.y}
              y2={tick.y}
              stroke="#1F2937"
              strokeWidth="1"
            />
            <text
              x={chartData.width - chartData.padRight + 6}
              y={tick.y + 3.5}
              fill="#64748B"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              ${tick.value.toFixed(0)}
            </text>
          </g>
        ))}

        <path d={chartData.areaPath} fill={`url(#area-${ticker})`} />
        <path d={chartData.sma200Path} fill="none" stroke="#F59E0B" strokeWidth="1.5" strokeOpacity="0.85" />
        <path d={chartData.sma50Path} fill="none" stroke="#0EA5E9" strokeWidth="1.5" />
        <path d={chartData.closePath} fill="none" stroke="#F1F5F9" strokeWidth="1.75" />

        {verdict && (
          <>
            <line
              x1={chartData.padLeft}
              x2={chartData.width - chartData.padRight}
              y1={chartData.toY(verdict.takeProfitPrice)}
              y2={chartData.toY(verdict.takeProfitPrice)}
              stroke="#10B981"
              strokeWidth="1.25"
              strokeDasharray="4 3"
            />
            <line
              x1={chartData.padLeft}
              x2={chartData.width - chartData.padRight}
              y1={chartData.toY(verdict.stopLossPrice)}
              y2={chartData.toY(verdict.stopLossPrice)}
              stroke="#EF4444"
              strokeWidth="1.25"
              strokeDasharray="4 3"
            />
          </>
        )}

        <text
          x={chartData.padLeft}
          y={chartData.height - 4}
          fill="#64748B"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          {chartData.firstDate}
        </text>
        <text
          x={chartData.padLeft + chartData.plotW / 2}
          y={chartData.height - 4}
          textAnchor="middle"
          fill="#64748B"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          {chartData.midDate}
        </text>
        <text
          x={chartData.width - chartData.padRight}
          y={chartData.height - 4}
          textAnchor="end"
          fill="#94A3B8"
          fontSize="10"
          fontFamily="JetBrains Mono, monospace"
        >
          {chartData.lastDate}
        </text>
      </svg>
    </div>
  );
}
