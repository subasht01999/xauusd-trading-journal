import type {
  Direction,
  EquityPoint,
  JournalAnalytics,
  JournalMode,
  JournalSettings,
  Outcome,
  REAL_ACCOUNTS,
  RealAccountKey,
  SetupStats,
  StreakInfo,
  Trade,
} from '../types/trade';

export const XAUUSD_CONTRACT_SIZE = 100;
export const MAX_ALLOWED_SL_PIPS = 70;
export const MAX_TRADE_RISK_PCT = 1.0;
export const MAX_DAILY_RISK_PCT = 2.5;

export function getAccountStartingBalance(
  mode: JournalMode,
  accountKey: RealAccountKey,
  settings: JournalSettings,
  accountsMeta: typeof REAL_ACCOUNTS
): number {
  if (mode === 'BackTest') {
    return settings.backTestBalance > 0 ? settings.backTestBalance : 10000;
  }
  if (accountKey === 'new') {
    return settings.newAccountBalance > 0 ? settings.newAccountBalance : 10000;
  }
  const found = accountsMeta.find((a) => a.key === accountKey);
  return found ? found.defaultBalance : 25000;
}

export function getDailyRiskDollars(
  trades: Trade[],
  datePrefix: string,
  excludeTradeId?: string
): number {
  const day = datePrefix.slice(0, 10);
  if (!day) return 0;
  return trades.reduce((sum, t) => {
    if (excludeTradeId && t.id === excludeTradeId) return sum;
    if (t.date.slice(0, 10) === day) {
      return sum + (Number(t.riskAmount) || 0);
    }
    return sum;
  }, 0);
}

export function getOutcome(rMultiple: number): Outcome {
  if (rMultiple > 0.0001) return 'Win';
  if (rMultiple < -0.0001) return 'Loss';
  return 'Breakeven';
}

export function calculateSlPips(entry: number, sl: number): number {
  if (!Number.isFinite(entry) || !Number.isFinite(sl)) return 0;
  return Math.abs(entry - sl) * 10;
}

export function calculateRiskDollars(
  entry: number,
  sl: number,
  lotSize: number
): number {
  if (
    !Number.isFinite(entry) ||
    !Number.isFinite(sl) ||
    !Number.isFinite(lotSize) ||
    lotSize <= 0
  ) {
    return 0;
  }
  return Math.abs(entry - sl) * lotSize * XAUUSD_CONTRACT_SIZE;
}

export function calculatePnlDollars(
  direction: Direction,
  entry: number,
  exit: number,
  lotSize: number
): number {
  if (
    !Number.isFinite(entry) ||
    !Number.isFinite(exit) ||
    !Number.isFinite(lotSize) ||
    lotSize <= 0
  ) {
    return 0;
  }
  const diff = direction === 'Long' ? exit - entry : entry - exit;
  return diff * lotSize * XAUUSD_CONTRACT_SIZE;
}

export function calculatePlannedRRR(
  direction: Direction,
  entry: number,
  sl: number,
  tp: number
): number | null {
  if (!Number.isFinite(entry) || !Number.isFinite(sl) || !Number.isFinite(tp)) {
    return null;
  }
  const risk = direction === 'Long' ? entry - sl : sl - entry;
  const reward = direction === 'Long' ? tp - entry : entry - tp;
  if (risk <= 0 || reward <= 0) return null;
  return reward / risk;
}

export function calculateRealizedR(
  direction: Direction,
  entry: number,
  sl: number,
  exit: number
): number | null {
  if (!Number.isFinite(entry) || !Number.isFinite(sl) || !Number.isFinite(exit)) {
    return null;
  }
  const risk = direction === 'Long' ? entry - sl : sl - entry;
  if (risk <= 0) return null;
  const move = direction === 'Long' ? exit - entry : entry - exit;
  return move / risk;
}

export function sortTradesChronologically(trades: Trade[]): Trade[] {
  return [...trades].sort((a, b) => {
    const timeDiff = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (timeDiff !== 0) return timeDiff;
    return a.id.localeCompare(b.id);
  });
}

export function computeAnalytics(
  trades: Trade[],
  startingBalance = 25000
): JournalAnalytics {
  const ordered = sortTradesChronologically(trades);
  const totalTrades = ordered.length;
  const safeStartBalance = startingBalance > 0 ? startingBalance : 25000;

  if (totalTrades === 0) {
    return {
      totalTrades: 0,
      wins: 0,
      losses: 0,
      breakevens: 0,
      winRate: 0,
      expectedR: 0,
      avgWinR: 0,
      avgLossR: 0,
      rrrRatio: 0,
      breakevenWinRate: 0,
      bestTradeR: 0,
      worstTradeR: 0,
      totalR: 0,
      profitFactor: 0,
      maxDrawdownR: 0,
      maxWinStreakCount: 0,
      maxWinStreakR: 0,
      maxLossStreakCount: 0,
      maxLossStreakR: 0,
      actualTotalPnl: 0,
      accountBalanceStart: safeStartBalance,
      accountBalanceCurrent: safeStartBalance,
      accountReturnPct: 0,
      avgRiskDollars: 0,
      currentStreak: null,
      streaks: [],
      equityCurve: [],
      setupStats: [],
      avgWinStreakLen: 0,
      avgLossStreakLen: 0,
    };
  }

  let wins = 0;
  let losses = 0;
  let breakevens = 0;
  let grossWinR = 0;
  let grossLossR = 0;
  let totalR = 0;
  let actualTotalPnl = 0;
  let totalRiskDollars = 0;
  let bestTradeR = -Infinity;
  let worstTradeR = Infinity;

  let cumulativeR = 0;
  let cumulativePnl = 0;
  let peakR = 0;
  let maxDrawdownR = 0;

  const equityCurve: EquityPoint[] = [];
  const streaks: StreakInfo[] = [];
  let activeStreak: StreakInfo | null = null;

  const setupMap = new Map<
    string,
    {
      trades: number;
      wins: number;
      losses: number;
      breakevens: number;
      totalR: number;
      totalPnl: number;
      grossWinR: number;
      grossLossR: number;
    }
  >();

  ordered.forEach((trade, idx) => {
    const r = Number(trade.rMultiple) || 0;
    const pnl = Number(trade.pnl) || 0;
    const riskDollars = Number(trade.riskAmount) || 0;
    const outcome = getOutcome(r);

    totalR += r;
    actualTotalPnl += pnl;
    totalRiskDollars += riskDollars;
    if (r > bestTradeR) bestTradeR = r;
    if (r < worstTradeR) worstTradeR = r;

    if (outcome === 'Win') {
      wins += 1;
      grossWinR += r;
    } else if (outcome === 'Loss') {
      losses += 1;
      grossLossR += r;
    } else {
      breakevens += 1;
    }

    cumulativeR += r;
    cumulativePnl += pnl;
    if (cumulativeR > peakR) {
      peakR = cumulativeR;
    }
    const drawdownR = peakR - cumulativeR;
    if (drawdownR > maxDrawdownR) {
      maxDrawdownR = drawdownR;
    }

    equityCurve.push({
      index: idx + 1,
      tradeId: trade.id,
      date: trade.date,
      pair: 'XAUUSD',
      setup: trade.setup || 'Unassigned',
      tradeR: r,
      tradePnl: pnl,
      cumulativeR,
      cumulativePnl,
      drawdownR,
      peakR,
    });

    if (outcome === 'Win' || outcome === 'Loss') {
      if (activeStreak && activeStreak.type === outcome) {
        activeStreak.count += 1;
        activeStreak.totalR += r;
        activeStreak.endDate = trade.date;
        activeStreak.trades.push(trade);
      } else {
        if (activeStreak) streaks.push(activeStreak);
        activeStreak = {
          type: outcome,
          count: 1,
          totalR: r,
          startDate: trade.date,
          endDate: trade.date,
          trades: [trade],
        };
      }
    } else if (activeStreak) {
      streaks.push(activeStreak);
      activeStreak = null;
    }

    const setupKey = trade.setup.trim() || 'Unassigned';
    const existing = setupMap.get(setupKey) ?? {
      trades: 0,
      wins: 0,
      losses: 0,
      breakevens: 0,
      totalR: 0,
      totalPnl: 0,
      grossWinR: 0,
      grossLossR: 0,
    };
    existing.trades += 1;
    existing.totalR += r;
    existing.totalPnl += pnl;
    if (outcome === 'Win') {
      existing.wins += 1;
      existing.grossWinR += r;
    } else if (outcome === 'Loss') {
      existing.losses += 1;
      existing.grossLossR += r;
    } else {
      existing.breakevens += 1;
    }
    setupMap.set(setupKey, existing);
  });

  if (activeStreak) {
    streaks.push(activeStreak);
  }

  const winStreaks = streaks.filter((s) => s.type === 'Win');
  const lossStreaks = streaks.filter((s) => s.type === 'Loss');

  let maxWinStreakCount = 0;
  let maxWinStreakR = 0;
  for (const s of winStreaks) {
    if (
      s.count > maxWinStreakCount ||
      (s.count === maxWinStreakCount && s.totalR > maxWinStreakR)
    ) {
      maxWinStreakCount = s.count;
      maxWinStreakR = s.totalR;
    }
  }

  let maxLossStreakCount = 0;
  let maxLossStreakR = 0;
  for (const s of lossStreaks) {
    if (
      s.count > maxLossStreakCount ||
      (s.count === maxLossStreakCount && s.totalR < maxLossStreakR)
    ) {
      maxLossStreakCount = s.count;
      maxLossStreakR = s.totalR;
    }
  }

  const avgWinStreakLen =
    winStreaks.length > 0
      ? winStreaks.reduce((sum, s) => sum + s.count, 0) / winStreaks.length
      : 0;
  const avgLossStreakLen =
    lossStreaks.length > 0
      ? lossStreaks.reduce((sum, s) => sum + s.count, 0) / lossStreaks.length
      : 0;

  const winRate = (wins / totalTrades) * 100;
  const expectedR = totalR / totalTrades;
  const avgWinR = wins > 0 ? grossWinR / wins : 0;
  const avgLossR = losses > 0 ? grossLossR / losses : 0;
  const absAvgLoss = Math.abs(avgLossR);

  const rrrRatio =
    absAvgLoss > 0 ? avgWinR / absAvgLoss : avgWinR > 0 ? Infinity : 0;

  const breakevenWinRate =
    avgWinR + absAvgLoss > 0
      ? (absAvgLoss / (avgWinR + absAvgLoss)) * 100
      : 0;

  const absGrossLoss = Math.abs(grossLossR);
  const profitFactor =
    absGrossLoss > 0 ? grossWinR / absGrossLoss : grossWinR > 0 ? Infinity : 0;

  const setupStats: SetupStats[] = Array.from(setupMap.entries())
    .map(([setup, data]) => {
      const pf =
        Math.abs(data.grossLossR) > 0
          ? data.grossWinR / Math.abs(data.grossLossR)
          : data.grossWinR > 0
            ? Infinity
            : 0;
      return {
        setup,
        trades: data.trades,
        wins: data.wins,
        losses: data.losses,
        breakevens: data.breakevens,
        winRate: (data.wins / data.trades) * 100,
        totalR: data.totalR,
        totalPnl: data.totalPnl,
        avgR: data.totalR / data.trades,
        profitFactor: pf,
      };
    })
    .sort((a, b) => b.totalR - a.totalR);

  const accountBalanceCurrent = safeStartBalance + actualTotalPnl;
  const accountReturnPct = (actualTotalPnl / safeStartBalance) * 100;

  return {
    totalTrades,
    wins,
    losses,
    breakevens,
    winRate,
    expectedR,
    avgWinR,
    avgLossR,
    rrrRatio,
    breakevenWinRate,
    bestTradeR: bestTradeR === -Infinity ? 0 : bestTradeR,
    worstTradeR: worstTradeR === Infinity ? 0 : worstTradeR,
    totalR,
    profitFactor,
    maxDrawdownR,
    maxWinStreakCount,
    maxWinStreakR,
    maxLossStreakCount,
    maxLossStreakR,
    actualTotalPnl,
    accountBalanceStart: safeStartBalance,
    accountBalanceCurrent,
    accountReturnPct,
    avgRiskDollars: totalRiskDollars / totalTrades,
    currentStreak: streaks.length > 0 ? streaks[streaks.length - 1] : null,
    streaks,
    equityCurve,
    setupStats,
    avgWinStreakLen,
    avgLossStreakLen,
  };
}

export function formatCurrency(amount: number, currency = '$'): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${currency}${formatted}` : `${currency}${formatted}`;
}
