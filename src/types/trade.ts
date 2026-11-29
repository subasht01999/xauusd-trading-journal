export type Direction = 'Long' | 'Short';
export type Outcome = 'Win' | 'Loss' | 'Breakeven';
export type OutcomeChoice = 'TP' | 'SL' | 'BE' | 'Custom';
export type TabKey = 'trades' | 'streaks' | 'equity' | 'calendar';
export type JournalMode = 'Real' | 'BackTest';
export type TradeCategory = 'Current' | 'Past';

export const CHECKLIST_ITEMS = [
  'Direction',
  'POI',
  'Liquidity Sweep',
  'LTF Structure',
  'LTF POI',
  'Volume Profile',
  'Support & Resistance Box',
  'VWAP',
  'Risk Management (Max 70 Pips SL)',
] as const;

export type ChecklistItem = (typeof CHECKLIST_ITEMS)[number];

export interface Trade {
  id: string;
  date: string; // ISO YYYY-MM-DDTHH:mm
  pair: 'XAUUSD';
  mode: JournalMode;
  tradeCategory: TradeCategory;
  direction: Direction;
  setup: string;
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
  notes: string;
  imageDriveFileId?: string;
  imageFileName?: string;
  imageDriveUrl?: string;
  localImageDataUrl?: string;
}

export interface JournalSettings {
  defaultLotSize: number;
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
  avgRiskDollars: number;
  currentStreak: StreakInfo | null;
  streaks: StreakInfo[];
  equityCurve: EquityPoint[];
  setupStats: SetupStats[];
  avgWinStreakLen: number;
  avgLossStreakLen: number;
}
