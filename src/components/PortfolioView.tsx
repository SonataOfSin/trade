import { ArrowLeft, CheckCircle2, Radar, XCircle } from 'lucide-react';
import type { PaperPosition, RiskConfig } from '../types/trading';

interface PortfolioViewProps {
  positions: PaperPosition[];
  config: RiskConfig;
  onClosePosition: (id: string, exitType: 'TP' | 'SL' | 'MARKET') => void;
  onUpdatePositionPrice: (id: string, nextPrice: number) => void;
  onRunWatchdogPoll: () => void;
  watchdogFeedback: string | null;
  onResetPortfolio: () => void;
  onNavigateScanner: () => void;
}

export function PortfolioView({
  positions,
  config,
  onClosePosition,
  onUpdatePositionPrice,
  onRunWatchdogPoll,
  watchdogFeedback,
  onResetPortfolio,
  onNavigateScanner,
}: PortfolioViewProps) {
  const totalNotional = positions.reduce((sum, p) => sum + p.shares * p.currentPrice, 0);
  const totalUnrealized = positions.reduce(
    (sum, p) => sum + (p.currentPrice - p.entryPrice) * p.shares,
    0,
  );
  const deployedPct = config.accountEquity > 0 ? (totalNotional / config.accountEquity) * 100 : 0;
  const fractionalPositions = positions.filter((p) => p.orderStyle === 'FRACTIONAL_MARKET');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">
            Simulated Paper Portfolio &amp; Fractional Watchdog
          </h2>
          <p className="text-xs text-[#94A3B8] mt-1">
            Simulate live price ticks or Stop-Loss / Take-Profit fills to test the --monitor fractional watchdog and the -{(config.maxDailyDrawdownPct * 100).toFixed(1)}% daily kill-switch.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={fractionalPositions.length === 0}
            onClick={onRunWatchdogPoll}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0EA5E9] px-3.5 py-1.5 text-xs font-semibold text-[#090D16] hover:bg-[#38BDF8] disabled:bg-[#1F2937] disabled:text-[#64748B] disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Radar className="h-3.5 w-3.5" />
            Run Watchdog Poll (--monitor)
          </button>
          <button
            type="button"
            onClick={onResetPortfolio}
            className="rounded-md border border-[#334155] bg-[#161F30] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#EF4444] hover:text-[#FCA5A5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Reset Paper Portfolio
          </button>
        </div>
      </div>

      {watchdogFeedback && (
        <div className="rounded-lg border border-[#0EA5E9]/40 bg-[#0EA5E9]/10 px-4 py-2.5 text-xs font-mono text-[#BAE6FD]">
          {watchdogFeedback}
        </div>
      )}

      {/* Portfolio KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 border border-[#1F2937] bg-[#111827] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#1F2937]">
        <div className="p-4">
          <div className="text-xs text-[#94A3B8]">Deployed Capital</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-[#F1F5F9] tabular-nums">
            ${totalNotional.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 font-mono text-xs text-[#64748B] tabular-nums">
            {deployedPct.toFixed(1)}% of ${config.accountEquity.toLocaleString('en-US')} equity
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#94A3B8]">Open Unrealized P&amp;L</div>
          <div
            className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
              totalUnrealized >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {totalUnrealized >= 0 ? '+' : ''}${totalUnrealized.toFixed(2)}
          </div>
          <div className="mt-1 text-xs text-[#64748B]">Mark-to-simulated live price</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-[#94A3B8]">Watchdog Tracked Fractional</div>
          <div className="mt-1.5 font-mono text-xl font-semibold text-[#F1F5F9] tabular-nums">
            {fractionalPositions.length} Fractional / {positions.length} Total
          </div>
          <div className="mt-1 font-mono text-xs text-[#64748B] tabular-nums">
            {Math.max(0, config.maxOpenPositions - positions.length)} of {config.maxOpenPositions} slots open
          </div>
        </div>
      </section>

      {positions.length === 0 ? (
        <section className="border border-[#1F2937] bg-[#111827] rounded-lg p-12 text-center">
          <h3 className="text-base font-semibold text-[#F1F5F9]">No Open Paper Positions</h3>
          <p className="mt-2 max-w-md mx-auto text-xs text-[#94A3B8] leading-relaxed">
            Disable Dry-Run mode in Risk Sandbox and submit an approved setup from Watchlist &amp; Scanner to open tracked paper positions with native brackets or --monitor fractional watchdog protection.
          </p>
          <button
            type="button"
            onClick={onNavigateScanner}
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-[#090D16] hover:bg-[#38BDF8] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Return to Watchlist Scanner
          </button>
        </section>
      ) : (
        <section className="border border-[#1F2937] bg-[#111827] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1F2937] text-xs font-medium text-[#64748B]">
                  <th className="py-2.5 pl-5 pr-3">Ticker</th>
                  <th className="py-2.5 px-3 text-right">Shares</th>
                  <th className="py-2.5 px-3 text-right">Entry</th>
                  <th className="py-2.5 px-3 text-right">Mark Price</th>
                  <th className="py-2.5 px-3 text-right">Stop Loss</th>
                  <th className="py-2.5 px-3 text-right">Take Profit</th>
                  <th className="py-2.5 px-3">Protection</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Simulate Exit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2937] text-xs font-mono tabular-nums">
                {positions.map((pos) => {
                  const slBreached = pos.currentPrice <= pos.stopLossPrice;
                  const tpBreached = pos.currentPrice >= pos.takeProfitPrice;
                  return (
                    <tr key={pos.id} className="hover:bg-[#161F30]/50">
                      <td className="py-3 pl-5 pr-3">
                        <div className="font-semibold text-[#F1F5F9]">{pos.ticker}</div>
                        <div className="font-sans text-[11px] text-[#64748B] truncate max-w-[180px]">
                          {pos.catalystType} · conv {pos.conviction.toFixed(2)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right text-[#F1F5F9]">{pos.shares}</td>
                      <td className="py-3 px-3 text-right text-[#94A3B8]">${pos.entryPrice.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right">
                        <input
                          type="number"
                          step="0.5"
                          min="0.01"
                          value={pos.currentPrice}
                          onChange={(e) =>
                            onUpdatePositionPrice(pos.id, Math.max(0.01, Number(e.target.value) || pos.entryPrice))
                          }
                          aria-label={`Simulated mark price for ${pos.ticker}`}
                          className={`w-24 rounded border bg-[#090D16] px-2 py-1 text-right text-xs font-mono tabular-nums focus:outline-none ${
                            slBreached
                              ? 'border-[#EF4444] text-[#EF4444]'
                              : tpBreached
                                ? 'border-[#10B981] text-[#10B981]'
                                : 'border-[#1F2937] text-[#F1F5F9] focus:border-[#0EA5E9]'
                          }`}
                        />
                      </td>
                      <td className="py-3 px-3 text-right text-[#EF4444]">${pos.stopLossPrice.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right text-[#10B981]">${pos.takeProfitPrice.toFixed(2)}</td>
                      <td className="py-3 px-3 text-[#94A3B8]">
                        {pos.orderStyle === 'BRACKET' ? 'Native Bracket' : 'Watchdog (--monitor)'}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onClosePosition(pos.id, 'TP')}
                            className="inline-flex items-center gap-1 rounded border border-[#10B981]/40 bg-[#10B981]/10 px-2 py-1 text-[11px] text-[#10B981] hover:bg-[#10B981]/20 cursor-pointer"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Hit TP
                          </button>
                          <button
                            type="button"
                            onClick={() => onClosePosition(pos.id, 'SL')}
                            className="inline-flex items-center gap-1 rounded border border-[#EF4444]/40 bg-[#EF4444]/10 px-2 py-1 text-[11px] text-[#EF4444] hover:bg-[#EF4444]/20 cursor-pointer"
                          >
                            <XCircle className="h-3 w-3" />
                            Hit SL
                          </button>
                          <button
                            type="button"
                            onClick={() => onClosePosition(pos.id, 'MARKET')}
                            className="rounded border border-[#334155] bg-[#161F30] px-2 py-1 text-[11px] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
