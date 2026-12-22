import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Search, Trash2 } from 'lucide-react';
import type { AuditEntry } from '../types/trading';

interface AuditLedgerViewProps {
  entries: AuditEntry[];
  onClearLedger: () => void;
  onNavigateScanner: () => void;
}

type OutcomeFilter = 'ALL' | 'EXECUTED' | 'HOLD' | 'REJECTED' | 'FILTERED';

export function AuditLedgerView({
  entries,
  onClearLedger,
  onNavigateScanner,
}: AuditLedgerViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<OutcomeFilter>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (
        filter === 'EXECUTED' &&
        !['DRY_RUN_LOGGED', 'PAPER_EXECUTED', 'POSITION_CLOSED', 'WATCHDOG_EXIT'].includes(
          entry.outcome,
        )
      ) {
        return false;
      }
      if (filter === 'HOLD' && entry.outcome !== 'GEMINI_HOLD') return false;
      if (filter === 'REJECTED' && !['RISK_REJECTED', 'API_ERROR'].includes(entry.outcome)) return false;
      if (filter === 'FILTERED' && entry.outcome !== 'FILTERED_LOCAL') return false;

      if (!q) return true;
      return (
        entry.ticker.toLowerCase().includes(q) ||
        entry.outcome.toLowerCase().includes(q) ||
        entry.note.toLowerCase().includes(q) ||
        (entry.orderId ?? '').toLowerCase().includes(q)
      );
    });
  }, [entries, filter, searchQuery]);

  const exportJsonl = () => {
    const body = filteredEntries.map((e) => JSON.stringify(e)).join('\n');
    const blob = new Blob([body], { type: 'application/x-ndjson' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinel_audit_${new Date().toISOString().slice(0, 10)}.jsonl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    const header = [
      'timestamp',
      'ticker',
      'mode',
      'pre_filter_passed',
      'close_price',
      'adx14',
      'atr14',
      'rvol',
      'action',
      'conviction',
      'outcome',
      'order_id',
      'note',
    ];
    const rows = filteredEntries.map((e) => [
      e.timestamp,
      e.ticker,
      e.mode,
      String(e.preFilterPassed),
      e.closePrice.toFixed(2),
      e.adx14.toFixed(1),
      e.atr14.toFixed(2),
      e.relativeVolume.toFixed(2),
      e.decision?.action ?? '',
      e.decision ? e.decision.conviction.toFixed(2) : '',
      e.outcome,
      e.orderId ?? '',
      `"${(e.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sentinel_audit_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const outcomeColor = (outcome: AuditEntry['outcome']) => {
    switch (outcome) {
      case 'PAPER_EXECUTED':
      case 'DRY_RUN_LOGGED':
        return 'text-[#10B981]';
      case 'GEMINI_HOLD':
      case 'POSITION_CLOSED':
      case 'WATCHDOG_EXIT':
        return 'text-[#F59E0B]';
      case 'RISK_REJECTED':
      case 'API_ERROR':
        return 'text-[#EF4444]';
      default:
        return 'text-[#64748B]';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">
            Queryable Audit Ledger (SQLite Schema Mirror)
          </h2>
          <p className="text-xs text-[#94A3B8] mt-1">
            Records every market snapshot, sanitized Gemini prompt, structured TradeDecision, deterministic RiskVerdict, and simulated broker order ID.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#334155] bg-[#161F30] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#0EA5E9] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={filteredEntries.length === 0}
            onClick={exportJsonl}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#334155] bg-[#161F30] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#0EA5E9] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSONL
          </button>
          <button
            type="button"
            disabled={entries.length === 0}
            onClick={onClearLedger}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#334155] bg-[#161F30] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:border-[#EF4444] hover:text-[#FCA5A5] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Search & Segmented Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ticker, order ID, or audit note..."
            className="w-full rounded-md border border-[#1F2937] bg-[#111827] pl-9 pr-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#0EA5E9] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-md border border-[#1F2937] bg-[#111827] p-1">
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'EXECUTED', label: 'Executed' },
              { id: 'HOLD', label: 'Hold' },
              { id: 'REJECTED', label: 'Rejected' },
              { id: 'FILTERED', label: 'Filtered' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#161F30] text-[#F1F5F9]'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredEntries.length === 0 ? (
        <section className="border border-[#1F2937] bg-[#111827] rounded-lg p-12 text-center">
          <h3 className="text-base font-semibold text-[#F1F5F9]">No Audit Evaluations Logged Yet</h3>
          <p className="mt-2 max-w-md mx-auto text-xs text-[#94A3B8] leading-relaxed">
            Run a watchlist scan or analyze an individual ticker with Gemini to populate structured audit records matching the Python SQLite schema.
          </p>
          <button
            type="button"
            onClick={onNavigateScanner}
            className="mt-5 rounded-md bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-[#090D16] hover:bg-[#38BDF8] transition-colors cursor-pointer"
          >
            Go to Watchlist Scanner
          </button>
        </section>
      ) : (
        <section className="border border-[#1F2937] bg-[#111827] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#1F2937] text-xs font-medium text-[#64748B]">
                  <th className="py-2.5 pl-4 pr-2 w-8" />
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Ticker</th>
                  <th className="py-2.5 px-3">Mode</th>
                  <th className="py-2.5 px-3 text-right">Close</th>
                  <th className="py-2.5 px-3">Gemini Action</th>
                  <th className="py-2.5 px-3">Outcome</th>
                  <th className="py-2.5 pl-3 pr-5">Order ID / Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2937] text-xs font-mono tabular-nums">
                {filteredEntries.map((entry) => {
                  const isExpanded = expandedId === entry.id;
                  return (
                    <Fragment key={entry.id}>
                      <tr
                        onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                        className="cursor-pointer hover:bg-[#161F30]/60 transition-colors"
                      >
                        <td className="py-2.5 pl-4 pr-2 text-[#64748B]">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[#94A3B8] whitespace-nowrap">
                          {new Date(entry.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#F1F5F9]">{entry.ticker}</td>
                        <td className="py-2.5 px-3 text-[#94A3B8]">{entry.mode}</td>
                        <td className="py-2.5 px-3 text-right text-[#F1F5F9]">
                          ${entry.closePrice.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-[#F1F5F9]">
                          {entry.decision
                            ? `${entry.decision.action} (${entry.decision.conviction.toFixed(2)})`
                            : 'Skipped'}
                        </td>
                        <td className={`py-2.5 px-3 font-medium ${outcomeColor(entry.outcome)}`}>
                          {entry.outcome}
                        </td>
                        <td className="py-2.5 pl-3 pr-5 font-sans text-[#94A3B8] max-w-xs truncate">
                          {entry.orderId ? `${entry.orderId} · ` : ''}
                          {entry.note}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[#090D16]">
                          <td colSpan={8} className="p-5">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                              <div>
                                <div className="text-xs font-sans font-semibold text-[#94A3B8] mb-2">
                                  Sanitized Gemini Prompt Payload
                                </div>
                                <pre className="max-h-56 overflow-auto rounded border border-[#1F2937] bg-[#111827] p-3 text-[11px] text-[#94A3B8] whitespace-pre-wrap">
                                  {entry.sanitizedPrompt ??
                                    'Gemini API call skipped by deterministic local pre-filter.'}
                                </pre>
                              </div>
                              <div>
                                <div className="text-xs font-sans font-semibold text-[#94A3B8] mb-2">
                                  Structured TradeDecision &amp; RiskVerdict JSON
                                </div>
                                <pre className="max-h-56 overflow-auto rounded border border-[#1F2937] bg-[#111827] p-3 text-[11px] text-[#CBD5E1] whitespace-pre-wrap">
                                  {JSON.stringify(
                                    {
                                      decision: entry.decision,
                                      risk_verdict: entry.riskVerdict,
                                      order_id: entry.orderId,
                                    },
                                    null,
                                    2,
                                  )}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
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
