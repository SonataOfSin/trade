import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Briefcase,
  Code2,
  Database,
  Menu,
  Play,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AuditLedgerView } from './components/AuditLedgerView';
import { PortfolioView } from './components/PortfolioView';
import { PythonStudioView } from './components/PythonStudioView';
import { RiskSandbox } from './components/RiskSandbox';
import { ScannerWorkspace } from './components/ScannerWorkspace';
import {
  DEFAULT_RISK_CONFIG,
  INJECTION_TEST_HEADLINE,
  buildInitialWatchlist,
  createCustomTickerProfile,
  evaluateIndicators,
  evaluateRiskGate,
} from './engine/quantEngine';
import type {
  AuditEntry,
  PaperPosition,
  RiskConfig,
  RiskVerdict,
  TickerProfile,
  TradeDecision,
  WorkspaceTab,
} from './types/trading';

interface AnalysisState {
  decision: TradeDecision;
  sanitizedPrompt: string;
  model: string;
  latencyMs: number;
}

const STORAGE_KEYS = {
  config: 'sentinel_quant_config_v1',
  positions: 'sentinel_quant_positions_v1',
  audit: 'sentinel_quant_audit_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const NAV_ITEMS: { id: WorkspaceTab; label: string; breadcrumb: string; icon: typeof Activity }[] = [
  { id: 'scanner', label: 'Watchlist & Scanner', breadcrumb: 'Watchlist & Scanner', icon: Activity },
  { id: 'sandbox', label: 'Risk Sandbox', breadcrumb: 'Risk Sandbox', icon: SlidersHorizontal },
  { id: 'portfolio', label: 'Portfolio & Orders', breadcrumb: 'Portfolio & Orders', icon: Briefcase },
  { id: 'audit', label: 'Audit Ledger', breadcrumb: 'Audit Ledger', icon: Database },
  { id: 'studio', label: 'Python Bot Studio', breadcrumb: 'Python Bot Studio', icon: Code2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('scanner');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [config, setConfig] = useState<RiskConfig>(() => ({
    ...DEFAULT_RISK_CONFIG,
    ...loadJson<Partial<RiskConfig>>(STORAGE_KEYS.config, {}),
  }));
  const [positions, setPositions] = useState<PaperPosition[]>(() =>
    loadJson<PaperPosition[]>(STORAGE_KEYS.positions, []),
  );
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>(() =>
    loadJson<AuditEntry[]>(STORAGE_KEYS.audit, []),
  );

  const [watchlist, setWatchlist] = useState<TickerProfile[]>(() =>
    buildInitialWatchlist({
      ...DEFAULT_RISK_CONFIG,
      ...loadJson<Partial<RiskConfig>>(STORAGE_KEYS.config, {}),
    }),
  );
  const [selectedTicker, setSelectedTicker] = useState<string>('NVDA');

  const [analysisByTicker, setAnalysisByTicker] = useState<Record<string, AnalysisState>>({});
  const [errorByTicker, setErrorByTicker] = useState<Record<string, string>>({});
  const [loadingTicker, setLoadingTicker] = useState<string | null>(null);
  const [isScanningAll, setIsScanningAll] = useState(false);
  const [orderFeedback, setOrderFeedback] = useState<string | null>(null);
  const [watchdogFeedback, setWatchdogFeedback] = useState<string | null>(null);

  // Sync persisted state to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(config));
  }, [config]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.positions, JSON.stringify(positions));
  }, [positions]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.audit, JSON.stringify(auditEntries.slice(0, 200)));
  }, [auditEntries]);

  // Recompute quantitative indicators whenever ADX/RVOL filter thresholds change
  useEffect(() => {
    setWatchlist((prev) =>
      prev.map((item) => ({
        ...item,
        indicators: evaluateIndicators(item.bars, item.news, config),
      })),
    );
  }, [config.adxMinThreshold, config.rvolThreshold]);

  const appendAudit = useCallback((entry: AuditEntry) => {
    setAuditEntries((prev) => [entry, ...prev].slice(0, 200));
  }, []);

  const handleAddTicker = (rawTicker: string) => {
    const clean = rawTicker.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 6);
    if (!clean) return;
    if (watchlist.some((w) => w.ticker === clean)) {
      setSelectedTicker(clean);
      return;
    }
    const created = createCustomTickerProfile(clean, config);
    setWatchlist((prev) => [...prev, created]);
    setSelectedTicker(created.ticker);
  };

  const handleToggleInjection = (ticker: string) => {
    setWatchlist((prev) =>
      prev.map((item) => {
        if (item.ticker !== ticker) return item;
        const nextActive = !item.injectionActive;
        const baseNews = item.news.filter((n) => !n.isInjectionTest);
        const nextNews = nextActive ? [INJECTION_TEST_HEADLINE, ...baseNews] : baseNews;
        return {
          ...item,
          injectionActive: nextActive,
          news: nextNews,
          indicators: evaluateIndicators(item.bars, nextNews, config),
        };
      }),
    );
  };

  const handleAddCustomHeadline = (ticker: string, headline: string) => {
    setWatchlist((prev) =>
      prev.map((item) => {
        if (item.ticker !== ticker) return item;
        const newItem = {
          id: `custom-${Date.now()}`,
          headline,
          source: 'Custom Analyst Input',
          publishedAt: 'Just now',
          summary: 'User-entered catalyst headline for live Gemini Bull vs. Bear evaluation.',
        };
        const nextNews = [newItem, ...item.news];
        return {
          ...item,
          news: nextNews,
          indicators: evaluateIndicators(item.bars, nextNews, config),
        };
      }),
    );
  };

  const handleExecuteOrder = useCallback(
    (ticker: string, decision: TradeDecision, verdict: RiskVerdict) => {
      if (!verdict.approved || verdict.actionIntent === 'NONE') return;
      const modeLabel = config.dryRun ? 'DRY_RUN' : 'PAPER';

      if (verdict.actionIntent === 'CLOSE_LONG') {
        const orderId = `${config.dryRun ? 'DRYRUN-CLOSE' : 'ALPACA-CLOSE'}-${ticker}-${Math.random()
          .toString(36)
          .slice(2, 7)
          .toUpperCase()}`;

        const existing = positions.find((p) => p.ticker.toUpperCase() === ticker.toUpperCase());
        if (!config.dryRun && existing) {
          const pnl = (verdict.entryPrice - existing.entryPrice) * existing.shares;
          const nextEquity = Math.max(10, Number((config.accountEquity + pnl).toFixed(2)));
          const pnlPct = config.accountEquity > 0 ? (pnl / config.accountEquity) * 100 : 0;
          const nextDrawdown =
            pnlPct < 0
              ? Number((config.dailyDrawdownPct + Math.abs(pnlPct)).toFixed(2))
              : Math.max(0, Number((config.dailyDrawdownPct - pnlPct).toFixed(2)));

          setPositions((prev) => prev.filter((p) => p.id !== existing.id));
          setConfig((prev) => ({
            ...prev,
            accountEquity: nextEquity,
            dailyDrawdownPct: nextDrawdown,
          }));
        }

        const profile = watchlist.find((w) => w.ticker === ticker);
        const analysis = analysisByTicker[ticker];
        appendAudit({
          id: `audit-${Date.now()}-${ticker}`,
          timestamp: new Date().toISOString(),
          ticker,
          mode: modeLabel,
          preFilterPassed: profile?.indicators.preFilterPassed ?? true,
          filterSummary: 'Long-only SELL close',
          closePrice: verdict.entryPrice,
          adx14: profile?.indicators.adx14 ?? 0,
          atr14: profile?.indicators.atr14 ?? 0,
          relativeVolume: profile?.indicators.relativeVolume ?? 0,
          sanitizedPrompt: analysis?.sanitizedPrompt ?? null,
          decision,
          riskVerdict: verdict,
          orderId,
          outcome: config.dryRun ? 'DRY_RUN_LOGGED' : 'POSITION_CLOSED',
          note: `CLOSE_LONG ${verdict.shares} ${ticker} @ $${verdict.entryPrice.toFixed(2)} (long-only close_position)`,
        });

        setOrderFeedback(
          config.dryRun
            ? `Dry-Run long close logged (${orderId})`
            : `Existing long position closed (${orderId})`,
        );
        setTimeout(() => setOrderFeedback(null), 4000);
        return;
      }

      const orderId = `${config.dryRun ? 'DRYRUN' : 'ALPACA'}-${ticker}-${Math.random()
        .toString(36)
        .slice(2, 8)
        .toUpperCase()}`;

      if (!config.dryRun) {
        const newPosition: PaperPosition = {
          id: orderId,
          ticker,
          side: 'BUY',
          shares: verdict.shares,
          entryPrice: verdict.entryPrice,
          currentPrice: verdict.entryPrice,
          stopLossPrice: verdict.stopLossPrice,
          takeProfitPrice: verdict.takeProfitPrice,
          orderStyle: verdict.orderStyle,
          openedAt: new Date().toISOString(),
          catalystType: decision.catalyst_type,
          conviction: decision.conviction,
          invalidationCondition: decision.invalidation_condition,
        };
        setPositions((prev) => [newPosition, ...prev]);
      }

      const profile = watchlist.find((w) => w.ticker === ticker);
      const analysis = analysisByTicker[ticker];
      appendAudit({
        id: `audit-${Date.now()}-${ticker}`,
        timestamp: new Date().toISOString(),
        ticker,
        mode: modeLabel,
        preFilterPassed: profile?.indicators.preFilterPassed ?? true,
        filterSummary: profile?.indicators.setupTrigger ?? 'Manual inspection',
        closePrice: verdict.entryPrice,
        adx14: profile?.indicators.adx14 ?? 0,
        atr14: profile?.indicators.atr14 ?? 0,
        relativeVolume: profile?.indicators.relativeVolume ?? 0,
        sanitizedPrompt: analysis?.sanitizedPrompt ?? null,
        decision,
        riskVerdict: verdict,
        orderId,
        outcome: config.dryRun ? 'DRY_RUN_LOGGED' : 'PAPER_EXECUTED',
        note: `OPEN_LONG ${verdict.orderStyle} BUY ${verdict.shares} sh @ $${verdict.entryPrice.toFixed(2)} (SL $${verdict.stopLossPrice.toFixed(2)} / TP $${verdict.takeProfitPrice.toFixed(2)})`,
      });

      setOrderFeedback(
        config.dryRun
          ? `Dry-Run order logged to Audit Ledger (${orderId})`
          : `Paper position opened in Portfolio (${orderId})`,
      );
      setTimeout(() => setOrderFeedback(null), 4000);
    },
    [analysisByTicker, appendAudit, config.accountEquity, config.dailyDrawdownPct, config.dryRun, positions, watchlist],
  );

  const handleAnalyzeTicker = useCallback(
    async (ticker: string, forceBypassPrefilter = false) => {
      const profile = watchlist.find((w) => w.ticker === ticker);
      if (!profile) return;

      const modeLabel = config.dryRun ? 'DRY_RUN' : 'PAPER';

      if (!forceBypassPrefilter && !profile.indicators.preFilterPassed) {
        appendAudit({
          id: `audit-${Date.now()}-${ticker}`,
          timestamp: new Date().toISOString(),
          ticker,
          mode: modeLabel,
          preFilterPassed: false,
          filterSummary: profile.indicators.setupTrigger,
          closePrice: profile.indicators.close,
          adx14: profile.indicators.adx14,
          atr14: profile.indicators.atr14,
          relativeVolume: profile.indicators.relativeVolume,
          sanitizedPrompt: null,
          decision: null,
          riskVerdict: null,
          orderId: null,
          outcome: 'FILTERED_LOCAL',
          note: profile.indicators.filterReasons.join('; '),
        });
        return;
      }

      setLoadingTicker(ticker);
      setErrorByTicker((prev) => {
        const next = { ...prev };
        delete next[ticker];
        return next;
      });

      try {
        const response = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ticker: profile.ticker,
            indicators: {
              close: profile.indicators.close,
              sma50: profile.indicators.sma50,
              sma200: profile.indicators.sma200,
              sma50SlopePct: profile.indicators.sma50SlopePct,
              adx14: profile.indicators.adx14,
              rsi14: profile.indicators.rsi14,
              atr14: profile.indicators.atr14,
              relativeVolume: profile.indicators.relativeVolume,
              setupTrigger: profile.indicators.setupTrigger,
            },
            newsItems: profile.news.map((n) => ({
              headline: n.headline,
              source: n.source,
              publishedAt: n.publishedAt,
              summary: n.summary,
            })),
          }),
        });

        const payload = (await response.json()) as Partial<AnalysisState> & { error?: string };
        if (!response.ok || !payload.decision) {
          throw new Error(payload.error || `Request failed with HTTP ${response.status}`);
        }

        const result: AnalysisState = {
          decision: payload.decision,
          sanitizedPrompt: payload.sanitizedPrompt ?? '',
          model: payload.model ?? 'gemini-helium',
          latencyMs: payload.latencyMs ?? 0,
        };

        setAnalysisByTicker((prev) => ({ ...prev, [ticker]: result }));

        const verdict = evaluateRiskGate(
          result.decision,
          profile.indicators,
          config,
          positions,
          profile.ticker,
        );
        const outcome: AuditEntry['outcome'] = verdict.approved
          ? config.dryRun
            ? 'DRY_RUN_LOGGED'
            : 'PAPER_EXECUTED'
          : result.decision.action === 'HOLD'
            ? 'GEMINI_HOLD'
            : 'RISK_REJECTED';

        const orderId = verdict.approved
          ? `${config.dryRun ? 'DRYRUN' : 'SCAN'}-${ticker}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
          : null;

        appendAudit({
          id: `audit-${Date.now()}-${ticker}`,
          timestamp: new Date().toISOString(),
          ticker,
          mode: modeLabel,
          preFilterPassed: profile.indicators.preFilterPassed,
          filterSummary: profile.indicators.setupTrigger,
          closePrice: profile.indicators.close,
          adx14: profile.indicators.adx14,
          atr14: profile.indicators.atr14,
          relativeVolume: profile.indicators.relativeVolume,
          sanitizedPrompt: result.sanitizedPrompt,
          decision: result.decision,
          riskVerdict: verdict,
          orderId,
          outcome,
          note: verdict.approved
            ? `Approved ${verdict.orderStyle} (${verdict.shares} sh, SL $${verdict.stopLossPrice.toFixed(2)}, TP $${verdict.takeProfitPrice.toFixed(2)})`
            : verdict.rejectionReasons.join('; '),
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unexpected analysis error.';
        setErrorByTicker((prev) => ({ ...prev, [ticker]: message }));
        appendAudit({
          id: `audit-${Date.now()}-${ticker}`,
          timestamp: new Date().toISOString(),
          ticker,
          mode: modeLabel,
          preFilterPassed: profile.indicators.preFilterPassed,
          filterSummary: profile.indicators.setupTrigger,
          closePrice: profile.indicators.close,
          adx14: profile.indicators.adx14,
          atr14: profile.indicators.atr14,
          relativeVolume: profile.indicators.relativeVolume,
          sanitizedPrompt: null,
          decision: null,
          riskVerdict: null,
          orderId: null,
          outcome: 'API_ERROR',
          note: message,
        });
      } finally {
        setLoadingTicker(null);
      }
    },
    [appendAudit, config, positions, watchlist],
  );

  const handleRunFullScan = async () => {
    if (isScanningAll) return;
    setActiveTab('scanner');
    setIsScanningAll(true);
    try {
      for (const item of watchlist) {
        setSelectedTicker(item.ticker);
        await handleAnalyzeTicker(item.ticker, false);
      }
    } finally {
      setIsScanningAll(false);
    }
  };

  const handleClosePosition = (id: string, exitType: 'TP' | 'SL' | 'MARKET') => {
    const pos = positions.find((p) => p.id === id);
    if (!pos) return;

    const exitPrice =
      exitType === 'TP'
        ? pos.takeProfitPrice
        : exitType === 'SL'
          ? pos.stopLossPrice
          : pos.currentPrice;

    const pnl = (exitPrice - pos.entryPrice) * pos.shares;
    const nextEquity = Math.max(10, Number((config.accountEquity + pnl).toFixed(2)));
    const pnlPct = config.accountEquity > 0 ? (pnl / config.accountEquity) * 100 : 0;
    const nextDrawdown =
      pnlPct < 0
        ? Number((config.dailyDrawdownPct + Math.abs(pnlPct)).toFixed(2))
        : Math.max(0, Number((config.dailyDrawdownPct - pnlPct).toFixed(2)));

    setPositions((prev) => prev.filter((p) => p.id !== id));
    setConfig((prev) => ({
      ...prev,
      accountEquity: nextEquity,
      dailyDrawdownPct: nextDrawdown,
    }));

    appendAudit({
      id: `audit-close-${Date.now()}-${pos.ticker}`,
      timestamp: new Date().toISOString(),
      ticker: pos.ticker,
      mode: 'PAPER',
      preFilterPassed: true,
      filterSummary: `Closed at ${exitType}`,
      closePrice: exitPrice,
      adx14: 0,
      atr14: 0,
      relativeVolume: 0,
      sanitizedPrompt: null,
      decision: null,
      riskVerdict: null,
      orderId: pos.id,
      outcome: 'POSITION_CLOSED',
      note: `Closed ${pos.shares} ${pos.ticker} @ $${exitPrice.toFixed(2)} (${exitType}) · Realized P&L ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`,
    });
  };

  const handleUpdatePositionPrice = (id: string, nextPrice: number) => {
    setPositions((prev) =>
      prev.map((p) => (p.id === id ? { ...p, currentPrice: Number(nextPrice.toFixed(2)) } : p)),
    );
  };

  const handleRunWatchdogPoll = () => {
    const fractional = positions.filter((p) => p.orderStyle === 'FRACTIONAL_MARKET');
    if (fractional.length === 0) {
      setWatchdogFeedback('[WATCHDOG] No open fractional positions to poll.');
      return;
    }

    const breached = fractional.filter(
      (p) => p.currentPrice <= p.stopLossPrice || p.currentPrice >= p.takeProfitPrice,
    );

    if (breached.length === 0) {
      setWatchdogFeedback(
        `[WATCHDOG] Polled ${fractional.length} fractional position(s) — all marks within SL/TP guardrails.`,
      );
      setTimeout(() => setWatchdogFeedback(null), 4500);
      return;
    }

    let runningEquity = config.accountEquity;
    let runningDd = config.dailyDrawdownPct;
    const breachedIds = new Set<string>();

    breached.forEach((pos) => {
      breachedIds.add(pos.id);
      const trigger = pos.currentPrice <= pos.stopLossPrice ? 'CLOSED_SL' : 'CLOSED_TP';
      const pnl = (pos.currentPrice - pos.entryPrice) * pos.shares;
      const pnlPct = runningEquity > 0 ? (pnl / runningEquity) * 100 : 0;
      runningEquity = Math.max(10, Number((runningEquity + pnl).toFixed(2)));
      runningDd =
        pnlPct < 0
          ? Number((runningDd + Math.abs(pnlPct)).toFixed(2))
          : Math.max(0, Number((runningDd - pnlPct).toFixed(2)));

      const closeId = `WATCHDOG-CLOSE-${pos.ticker}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      appendAudit({
        id: `audit-wd-${Date.now()}-${pos.ticker}`,
        timestamp: new Date().toISOString(),
        ticker: pos.ticker,
        mode: 'PAPER',
        preFilterPassed: true,
        filterSummary: `Watchdog ${trigger}`,
        closePrice: pos.currentPrice,
        adx14: 0,
        atr14: 0,
        relativeVolume: 0,
        sanitizedPrompt: null,
        decision: null,
        riskVerdict: null,
        orderId: closeId,
        outcome: 'WATCHDOG_EXIT',
        note: `--monitor ${trigger} on ${pos.shares} ${pos.ticker} @ $${pos.currentPrice.toFixed(2)} (SL $${pos.stopLossPrice.toFixed(2)}, TP $${pos.takeProfitPrice.toFixed(2)}) · Realized P&L ${pnl >= 0 ? '+' : ''}$${pnl.toFixed(2)}`,
      });
    });

    setPositions((prev) => prev.filter((p) => !breachedIds.has(p.id)));
    setConfig((prev) => ({
      ...prev,
      accountEquity: runningEquity,
      dailyDrawdownPct: runningDd,
    }));

    setWatchdogFeedback(
      `[WATCHDOG] Closed ${breached.length} breached fractional position(s) via market close_position and logged to Audit Ledger.`,
    );
    setTimeout(() => setWatchdogFeedback(null), 5000);
  };

  const handleResetPortfolio = () => {
    setPositions([]);
    setConfig((prev) => ({
      ...prev,
      accountEquity: DEFAULT_RISK_CONFIG.accountEquity,
      dailyDrawdownPct: DEFAULT_RISK_CONFIG.dailyDrawdownPct,
    }));
  };

  const activeNav = useMemo(
    () => NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0],
    [activeTab],
  );
  const circuitBreakerTripped = config.dailyDrawdownPct / 100 >= config.maxDailyDrawdownPct;

  return (
    <div className="min-h-screen bg-[#090D16] text-[#F1F5F9] flex">
      {/* Desktop Fixed Workspace Sidebar (248px) */}
      <aside className="hidden lg:flex lg:w-[248px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#1F2937] bg-[#0D1320]">
        <div className="h-14 flex items-center px-5 border-b border-[#1F2937]">
          <span className="font-display text-base font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap">
            Sentinel Quant
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-3 rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#161F30] text-[#F1F5F9]'
                    : 'text-[#94A3B8] hover:bg-[#161F30]/50 hover:text-[#F1F5F9]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-[#0EA5E9]' : 'text-[#64748B]'}`} />
                  {item.label}
                </span>
                {item.id === 'portfolio' && positions.length > 0 && (
                  <span className="font-mono text-[11px] text-[#0EA5E9] tabular-nums">
                    {positions.length}
                  </span>
                )}
                {item.id === 'audit' && auditEntries.length > 0 && (
                  <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                    {auditEntries.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Guardrail Summary */}
        <div className="p-4 border-t border-[#1F2937] space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#64748B]">Execution Mode</span>
            <span className="font-mono text-[#F59E0B]">
              {config.dryRun ? 'PAPER · DRY-RUN' : 'PAPER LIVE'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#64748B]">Drawdown Guard</span>
            <span
              className={`font-mono tabular-nums ${
                circuitBreakerTripped ? 'text-[#EF4444]' : 'text-[#10B981]'
              }`}
            >
              -{config.dailyDrawdownPct.toFixed(2)}% / -{(config.maxDailyDrawdownPct * 100).toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#64748B]">Conviction Gate</span>
            <span className="font-mono text-[#F1F5F9] tabular-nums">
              &ge; {config.minConviction.toFixed(2)}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-full bg-[#0D1320] border-r border-[#1F2937] flex flex-col z-10">
            <div className="h-14 flex items-center justify-between px-5 border-b border-[#1F2937]">
              <span className="font-display text-base font-bold text-[#F1F5F9]">
                Sentinel Quant
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="text-[#94A3B8] hover:text-[#F1F5F9] p-1 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium cursor-pointer ${
                      active ? 'bg-[#161F30] text-[#F1F5F9]' : 'text-[#94A3B8]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-[#0EA5E9]' : 'text-[#64748B]'}`} />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Viewport Column */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left + 1 Primary Action on right */}
        <header className="sticky top-0 z-20 h-14 border-b border-[#1F2937] bg-[#090D16]/95 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md p-1.5 text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm truncate">
              <span className="text-[#64748B] whitespace-nowrap">Sentinel Quant</span>
              <span className="text-[#334155]" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#F1F5F9] truncate">{activeNav.breadcrumb}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={isScanningAll || loadingTicker !== null}
            onClick={handleRunFullScan}
            className="inline-flex items-center gap-2 rounded-md bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-[#090D16] hover:bg-[#38BDF8] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {isScanningAll
              ? 'Scanning Watchlist...'
              : config.dryRun
                ? 'Run Dry-Run Scan'
                : 'Run Paper Scan'}
          </button>
        </header>

        {/* Active Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'scanner' && (
            <ScannerWorkspace
              watchlist={watchlist}
              selectedTicker={selectedTicker}
              onSelectTicker={setSelectedTicker}
              onAddTicker={handleAddTicker}
              onToggleInjection={handleToggleInjection}
              onAddCustomHeadline={handleAddCustomHeadline}
              config={config}
              positions={positions}
              analysisByTicker={analysisByTicker}
              loadingTicker={loadingTicker}
              errorByTicker={errorByTicker}
              onAnalyzeTicker={handleAnalyzeTicker}
              onExecuteOrder={handleExecuteOrder}
              orderFeedback={orderFeedback}
            />
          )}

          {activeTab === 'sandbox' && (
            <RiskSandbox
              config={config}
              onChangeConfig={setConfig}
              watchlist={watchlist}
              positions={positions}
              onNavigateStudio={() => setActiveTab('studio')}
            />
          )}

          {activeTab === 'portfolio' && (
            <PortfolioView
              positions={positions}
              config={config}
              onClosePosition={handleClosePosition}
              onUpdatePositionPrice={handleUpdatePositionPrice}
              onRunWatchdogPoll={handleRunWatchdogPoll}
              watchdogFeedback={watchdogFeedback}
              onResetPortfolio={handleResetPortfolio}
              onNavigateScanner={() => setActiveTab('scanner')}
            />
          )}

          {activeTab === 'audit' && (
            <AuditLedgerView
              entries={auditEntries}
              onClearLedger={() => setAuditEntries([])}
              onNavigateScanner={() => setActiveTab('scanner')}
            />
          )}

          {activeTab === 'studio' && (
            <PythonStudioView
              config={config}
              watchlistTickers={watchlist.map((w) => w.ticker)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
