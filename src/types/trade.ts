export type Direction = 'Long' | 'Short';
export type Outcome = 'Win' | 'Loss' | 'Breakeven';
export type OutcomeChoice = 'TP' | 'SL' | 'BE' | 'Custom';
export type TabKey = 'trades' | 'streaks' | 'equity' | 'calendar';
export type JournalMode = 'Real' | 'BackTest';
export type RealAccountKey = '25k' | '6k' | '5k' | 'new';
export type TradeCategory = 'Current' | 'Past';
export type TradingSession = 'Asia' | 'London' | 'NY AM' | 'NY PM';

export const SESSION_OPTIONS: readonly TradingSession[] = [
  'Asia',
  'London',
  'NY AM',
  'NY PM',
] as const;

export const CONFLUENCE_CHECKLIST_ITEMS = [
  'Direction',
  'POI',
  'Liquidity Sweep',
  'LTF Structure',
  'LTF POI',
  'Volume Profile',
  'Support & Resistance Box',
  'VWAP',
] as const;

export const RISK_MANAGEMENT_ITEMS = [
  'Risk less than 1%',
  'Daily limit max 2.5% risk',
  'Max 70 Pips SL',
] as const;

export const CHECKLIST_ITEMS = [
  ...CONFLUENCE_CHECKLIST_ITEMS,
  ...RISK_MANAGEMENT_ITEMS,
] as const;

export const MISTAKE_PRESETS = [
  'None',
  'FOMO / Early Entry',
  'Moved SL',
  'Over-risked (>1%)',
  'Counter-trend',
  'Revenge Trade',
  'Skipped Checklist',
] as const;

export interface RealAccountOption {
  key: RealAccountKey;
  label: string;
  sheetName: string;
  defaultBalance: number;
}

export const REAL_ACCOUNTS: readonly RealAccountOption[] = [
  { key: '25k', label: '25k', sheetName: 'Real_25k', defaultBalance: 25000 },
  { key: '6k', label: '6k', sheetName: 'Real_6k', defaultBalance: 6000 },
  { key: '5k', label: '5k', sheetName: 'Real_5k', defaultBalance: 5000 },
  {
    key: 'new',
    label: 'New Account',
    sheetName: 'Real_New',
    defaultBalance: 10000,
  },
] as const;

export interface Trade {
  id: string;
  date: string; // ISO YYYY-MM-DDTHH:mm
  pair: 'XAUUSD';
  mode: JournalMode;
  accountKey: RealAccountKey;
  tradeCategory: TradeCategory;
  direction: Direction;
  setup: string; // Session: Asia | London | NY AM | NY PM
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  exitPrice: number;
  lotSize: number;
  slPips: number;
  plannedRRR: number;
  outcomeChoice?: OutcomeChoice;
  riskAmount: number;
  rMultiple: number;
  pnl: number;
  checklist: string[];
  mistakes: string;
  notes: string;
  imageDriveFileId?: string;
  imageFileName?: string;
  imageDriveUrl?: string;
  localImageDataUrl?: string;
}

export interface JournalSettings {
  defaultLotSize: number;
  newAccountBalance: number;
  backTestBalance: number;
  currency: string;
  googleClientId: string;
  spreadsheetId: string;
  spreadsheetUrl?: string;
  spreadsheetTitle: string;
  driveFolderId?: string;
  screenshotsFolderId?: string;
  driveFileName: string;
  driveFileId?: string;
  autoSyncGoogle: boolean;
}

export interface StreakInfo {
  type: 'Win' | 'Loss';
  count: number;
  totalR: number;
  startDate: string;
  endDate: string;
  trades: Trade[];
}

export interface EquityPoint {
  index: number;
  tradeId: string;
  date: string;
  pair: string;
  setup: string;
  tradeR: number;
  tradePnl: number;
  cumulativeR: number;
  cumulativePnl: number;
  drawdownR: number;
  peakR: number;
}

export interface SetupStats {
  setup: string;
  trades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;
  totalR: number;
  totalPnl: number;
  avgR: number;
  profitFactor: number;
}

export interface JournalAnalytics {
  totalTrades: number;
  wins: number;
  losses: number;
  breakevens: number;
  winRate: number;
  expectedR: number;
  avgWinR: number;
  avgLossR: number;
  rrrRatio: number;
  breakevenWinRate: number;
  bestTradeR: number;
  worstTradeR: number;
  totalR: number;
  profitFactor: number;
  maxDrawdownR: number;
  maxWinStreakCount: number;
  maxWinStreakR: number;
  maxLossStreakCount: number;
  maxLossStreakR: number;
  actualTotalPnl: number;
  accountBalanceStart: number;
  accountBalanceCurrent: number;
  accountReturnPct: number;
  avgRiskDollars: number;
  currentStreak: StreakInfo | null;
  streaks: StreakInfo[];
  equityCurve: EquityPoint[];
  setupStats: SetupStats[];
  avgWinStreakLen: number;
  avgLossStreakLen: number;
}
