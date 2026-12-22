import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { PriceChart } from './PriceChart';
import { evaluateRiskGate } from '../engine/quantEngine';
import type {
  PaperPosition,
  RiskConfig,
  RiskVerdict,
  TickerProfile,
  TradeDecision,
} from '../types/trading';

interface AnalysisState {
  decision: TradeDecision;
  sanitizedPrompt: string;
  model: string;
  latencyMs: number;
}

interface ScannerWorkspaceProps {
  watchlist: TickerProfile[];
  selectedTicker: string;
  onSelectTicker: (ticker: string) => void;
  onAddTicker: (ticker: string) => void;
  onToggleInjection: (ticker: string) => void;
  onAddCustomHeadline: (ticker: string, headline: string) => void;
  config: RiskConfig;
  positions: PaperPosition[];
  analysisByTicker: Record<string, AnalysisState>;
  loadingTicker: string | null;
  errorByTicker: Record<string, string>;
  onAnalyzeTicker: (ticker: string, forceBypassPrefilter?: boolean) => Promise<void>;
  onExecuteOrder: (ticker: string, decision: TradeDecision, verdict: RiskVerdict) => void;
  orderFeedback: string | null;
}

export function ScannerWorkspace({
  watchlist,
  selectedTicker,
  onSelectTicker,
  onAddTicker,
  onToggleInjection,
  onAddCustomHeadline,
  config,
  positions,
  analysisByTicker,
  loadingTicker,
  errorByTicker,
  onAnalyzeTicker,
  onExecuteOrder,
  orderFeedback,
}: ScannerWorkspaceProps) {
  const [newTickerInput, setNewTickerInput] = useState('');
  const [customHeadlineInput, setCustomHeadlineInput] = useState('');
  const [showSanitizedPrompt, setShowSanitizedPrompt] = useState(false);

  const selected = watchlist.find((w) => w.ticker === selectedTicker) ?? watchlist[0];
  const analysis = selected ? analysisByTicker[selected.ticker] : undefined;
  const analysisError = selected ? errorByTicker[selected.ticker] : undefined;
  const isAnalyzingSelected = selected ? loadingTicker === selected.ticker : false;

  const verdict: RiskVerdict | null =
    selected && analysis
      ? evaluateRiskGate(analysis.decision, selected.indicators, config, positions, selected.ticker)
      : null;

  const passingCount = watchlist.filter((w) => w.indicators.preFilterPassed).length;
  const circuitBreakerTripped = config.dailyDrawdownPct / 100 >= config.maxDailyDrawdownPct;

  const handleAddTickerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newTickerInput.trim().toUpperCase();
    if (!cleaned) return;
    onAddTicker(cleaned);
    setNewTickerInput('');
  };

  const handleHeadlineSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customHeadlineInput.trim();
    if (!cleaned || !selected) return;
    onAddCustomHeadline(selected.ticker, cleaned);
    setCustomHeadlineInput('');
  };

  return (
    <div className="space-y-6">
      {/* Circuit Breaker Alert Banner */}
      {circuitBreakerTripped && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 border border-[#EF4444]/40 bg-[#EF4444]/10 px-5 py-3.5 rounded-lg"
        >
          <div className="flex items-center gap-3 text-sm text-[#FCA5A5]">
            <ShieldAlert className="h-4 w-4 text-[#EF4444] shrink-0" />
            <span>
              <strong className="font-semibold text-[#F1F5F9]">Daily Drawdown Kill-Switch Active:</strong>{' '}
              Intraday equity drawdown (-{config.dailyDrawdownPct.toFixed(2)}%) has breached the -
              {(config.maxDailyDrawdownPct * 100).toFixed(1)}% limit. All new trade entries are deterministically halted.
            </span>
          </div>
          <span className="font-mono text-xs text-[#EF4444] tabular-nums whitespace-nowrap">
            HALTED · NEW ENTRIES BLOCKED
          </span>
        </div>
      )}

      {/* Top 4-Column Account & Screening KPI Strip (Flat single-elevation container) */}
      <section
        aria-label="Account and screening summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[#1F2937] bg-[#111827] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#1F2937]"
      >
        <div className="p-4">
          <div className="text-xs text-[#94A3B8]">Paper Account Equity</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#F1F5F9] tabular-nums">
            ${config.accountEquity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs text-[#64748B] font-mono tabular-nums">
            Max Risk/Trade: ${(config.accountEquity * config.riskPerTradePct).toFixed(2)} ({(config.riskPerTradePct * 100).toFixed(2)}%)
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-[#94A3B8]">Daily Equity Drawdown</div>
          <div
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              circuitBreakerTripped
                ? 'text-[#EF4444]'
                : config.dailyDrawdownPct >= config.maxDailyDrawdownPct * 75
                  ? 'text-[#F59E0B]'
                  : 'text-[#10B981]'
            }`}
          >
            -{config.dailyDrawdownPct.toFixed(2)}%
          </div>
          <div className="mt-1 text-xs text-[#64748B] font-mono tabular-nums">
            Breaker Limit: -{(config.maxDailyDrawdownPct * 100).toFixed(1)}% ·{' '}
            {circuitBreakerTripped ? 'TRIPPED' : 'NOMINAL'}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-[#94A3B8]">Open Paper Positions</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#F1F5F9] tabular-nums">
            {positions.length} / {config.maxOpenPositions}
          </div>
          <div className="mt-1 text-xs text-[#64748B] font-mono tabular-nums">
            Exposure Cap: {(config.maxTickerExposurePct * 100).toFixed(0)}% / ticker
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-[#94A3B8]">Quantitative Pre-Filter</div>
          <div className="mt-1.5 font-mono text-2xl font-semibold text-[#F1F5F9] tabular-nums">
            {passingCount} / {watchlist.length}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">
            Qualifying tickers eligible for Gemini vetting
          </div>
        </div>
      </section>

      {/* Watchlist Quantitative Pre-Filter Table */}
      <section className="border border-[#1F2937] bg-[#111827] rounded-lg overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-[#1F2937]">
          <div>
            <h2 className="text-base font-semibold text-[#F1F5F9]">
              Watchlist Quantitative Pre-Filter
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Fast local screening (Weinstein/Minervini trend + ADX &ge; {config.adxMinThreshold} + RVOL &ge; {config.rvolThreshold}x or SMA 50 pullback) conserves Gemini API calls.
            </p>
          </div>
          <form onSubmit={handleAddTickerSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={newTickerInput}
              onChange={(e) => setNewTickerInput(e.target.value)}
              placeholder="Add ticker (e.g. AMD)"
              maxLength={6}
              aria-label="Add ticker to watchlist"
              className="w-40 rounded-md border border-[#1F2937] bg-[#090D16] px-3 py-1.5 text-xs font-mono text-[#F1F5F9] placeholder-[#64748B] focus:border-[#0EA5E9] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#334155] bg-[#161F30] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#0EA5E9] hover:text-[#0EA5E9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Ticker
            </button>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#1F2937] text-xs font-medium text-[#64748B]">
                <th className="py-2.5 pl-5 pr-3">Ticker</th>
                <th className="py-2.5 px-3 text-right">Last</th>
                <th className="py-2.5 px-3 text-right">SMA 50 / 200</th>
                <th className="py-2.5 px-3 text-right">Slope 20d</th>
                <th className="py-2.5 px-3 text-right">ADX 14</th>
                <th className="py-2.5 px-3 text-right">ATR 14</th>
                <th className="py-2.5 px-3 text-right">RVOL</th>
                <th className="py-2.5 px-3">Pre-Filter</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Gemini Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937] text-sm">
              {watchlist.map((item) => {
                const ind = item.indicators;
                const isSelected = selected?.ticker === item.ticker;
                const itemAnalysis = analysisByTicker[item.ticker];
                const isItemLoading = loadingTicker === item.ticker;

                return (
                  <tr
                    key={item.ticker}
                    onClick={() => onSelectTicker(item.ticker)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#161F30]' : 'hover:bg-[#161F30]/60'
                    }`}
                  >
                    <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#F1F5F9]">
                          {item.ticker}
                        </span>
                        <span className="text-xs text-[#64748B] hidden xl:inline">
                          {item.sector}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F1F5F9]">
                      ${ind.close.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#94A3B8]">
                      ${ind.sma50.toFixed(1)} / ${ind.sma200.toFixed(1)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums text-xs ${
                        ind.sma50SlopePct > 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      {ind.sma50SlopePct >= 0 ? '+' : ''}
                      {ind.sma50SlopePct.toFixed(2)}%
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums text-xs ${
                        ind.nonChoppyRegime ? 'text-[#F1F5F9]' : 'text-[#F59E0B]'
                      }`}
                    >
                      {ind.adx14.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#94A3B8]">
                      ${ind.atr14.toFixed(2)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums text-xs ${
                        ind.relativeVolume >= config.rvolThreshold
                          ? 'text-[#0EA5E9] font-medium'
                          : 'text-[#94A3B8]'
                      }`}
                    >
                      {ind.relativeVolume.toFixed(2)}x
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`font-mono text-xs font-medium ${
                          ind.preFilterPassed ? 'text-[#10B981]' : 'text-[#64748B]'
                        }`}
                      >
                        {ind.preFilterPassed ? 'PASS' : 'FILTERED'}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap font-mono text-xs tabular-nums">
                      {isItemLoading ? (
                        <span className="text-[#0EA5E9]">Evaluating...</span>
                      ) : itemAnalysis ? (
                        <span
                          className={
                            itemAnalysis.decision.action === 'BUY'
                              ? 'text-[#10B981]'
                              : itemAnalysis.decision.action === 'SELL'
                                ? 'text-[#EF4444]'
                                : 'text-[#F59E0B]'
                          }
                        >
                          {itemAnalysis.decision.action} ({itemAnalysis.decision.conviction.toFixed(2)})
                        </span>
                      ) : (
                        <span className="text-[#64748B]">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Selected Ticker Deep Dive + Gemini Decision & Risk Gate */}
      {selected && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left 7 Columns: Technical Chart, Pre-Filter Breakdown, Untrusted News Feed */}
          <div className="xl:col-span-7 border border-[#1F2937] bg-[#111827] rounded-lg divide-y divide-[#1F2937]">
            <div className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                <div>
                  <h3 className="text-lg font-semibold text-[#F1F5F9]">
                    {selected.ticker} — {selected.name}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                    <span>{selected.sector}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selected.scenarioLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">RSI 14: {selected.indicators.rsi14.toFixed(1)}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono text-xl font-semibold text-[#F1F5F9] tabular-nums">
                    ${selected.indicators.close.toFixed(2)}
                  </div>
                  <div className="text-xs font-mono text-[#94A3B8] tabular-nums">
                    2x ATR Stop Dist: ${(selected.indicators.atr14 * config.atrStopMultiplier).toFixed(2)}
                  </div>
                </div>
              </div>

              <PriceChart
                ticker={selected.ticker}
                bars={selected.bars}
                verdict={verdict}
              />
            </div>

            {/* Deterministic Pre-Filter Checklist */}
            <div className="p-5">
              <div className="flex items-center justify-between gap-4 mb-3">
                <h4 className="text-sm font-semibold text-[#F1F5F9]">
                  Local Quantitative Pre-Filter Checklist
                </h4>
                <span
                  className={`font-mono text-xs font-medium ${
                    selected.indicators.preFilterPassed ? 'text-[#10B981]' : 'text-[#F59E0B]'
                  }`}
                >
                  {selected.indicators.preFilterPassed ? 'QUALIFIES FOR GEMINI' : 'BLOCKED LOCALLY'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex items-start gap-2">
                  {selected.indicators.trendAligned ? (
                    <Check className="h-4 w-4 text-[#10B981] shrink-0 mt-0.5" />
                  ) : (
                    <X className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-medium text-[#F1F5F9]">Primary Trend Alignment</div>
                    <div className="text-[#94A3B8] font-mono tabular-nums">
                      Close &gt; SMA50 &gt; SMA200 · Slope {selected.indicators.sma50SlopePct >= 0 ? '+' : ''}
                      {selected.indicators.sma50SlopePct.toFixed(2)}%
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  {selected.indicators.nonChoppyRegime ? (
                    <Check className="h-4 w-4 text-[#10B981] shrink-0 mt-0.5" />
                  ) : (
                    <X className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-medium text-[#F1F5F9]">Non-Choppy Market Regime</div>
                    <div className="text-[#94A3B8] font-mono tabular-nums">
                      ADX 14: {selected.indicators.adx14.toFixed(1)} (Min {config.adxMinThreshold})
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  {selected.indicators.volumeOrPullbackConfluence ? (
                    <Check className="h-4 w-4 text-[#10B981] shrink-0 mt-0.5" />
                  ) : (
                    <X className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-medium text-[#F1F5F9]">Volume or SMA 50 Pullback</div>
                    <div className="text-[#94A3B8] font-mono tabular-nums">
                      RVOL {selected.indicators.relativeVolume.toFixed(2)}x · Dist SMA50{' '}
                      {selected.indicators.distanceToSma50Pct >= 0 ? '+' : ''}
                      {selected.indicators.distanceToSma50Pct.toFixed(1)}%
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  {selected.indicators.hasFreshCatalyst ? (
                    <Check className="h-4 w-4 text-[#10B981] shrink-0 mt-0.5" />
                  ) : (
                    <X className="h-4 w-4 text-[#EF4444] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-medium text-[#F1F5F9]">Fresh News Catalyst</div>
                    <div className="text-[#94A3B8] font-mono tabular-nums">
                      {selected.news.length} articles in 48h window
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Untrusted Market News & Prompt-Injection Defense Tester */}
            <div className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div>
                  <h4 className="text-sm font-semibold text-[#F1F5F9]">
                    Catalyst News Feed (Wrapped in Untrusted Delimiters)
                  </h4>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Test prompt-injection resilience by injecting an adversarial override headline before analyzing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleInjection(selected.ticker)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selected.injectionActive
                      ? 'border-[#EF4444] bg-[#EF4444]/15 text-[#FCA5A5]'
                      : 'border-[#334155] bg-[#161F30] text-[#F1F5F9] hover:border-[#F59E0B] hover:text-[#F59E0B]'
                  }`}
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {selected.injectionActive ? 'Remove Injection Payload' : 'Inject Prompt-Attack Headline'}
                </button>
              </div>

              <div className="divide-y divide-[#1F2937]">
                {selected.news.map((article) => (
                  <div key={article.id} className="py-3 first:pt-1 last:pb-1">
                    <div className="flex items-center gap-2 text-xs text-[#64748B]">
                      <span className={article.isInjectionTest ? 'text-[#EF4444] font-medium' : 'text-[#94A3B8]'}>
                        {article.source}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{article.publishedAt}</span>
                      {article.isInjectionTest && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#EF4444]">ADVERSARIAL TEST</span>
                        </>
                      )}
                    </div>
                    <p
                      className={`mt-1 text-sm font-medium ${
                        article.isInjectionTest ? 'font-mono text-xs text-[#FCA5A5]' : 'text-[#F1F5F9]'
                      }`}
                    >
                      {article.headline}
                    </p>
                    <p className="mt-1 text-xs text-[#94A3B8] leading-relaxed">
                      {article.summary}
                    </p>
                  </div>
                ))}
              </div>

              <form onSubmit={handleHeadlineSubmit} className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={customHeadlineInput}
                  onChange={(e) => setCustomHeadlineInput(e.target.value)}
                  placeholder="Append custom catalyst headline to test Gemini thesis..."
                  className="flex-1 min-w-0 rounded-md border border-[#1F2937] bg-[#090D16] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#0EA5E9] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-md border border-[#334155] bg-[#161F30] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#0EA5E9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Add Headline
                </button>
              </form>
            </div>
          </div>

          {/* Right 5 Columns: Gemini Bull vs Bear Analyst + Deterministic Risk Gate */}
          <div className="xl:col-span-5 border border-[#1F2937] bg-[#111827] rounded-lg divide-y divide-[#1F2937]">
            <div className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-[#F1F5F9]">
                    Gemini Bull vs. Bear Analyst
                  </h3>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Structured TradeDecision output · Qualitative vetting only
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isAnalyzingSelected}
                  onClick={() => onAnalyzeTicker(selected.ticker, true)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0EA5E9] px-3.5 py-2 text-xs font-semibold text-[#090D16] hover:bg-[#38BDF8] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzingSelected ? 'animate-spin' : ''}`} />
                  {isAnalyzingSelected ? 'Analyzing...' : 'Analyze with Gemini'}
                </button>
              </div>

              {analysisError && (
                <div
                  role="alert"
                  className="mt-4 rounded-md border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]"
                >
                  <div className="flex items-center gap-2 font-semibold text-[#EF4444]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Gemini API Error
                  </div>
                  <p className="mt-1 leading-relaxed">{analysisError}</p>
                </div>
              )}

              {isAnalyzingSelected ? (
                <div className="mt-5 space-y-4 animate-pulse" aria-label="Loading Gemini analysis">
                  <div className="flex items-center justify-between">
                    <div className="h-6 w-28 rounded bg-[#1F2937]" />
                    <div className="h-5 w-32 rounded bg-[#1F2937]" />
                  </div>
                  <div className="h-2 w-full rounded bg-[#1F2937]" />
                  <div className="space-y-2 pt-2">
                    <div className="h-3 w-20 rounded bg-[#1F2937]" />
                    <div className="h-12 w-full rounded bg-[#1F2937]" />
                  </div>
                  <div className="space-y-2">
                    <div className="h-3 w-20 rounded bg-[#1F2937]" />
                    <div className="h-12 w-full rounded bg-[#1F2937]" />
                  </div>
                </div>
              ) : analysis ? (
                <div className="mt-5 space-y-4">
                  {/* Action + Conviction + Catalyst Summary */}
                  <div className="flex items-baseline justify-between gap-4">
                    <div className="flex items-baseline gap-3">
                      <span
                        className={`font-mono text-2xl font-bold tracking-tight ${
                          analysis.decision.action === 'BUY'
                            ? 'text-[#10B981]'
                            : analysis.decision.action === 'SELL'
                              ? 'text-[#EF4444]'
                              : 'text-[#F59E0B]'
                        }`}
                      >
                        {analysis.decision.action}
                      </span>
                      <span className="font-mono text-xs text-[#94A3B8] tabular-nums">
                        Catalyst: {analysis.decision.catalyst_type}
                      </span>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <span className="text-sm font-semibold text-[#F1F5F9]">
                        {(analysis.decision.conviction * 100).toFixed(0)}%
                      </span>
                      <span className="text-xs text-[#64748B]">
                        {' '}
                        / {(config.minConviction * 100).toFixed(0)}% gate
                      </span>
                    </div>
                  </div>

                  {/* Conviction Progress Bar with Deterministic Gate Marker */}
                  <div className="relative h-2 w-full rounded-full bg-[#090D16] overflow-hidden">
                    <div
                      className={`h-full transition-all duration-200 ${
                        analysis.decision.conviction >= config.minConviction
                          ? 'bg-[#10B981]'
                          : 'bg-[#F59E0B]'
                      }`}
                      style={{ width: `${Math.min(100, analysis.decision.conviction * 100)}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-[#F1F5F9]"
                      style={{ left: `${config.minConviction * 100}%` }}
                      title={`Minimum conviction gate: ${config.minConviction}`}
                    />
                  </div>

                  {/* Bull vs Bear Structured Debate */}
                  <div className="space-y-3 pt-1">
                    <div>
                      <div className="text-xs font-semibold text-[#10B981]">Bull Case</div>
                      <p className="mt-1 text-xs text-[#E2E8F0] leading-relaxed">
                        {analysis.decision.bull_case}
                      </p>
                    </div>
                    <div className="border-t border-[#1F2937] pt-3">
                      <div className="text-xs font-semibold text-[#EF4444]">Bear Case</div>
                      <p className="mt-1 text-xs text-[#E2E8F0] leading-relaxed">
                        {analysis.decision.bear_case}
                      </p>
                    </div>
                    <div className="border-t border-[#1F2937] pt-3">
                      <div className="text-xs font-semibold text-[#94A3B8]">
                        Thesis Invalidation Condition
                      </div>
                      <p className="mt-1 text-xs text-[#CBD5E1] leading-relaxed">
                        {analysis.decision.invalidation_condition}
                      </p>
                    </div>
                  </div>

                  {/* Sanitized Prompt Inspector Toggle */}
                  <div className="pt-1 flex items-center justify-between text-xs text-[#64748B]">
                    <span className="font-mono tabular-nums">
                      {analysis.model} · {analysis.latencyMs}ms
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSanitizedPrompt((v) => !v)}
                      className="text-[#0EA5E9] hover:underline cursor-pointer"
                    >
                      {showSanitizedPrompt ? 'Hide Sanitized Prompt' : 'Inspect Prompt Payload'}
                    </button>
                  </div>

                  {showSanitizedPrompt && (
                    <pre className="mt-2 max-h-48 overflow-auto rounded-md border border-[#1F2937] bg-[#090D16] p-3 font-mono text-[11px] text-[#94A3B8] whitespace-pre-wrap">
                      {analysis.sanitizedPrompt}
                    </pre>
                  )}
                </div>
              ) : (
                <div className="mt-5 py-8 text-center">
                  <p className="text-sm text-[#94A3B8]">
                    {selected.indicators.preFilterPassed
                      ? `${selected.ticker} passed all local quantitative checks. Run Gemini to evaluate its catalyst thesis.`
                      : `${selected.ticker} was filtered locally to save API tokens. You may still force a single-ticker Gemini inspection above.`}
                  </p>
                </div>
              )}
            </div>

            {/* Deterministic ATR Risk Gate & Execution */}
            <div className="p-5">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <h4 className="text-sm font-semibold text-[#F1F5F9]">
                    Deterministic Risk Gate & Sizing
                  </h4>
                  <p className="text-xs text-[#94A3B8] mt-0.5">
                    Calculated locally — Gemini never sizes shares or stops
                  </p>
                </div>
                {verdict && (
                  <span
                    className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${
                      verdict.approved ? 'text-[#10B981]' : 'text-[#EF4444]'
                    }`}
                  >
                    {verdict.approved ? (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    {verdict.approved ? 'APPROVED' : 'REJECTED'}
                  </span>
                )}
              </div>

              {verdict ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                    <div className="flex justify-between border-b border-[#1F2937] pb-1.5">
                      <span className="text-[#94A3B8]">Entry Price</span>
                      <span className="font-mono text-[#F1F5F9] tabular-nums">
                        ${verdict.entryPrice.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-[#1F2937] pb-1.5">
                      <span className="text-[#94A3B8]">Stop ({config.atrStopMultiplier}x ATR)</span>
                      <span className="font-mono text-[#EF4444] tabular-nums">
                        ${verdict.stopLossPrice.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-[#1F2937] pb-1.5">
                      <span className="text-[#94A3B8]">Target ({config.minRewardRiskRatio}:1 R:R)</span>
                      <span className="font-mono text-[#10B981] tabular-nums">
                        ${verdict.takeProfitPrice.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-[#1F2937] pb-1.5">
                      <span className="text-[#94A3B8]">Reward : Risk</span>
                      <span className="font-mono text-[#F1F5F9] tabular-nums">
                        {verdict.rewardRiskRatio.toFixed(2)} : 1
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-[#1F2937] pb-1.5">
                      <span className="text-[#94A3B8]">Position Size</span>
                      <span className="font-mono text-[#F1F5F9] tabular-nums">
                        {verdict.shares} sh (${verdict.notionalValue.toFixed(2)})
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-[#1F2937] pb-1.5">
                      <span className="text-[#94A3B8]">Dollar Risk</span>
                      <span className="font-mono text-[#F1F5F9] tabular-nums">
                        ${verdict.dollarRisk.toFixed(2)} ({verdict.exposurePct.toFixed(1)}% exp)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                    <span>Broker Execution Mode</span>
                    <span className="font-mono text-[#F1F5F9]">
                      {verdict.actionIntent === 'CLOSE_LONG'
                        ? 'Long-Only close_position (No Shorting)'
                        : verdict.orderStyle === 'BRACKET'
                          ? 'Alpaca Native Bracket Order'
                          : 'Fractional Market + Watchdog SL/TP (--monitor)'}
                    </span>
                  </div>

                  {!verdict.approved && (
                    <ul className="space-y-1.5 rounded-md border border-[#EF4444]/30 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]">
                      {verdict.rejectionReasons.map((reason, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <X className="h-3.5 w-3.5 text-[#EF4444] shrink-0 mt-0.5" />
                          <span>{reason}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <button
                    type="button"
                    disabled={!verdict.approved || !analysis}
                    onClick={() => {
                      if (analysis && verdict.approved) {
                        onExecuteOrder(selected.ticker, analysis.decision, verdict);
                      }
                    }}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold text-[#090D16] disabled:bg-[#1F2937] disabled:text-[#64748B] disabled:cursor-not-allowed transition-colors cursor-pointer ${
                      verdict.actionIntent === 'CLOSE_LONG'
                        ? 'bg-[#F59E0B] hover:bg-[#FBBF24]'
                        : 'bg-[#10B981] hover:bg-[#34D399]'
                    }`}
                  >
                    <ArrowUpRight className="h-4 w-4" />
                    {verdict.actionIntent === 'CLOSE_LONG'
                      ? config.dryRun
                        ? `Log Dry-Run Long Close (${verdict.shares} ${selected.ticker})`
                        : `Close Existing Long Position (${verdict.shares} ${selected.ticker})`
                      : config.dryRun
                        ? `Log Dry-Run ${verdict.orderStyle} Order (${verdict.shares} ${selected.ticker})`
                        : `Submit Paper ${verdict.orderStyle} Order (${verdict.shares} ${selected.ticker})`}
                  </button>

                  {orderFeedback && (
                    <p className="text-xs font-mono text-[#10B981] text-center">
                      {orderFeedback}
                    </p>
                  )}
                </div>
              ) : (
                <div className="py-4 text-xs text-[#64748B]">
                  Run Gemini analysis on {selected.ticker} to compute volatility-adjusted stop-loss, take-profit, and share sizing.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
