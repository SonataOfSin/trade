import { ShieldAlert, RotateCcw } from 'lucide-react';
import { DEFAULT_RISK_CONFIG, evaluateRiskGate } from '../engine/quantEngine';
import type { PaperPosition, RiskConfig, TickerProfile, TradeDecision } from '../types/trading';

interface RiskSandboxProps {
  config: RiskConfig;
  onChangeConfig: (next: RiskConfig) => void;
  watchlist: TickerProfile[];
  positions: PaperPosition[];
  onNavigateStudio: () => void;
}

const EQUITY_PRESETS = [
  { label: '$10 Micro', value: 10 },
  { label: '$100 Starter', value: 100 },
  { label: '$2,500 Small', value: 2500 },
  { label: '$25,000 Paper', value: 25000 },
  { label: '$100,000 Desk', value: 100000 },
];

export function RiskSandbox({
  config,
  onChangeConfig,
  watchlist,
  positions,
  onNavigateStudio,
}: RiskSandboxProps) {
  const circuitBreakerTripped = config.dailyDrawdownPct / 100 >= config.maxDailyDrawdownPct;

  const update = <K extends keyof RiskConfig>(key: K, value: RiskConfig[K]) => {
    onChangeConfig({ ...config, [key]: value });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">
            Deterministic Risk Sandbox & Capital Guardrails
          </h2>
          <p className="text-xs text-[#94A3B8] mt-1">
            Stress-test ATR volatility sizing, micro-account fractional shares ($10+), and the daily drawdown kill-switch. Every change automatically syncs with your exported Python bot configuration.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onChangeConfig({ ...DEFAULT_RISK_CONFIG })}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#334155] bg-[#161F30] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#0EA5E9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onNavigateStudio}
            className="rounded-md bg-[#0EA5E9] px-3.5 py-1.5 text-xs font-semibold text-[#090D16] hover:bg-[#38BDF8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Synced Python .env
          </button>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Account & Drawdown Guardrails */}
        <section className="border border-[#1F2937] bg-[#111827] rounded-lg p-5 space-y-5">
          <h3 className="text-sm font-semibold text-[#F1F5F9]">
            Account Equity & Drawdown Circuit Breaker
          </h3>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="equity-input" className="text-[#94A3B8]">
                Account Equity (USD)
              </label>
              <span className="font-mono text-[#F1F5F9] tabular-nums">
                ${config.accountEquity.toLocaleString('en-US')}
              </span>
            </div>
            <input
              id="equity-input"
              type="number"
              min={10}
              max={10000000}
              step={10}
              value={config.accountEquity}
              onChange={(e) => update('accountEquity', Math.max(10, Number(e.target.value) || 10))}
              className="w-full rounded-md border border-[#1F2937] bg-[#090D16] px-3 py-2 text-sm font-mono text-[#F1F5F9] tabular-nums focus:border-[#0EA5E9] focus:outline-none"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {EQUITY_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => update('accountEquity', preset.value)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-mono transition-colors cursor-pointer ${
                    config.accountEquity === preset.value
                      ? 'border-[#0EA5E9] bg-[#0EA5E9]/15 text-[#0EA5E9]'
                      : 'border-[#1F2937] bg-[#090D16] text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="sim-dd" className="text-[#94A3B8]">
                Simulated Intraday Equity Drawdown
              </label>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  circuitBreakerTripped ? 'text-[#EF4444]' : 'text-[#10B981]'
                }`}
              >
                -{config.dailyDrawdownPct.toFixed(2)}%
              </span>
            </div>
            <input
              id="sim-dd"
              type="range"
              min={0}
              max={4}
              step={0.05}
              value={config.dailyDrawdownPct}
              onChange={(e) => update('dailyDrawdownPct', Number(e.target.value))}
              className="w-full accent-[#0EA5E9] cursor-pointer"
            />
            {circuitBreakerTripped && (
              <div className="mt-2 flex items-center gap-2 text-xs text-[#EF4444]">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                Kill-switch tripped: exceeds -{(config.maxDailyDrawdownPct * 100).toFixed(1)}% daily limit.
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#1F2937]">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="max-dd" className="text-[#94A3B8]">
                  Circuit Breaker Limit
                </label>
                <span className="font-mono text-[#F1F5F9] tabular-nums">
                  -{(config.maxDailyDrawdownPct * 100).toFixed(1)}%
                </span>
              </div>
              <input
                id="max-dd"
                type="range"
                min={0.01}
                max={0.05}
                step={0.005}
                value={config.maxDailyDrawdownPct}
                onChange={(e) => update('maxDailyDrawdownPct', Number(e.target.value))}
                className="w-full accent-[#0EA5E9] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="max-pos" className="text-[#94A3B8]">
                  Max Open Positions
                </label>
                <span className="font-mono text-[#F1F5F9] tabular-nums">
                  {config.maxOpenPositions}
                </span>
              </div>
              <input
                id="max-pos"
                type="range"
                min={1}
                max={10}
                step={1}
                value={config.maxOpenPositions}
                onChange={(e) => update('maxOpenPositions', Number(e.target.value))}
                className="w-full accent-[#0EA5E9] cursor-pointer"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#1F2937]">
            <label className="flex items-center gap-2.5 text-xs text-[#F1F5F9] cursor-pointer">
              <input
                type="checkbox"
                checked={config.allowFractional}
                onChange={(e) => update('allowFractional', e.target.checked)}
                className="h-4 w-4 rounded border-[#334155] bg-[#090D16] accent-[#0EA5E9]"
              />
              Allow Fractional Shares (required for $10+ small accounts)
            </label>

            <label className="flex items-center gap-2.5 text-xs text-[#F1F5F9] cursor-pointer">
              <input
                type="checkbox"
                checked={config.dryRun}
                onChange={(e) => update('dryRun', e.target.checked)}
                className="h-4 w-4 rounded border-[#334155] bg-[#090D16] accent-[#0EA5E9]"
              />
              Dry-Run Mode (log orders without submitting)
            </label>
          </div>

          <div className="pt-3 border-t border-[#1F2937] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#F1F5F9]">Alpaca Historical Data Feed</div>
              <div className="text-[11px] text-[#64748B] mt-0.5">
                Defaults to IEX so free-tier paper accounts avoid 403 SIP errors
              </div>
            </div>
            <div className="inline-flex rounded-md border border-[#1F2937] bg-[#090D16] p-0.5">
              {(['iex', 'sip'] as const).map((feed) => (
                <button
                  key={feed}
                  type="button"
                  onClick={() => update('alpacaDataFeed', feed)}
                  className={`rounded px-2.5 py-1 text-xs font-mono transition-colors whitespace-nowrap cursor-pointer ${
                    config.alpacaDataFeed === feed
                      ? 'bg-[#161F30] text-[#0EA5E9] font-medium'
                      : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                  }`}
                >
                  {feed === 'iex' ? 'IEX (Free)' : 'SIP (Paid)'}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ATR Sizing, R:R, Conviction & Pre-Filter Thresholds */}
        <section className="border border-[#1F2937] bg-[#111827] rounded-lg p-5 space-y-5">
          <h3 className="text-sm font-semibold text-[#F1F5F9]">
            ATR Volatility Sizing & Quantitative Filter Thresholds
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="risk-pct" className="text-[#94A3B8]">
                  Risk Per Trade (% Equity)
                </label>
                <span className="font-mono text-[#F1F5F9] tabular-nums">
                  {(config.riskPerTradePct * 100).toFixed(2)}%
                </span>
              </div>
              <input
                id="risk-pct"
                type="range"
                min={0.005}
                max={0.02}
                step={0.0025}
                value={config.riskPerTradePct}
                onChange={(e) => update('riskPerTradePct', Number(e.target.value))}
                className="w-full accent-[#0EA5E9] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="atr-mult" className="text-[#94A3B8]">
                  ATR Stop-Loss Multiple
                </label>
                <span className="font-mono text-[#F1F5F9] tabular-nums">
                  {config.atrStopMultiplier.toFixed(1)}x ATR
                </span>
              </div>
              <input
                id="atr-mult"
                type="range"
                min={1.0}
                max={3.5}
                step={0.25}
                value={config.atrStopMultiplier}
                onChange={(e) => update('atrStopMultiplier', Number(e.target.value))}
                className="w-full accent-[#0EA5E9] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="rr-min" className="text-[#94A3B8]">
                  Minimum Reward-to-Risk
                </label>
                <span className="font-mono text-[#F1F5F9] tabular-nums">
                  {config.minRewardRiskRatio.toFixed(1)} : 1
                </span>
              </div>
              <input
                id="rr-min"
                type="range"
                min={2.0}
                max={4.0}
                step={0.25}
                value={config.minRewardRiskRatio}
                onChange={(e) => update('minRewardRiskRatio', Number(e.target.value))}
                className="w-full accent-[#0EA5E9] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="min-conv" className="text-[#94A3B8]">
                  Min Gemini Conviction Gate
                </label>
                <span className="font-mono text-[#F1F5F9] tabular-nums">
                  {config.minConviction.toFixed(2)}
                </span>
              </div>
              <input
                id="min-conv"
                type="range"
                min={0.6}
                max={0.95}
                step={0.05}
                value={config.minConviction}
                onChange={(e) => update('minConviction', Number(e.target.value))}
                className="w-full accent-[#0EA5E9] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="max-exp" className="text-[#94A3B8]">
                  Max Exposure Per Ticker
                </label>
                <span className="font-mono text-[#F1F5F9] tabular-nums">
                  {(config.maxTickerExposurePct * 100).toFixed(0)}%
                </span>
              </div>
              <input
                id="max-exp"
                type="range"
                min={0.05}
                max={0.5}
                step={0.05}
                value={config.maxTickerExposurePct}
                onChange={(e) => update('maxTickerExposurePct', Number(e.target.value))}
                className="w-full accent-[#0EA5E9] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="adx-min" className="text-[#94A3B8]">
                  Min ADX Trend Filter
                </label>
                <span className="font-mono text-[#F1F5F9] tabular-nums">
                  {config.adxMinThreshold.toFixed(0)}
                </span>
              </div>
              <input
                id="adx-min"
                type="range"
                min={12}
                max={35}
                step={1}
                value={config.adxMinThreshold}
                onChange={(e) => update('adxMinThreshold', Number(e.target.value))}
                className="w-full accent-[#0EA5E9] cursor-pointer"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#1F2937]">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="rvol-min" className="text-[#94A3B8]">
                Abnormal Relative Volume Trigger
              </label>
              <span className="font-mono text-[#F1F5F9] tabular-nums">
                {config.rvolThreshold.toFixed(2)}x 20-Day Avg
              </span>
            </div>
            <input
              id="rvol-min"
              type="range"
              min={1.1}
              max={3.0}
              step={0.1}
              value={config.rvolThreshold}
              onChange={(e) => update('rvolThreshold', Number(e.target.value))}
              className="w-full accent-[#0EA5E9] cursor-pointer"
            />
          </div>
        </section>
      </div>

      {/* Live Volatility-Adjusted Position Sizing Matrix */}
      <section className="border border-[#1F2937] bg-[#111827] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#1F2937]">
          <h3 className="text-sm font-semibold text-[#F1F5F9]">
            Live Position Sizing Preview (Assuming Qualifying BUY @ 0.85 Conviction)
          </h3>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Verifies deterministic share count, dollar risk ceiling, exposure cap, and order style across your watchlist.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1F2937] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-5 pr-3">Ticker</th>
                <th className="py-2.5 px-3 text-right">Entry</th>
                <th className="py-2.5 px-3 text-right">ATR 14</th>
                <th className="py-2.5 px-3 text-right">Stop Loss</th>
                <th className="py-2.5 px-3 text-right">Take Profit</th>
                <th className="py-2.5 px-3 text-right">Shares</th>
                <th className="py-2.5 px-3 text-right">Notional</th>
                <th className="py-2.5 px-3 text-right">Max Loss</th>
                <th className="py-2.5 px-3">Order Style</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Gate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937] text-xs font-mono tabular-nums">
              {watchlist.map((item) => {
                const probeDecision: TradeDecision = {
                  ticker: item.ticker,
                  action: 'BUY',
                  conviction: 0.85,
                  bull_case: 'Probe',
                  bear_case: 'Probe',
                  catalyst_type: 'guidance',
                  invalidation_condition: 'Close below stop',
                };
                const v = evaluateRiskGate(probeDecision, item.indicators, config, positions, item.ticker);

                return (
                  <tr key={item.ticker} className="hover:bg-[#161F30]/50">
                    <td className="py-2.5 pl-5 pr-3 font-semibold text-[#F1F5F9]">{item.ticker}</td>
                    <td className="py-2.5 px-3 text-right text-[#F1F5F9]">${v.entryPrice.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right text-[#94A3B8]">${item.indicators.atr14.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right text-[#EF4444]">${v.stopLossPrice.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right text-[#10B981]">${v.takeProfitPrice.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right text-[#F1F5F9]">{v.shares}</td>
                    <td className="py-2.5 px-3 text-right text-[#94A3B8]">
                      ${v.notionalValue.toFixed(2)} ({v.exposurePct.toFixed(1)}%)
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#F1F5F9]">${v.dollarRisk.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-[#94A3B8]">{v.orderStyle}</td>
                    <td className="py-2.5 pl-3 pr-5 text-right" title={v.rejectionReasons.join(' · ')}>
                      <span className={v.approved ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                        {v.approved
                          ? 'PASS'
                          : v.notionalValue > 0 && v.notionalValue < 1
                            ? '< $1 FLOOR'
                            : 'BLOCKED'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
