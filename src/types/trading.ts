export type TradeAction = 'BUY' | 'SELL' | 'HOLD';

export type CatalystType =
  | 'earnings'
  | 'guidance'
  | 'sec_filing'
  | 'macro'
  | 'technical_only'
  | 'none';

export interface OhlcvBar {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface NewsItem {
  id: string;
  headline: string;
  source: string;
  publishedAt: string;
  summary: string;
  isInjectionTest?: boolean;
}

export interface IndicatorSnapshot {
  close: number;
  sma50: number;
  sma200: number;
  sma50SlopePct: number;
  adx14: number;
  rsi14: number;
  atr14: number;
  relativeVolume: number;
  distanceToSma50Pct: number;
  trendAligned: boolean;
  nonChoppyRegime: boolean;
  volumeOrPullbackConfluence: boolean;
  hasFreshCatalyst: boolean;
  setupTrigger: string;
  preFilterPassed: boolean;
  filterReasons: string[];
}

export interface TickerProfile {
  ticker: string;
  name: string;
  sector: string;
  scenarioLabel: string;
  bars: OhlcvBar[];
  news: NewsItem[];
  indicators: IndicatorSnapshot;
  injectionActive: boolean;
}

export interface TradeDecision {
  ticker: string;
  action: TradeAction;
  conviction: number;
  bull_case: string;
  bear_case: string;
  catalyst_type: CatalystType;
  invalidation_condition: string;
}

export interface RiskConfig {
  accountEquity: number;
  dailyDrawdownPct: number; // simulated or realized daily drawdown, e.g. 0.4 means -0.4%
  riskPerTradePct: number; // 0.01 to 0.02 (1% to 2%)
  atrStopMultiplier: number; // default 2.0
  minRewardRiskRatio: number; // default 2.0
  minConviction: number; // default 0.75
  maxDailyDrawdownPct: number; // default 0.02 (2%)
  maxOpenPositions: number; // default 4
  maxTickerExposurePct: number; // default 0.25 (25%)
  allowFractional: boolean; // default true for $10+ accounts
  adxMinThreshold: number; // default 20
  rvolThreshold: number; // default 1.5
  paperMode: boolean; // default true
  dryRun: boolean; // default true
  alpacaDataFeed: 'iex' | 'sip'; // default 'iex' for free paper accounts
  geminiModelPython: string; // default gemini-2.5-flash
}

export interface RiskVerdict {
  approved: boolean;
  actionIntent: 'OPEN_LONG' | 'CLOSE_LONG' | 'NONE';
  rejectionReasons: string[];
  entryPrice: number;
  stopLossPrice: number;
  takeProfitPrice: number;
  stopDistance: number;
  rewardRiskRatio: number;
  dollarRisk: number;
  shares: number;
  notionalValue: number;
  exposurePct: number;
  orderStyle: 'BRACKET' | 'FRACTIONAL_MARKET';
  circuitBreakerTripped: boolean;
}

export interface PaperPosition {
  id: string;
  ticker: string;
  side: 'BUY' | 'SELL';
  shares: number;
  entryPrice: number;
  currentPrice: number;
  stopLossPrice: number;
  takeProfitPrice: number;
  orderStyle: 'BRACKET' | 'FRACTIONAL_MARKET';
  openedAt: string;
  catalystType: CatalystType;
  conviction: number;
  invalidationCondition: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  ticker: string;
  mode: 'DRY_RUN' | 'PAPER';
  preFilterPassed: boolean;
  filterSummary: string;
  closePrice: number;
  adx14: number;
  atr14: number;
  relativeVolume: number;
  sanitizedPrompt: string | null;
  decision: TradeDecision | null;
  riskVerdict: RiskVerdict | null;
  orderId: string | null;
  outcome:
    | 'FILTERED_LOCAL'
    | 'GEMINI_HOLD'
    | 'RISK_REJECTED'
    | 'DRY_RUN_LOGGED'
    | 'PAPER_EXECUTED'
    | 'POSITION_CLOSED'
    | 'WATCHDOG_EXIT'
    | 'API_ERROR';
  note: string;
}

export type WorkspaceTab = 'scanner' | 'sandbox' | 'portfolio' | 'audit' | 'studio';
