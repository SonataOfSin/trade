import { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, Terminal } from 'lucide-react';
import { generatePythonBotFiles } from '../pythonBot/generator';
import type { RiskConfig } from '../types/trading';

interface PythonStudioViewProps {
  config: RiskConfig;
  watchlistTickers: string[];
}

const QUICKSTART_COMMANDS = `# 1. Unzip and create an isolated Python virtual environment
unzip sentinel-quant-bot.zip -d sentinel-quant-bot
cd sentinel-quant-bot
python3 -m venv .venv
source .venv/bin/activate

# 2. Install pinned production dependencies
pip install -r requirements.txt

# 3. Run deterministic pytest unit tests (no API keys required)
pytest -v

# 4. Configure paper credentials (ALPACA_DATA_FEED=iex works on free paper accounts)
cp .env.example .env
# Edit .env with GEMINI_API_KEY, ALPACA_API_KEY, and ALPACA_SECRET_KEY
python main.py --dry-run

# 5. Enforce SQLite-stored stop-loss & take-profit levels on open fractional positions
python main.py --monitor --monitor-interval 60`;

export function PythonStudioView({ config, watchlistTickers }: PythonStudioViewProps) {
  const files = useMemo(
    () => generatePythonBotFiles(config, watchlistTickers),
    [config, watchlistTickers],
  );

  const [selectedPath, setSelectedPath] = useState<string>(files[0]?.path ?? 'requirements.txt');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [copiedCommands, setCopiedCommands] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopyFile = async (path: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedPath(path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Clipboard fallback unavailable in sandboxed contexts
    }
  };

  const handleCopyCommands = async () => {
    try {
      await navigator.clipboard.writeText(QUICKSTART_COMMANDS);
      setCopiedCommands(true);
      setTimeout(() => setCopiedCommands(false), 1800);
    } catch {
      // Clipboard fallback unavailable
    }
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      const zip = new JSZip();
      files.forEach((file) => {
        zip.file(file.path, file.content);
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sentinel-quant-bot.zip';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Download Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">
            Production Python Trading Bot Repository
          </h2>
          <p className="text-xs text-[#94A3B8] mt-1">
            11 complete, type-hinted modules synced with your current Risk Sandbox settings (google-genai SDK, alpaca-py, Pydantic v2, SQLite audit logger, and pytest suite).
          </p>
        </div>

        <button
          type="button"
          disabled={downloadingZip}
          onClick={handleDownloadZip}
          className="inline-flex items-center gap-2 rounded-md bg-[#0EA5E9] px-4 py-2 text-xs font-semibold text-[#090D16] hover:bg-[#38BDF8] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          {downloadingZip ? 'Packaging ZIP...' : 'Download Python Bot (.zip)'}
        </button>
      </div>

      {/* Data Flow & Risk-Control Architecture Summary */}
      <section className="border border-[#1F2937] bg-[#111827] rounded-lg p-5">
        <h3 className="text-sm font-semibold text-[#F1F5F9] mb-3">
          Data Flow &amp; Risk-Control Architecture Overview
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-xs text-[#94A3B8] leading-relaxed">
          <div>
            <div className="font-semibold text-[#F1F5F9] mb-1">1. Local Quantitative Pre-Filter</div>
            Pulls 250+ daily OHLCV bars via Alpaca <code className="font-mono text-[#E2E8F0]">{config.alpacaDataFeed.toUpperCase()}</code> feed and verifies Close &gt; SMA 50 &gt; SMA 200, positive 20-day slope, ADX &ge; {config.adxMinThreshold}, RVOL or SMA 50 pullback, and fresh news.
          </div>
          <div>
            <div className="font-semibold text-[#F1F5F9] mb-1">2. Public google-genai Debate</div>
            Uses standard <code className="font-mono text-[#E2E8F0]">client.models.generate_content()</code> with Pydantic <code className="font-mono text-[#E2E8F0]">response_schema</code>, Bull vs. Bear debate defaulting to HOLD, and <code className="font-mono text-[#E2E8F0]">&lt;UNTRUSTED_MARKET_TEXT&gt;</code> isolation.
          </div>
          <div>
            <div className="font-semibold text-[#F1F5F9] mb-1">3. Deterministic Risk Gate</div>
            Verifies ticker-symbol match, conviction &ge; {config.minConviction}, long-only SELL closes (no shorting), $1.00 notional floor, {config.atrStopMultiplier}x ATR stops, &ge; {config.minRewardRiskRatio}:1 R:R, and -{(config.maxDailyDrawdownPct * 100).toFixed(1)}% drawdown kill-switch.
          </div>
          <div>
            <div className="font-semibold text-[#F1F5F9] mb-1">4. Paper Broker &amp; --monitor Watchdog</div>
            Submits whole-share <code className="font-mono text-[#E2E8F0]">OrderClass.BRACKET</code> or fractional entries logged to SQLite, where <code className="font-mono text-[#E2E8F0]">main.py --monitor</code> polls live prices and closes breached fractional SL/TP positions.
          </div>
        </div>
      </section>

      {/* Split Code Explorer */}
      <section className="grid grid-cols-1 lg:grid-cols-12 border border-[#1F2937] bg-[#111827] rounded-lg overflow-hidden">
        {/* Left File Tree Navigation */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#1F2937] bg-[#0D1320] p-3">
          <div className="px-2 pb-2 text-xs font-medium text-[#64748B]">
            Project Files ({files.length})
          </div>
          <nav className="space-y-0.5" aria-label="Python bot files">
            {files.map((file) => {
              const active = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`w-full text-left rounded-md px-2.5 py-2 text-xs font-mono transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#161F30] text-[#0EA5E9] font-medium'
                      : 'text-[#94A3B8] hover:bg-[#161F30]/50 hover:text-[#F1F5F9]'
                  }`}
                >
                  <div className="truncate">{file.path}</div>
                  <div className="font-sans text-[11px] text-[#64748B] mt-0.5">
                    {file.category}
                  </div>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Code Viewer */}
        <div className="lg:col-span-9 flex flex-col min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#1F2937] bg-[#111827]">
            <div className="min-w-0">
              <div className="font-mono text-sm font-semibold text-[#F1F5F9]">
                {activeFile.path}
              </div>
              <div className="text-xs text-[#94A3B8] mt-0.5">{activeFile.summary}</div>
            </div>
            <button
              type="button"
              onClick={() => handleCopyFile(activeFile.path, activeFile.content)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#334155] bg-[#161F30] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#0EA5E9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedPath === activeFile.path ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#10B981]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy File
                </>
              )}
            </button>
          </div>

          <pre className="flex-1 max-h-[540px] overflow-auto bg-[#090D16] p-5 font-mono text-xs leading-6 text-[#E2E8F0]">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </section>

      {/* Terminal Quickstart Commands */}
      <section className="border border-[#1F2937] bg-[#111827] rounded-lg overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-[#1F2937]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
            <Terminal className="h-4 w-4 text-[#0EA5E9]" />
            Terminal Setup, Pytest Suite &amp; Safe Dry-Run Commands
          </div>
          <button
            type="button"
            onClick={handleCopyCommands}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#334155] bg-[#161F30] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#0EA5E9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedCommands ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#10B981]" />
                Copied Commands
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Commands
              </>
            )}
          </button>
        </div>
        <pre className="overflow-x-auto bg-[#090D16] p-5 font-mono text-xs leading-6 text-[#CBD5E1]">
          <code>{QUICKSTART_COMMANDS}</code>
        </pre>
      </section>
    </div>
  );
}
