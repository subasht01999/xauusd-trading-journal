export type Direction = 'Long' | 'Short';
export type Outcome = 'Win' | 'Loss' | 'Breakeven';
export type OutcomeChoice = 'TP' | 'SL' | 'BE' | 'Custom';
export type TabKey = 'trades' | 'streaks' | 'equity' | 'calendar';

export interface Trade {
  id: string;
  date: string; // ISO YYYY-MM-DDTHH:mm
  pair: 'XAUUSD';
  direction: Direction;
  setup: string;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  exitPrice: number;
  plannedRRR: number;
  outcomeChoice?: OutcomeChoice;
  riskAmount: number;
  rMultiple: number;
  pnl: number;
  notes: string;
  imageDriveFileId?: string;
  imageFileName?: string;
  imageDriveUrl?: string;
  localImageDataUrl?: string;
}

export interface JournalSettings {
  riskPerTrade: number;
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
  totalReturnAtFixedRisk: number;
  actualTotalPnl: number;
  currentStreak: StreakInfo | null;
  streaks: StreakInfo[];
  equityCurve: EquityPoint[];
  setupStats: SetupStats[];
  avgWinStreakLen: number;
  avgLossStreakLen: number;
}
