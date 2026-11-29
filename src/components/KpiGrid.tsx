import { HelpCircle, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { JournalAnalytics, JournalMode } from '../types/trade';
import { formatCurrency } from '../utils/analytics';

interface KpiGridProps {
  analytics: JournalAnalytics;
  mode: JournalMode;
  accountLabel: string;
  currency: string;
  showExplanations: boolean;
  onToggleExplanations: () => void;
}

interface KpiCardItem {
  label: string;
  value: string;
  valueClass?: string;
  explanation: string;
  badge?: string;
  badgeTone?: 'good' | 'warn' | 'bad' | 'neutral';
}

export function KpiGrid({
  analytics,
  mode,
  accountLabel,
  currency,
  showExplanations,
  onToggleExplanations,
}: KpiGridProps) {
  const [activeHelpIndex, setActiveHelpIndex] = useState<number | null>(null);

  const sheetTitle = mode === 'Real' ? `REAL ${accountLabel}` : 'BACKTEST';

  const rrrDisplay = Number.isFinite(analytics.rrrRatio)
    ? `1:${analytics.rrrRatio.toFixed(2)}`
    : '1:∞';

  const pfDisplay = Number.isFinite(analytics.profitFactor)
    ? analytics.profitFactor.toFixed(2)
    : '∞';

  const hasEdge =
    analytics.totalTrades > 0 &&
    analytics.winRate > analytics.breakevenWinRate &&
    analytics.expectedR > 0;

  const cards: KpiCardItem[] = [
    {
      label: `TRADES (${sheetTitle})`,
      value: String(analytics.totalTrades),
      explanation: `Total closed XAUUSD trades in ${sheetTitle}. Switch between 25k, 6k, 5k, New Account, or BackTest at the top.`,
    },
    {
      label: 'WINS / LOSSES',
      value: `${analytics.wins} / ${analytics.losses}`,
      badge:
        analytics.breakevens > 0 ? `${analytics.breakevens} BE` : undefined,
      badgeTone: 'neutral',
      explanation:
        'Count of winning trades versus losing trades. You do not need to win more than you lose if your winners are bigger than your losers.',
    },
    {
      label: 'WIN RATE',
      value: `${analytics.winRate.toFixed(2)}%`,
      badge:
        analytics.totalTrades > 0
          ? analytics.winRate >= analytics.breakevenWinRate
            ? 'Above BE'
            : 'Below BE'
          : undefined,
      badgeTone:
        analytics.winRate >= analytics.breakevenWinRate ? 'good' : 'bad',
      explanation:
        'Percentage of trades that ended in profit. Compare this against "Breakeven Win Rate Needed" to know if your edge is profitable.',
    },
    {
      label: 'EXPECTED R / TRADE',
      value: analytics.expectedR.toFixed(3),
      valueClass:
        analytics.expectedR > 0
          ? 'text-emerald-400'
          : analytics.expectedR < 0
            ? 'text-rose-400'
            : 'text-slate-100',
      explanation:
        'Average R-multiple earned (or lost) per trade. Positive Expectancy (> 0) means your Gold strategy makes money over time.',
    },
    {
      label: 'AVG WIN R',
      value: analytics.avgWinR.toFixed(3),
      explanation:
        'Average reward on winning trades expressed in Risk units (R).',
    },
    {
      label: 'AVG LOSS R',
      value: analytics.avgLossR.toFixed(3),
      explanation:
        'Average loss on losing trades in Risk units (R). Keeping this near -1.00R or tighter shows disciplined stop-loss execution.',
    },
    {
      label: 'RRR RATIO (RISK:REWARD)',
      value: rrrDisplay,
      explanation:
        'Ratio of Average Win to Average Loss. A 1:3.00 ratio means your average win is 3× your average loss.',
    },
    {
      label: 'BREAKEVEN WIN RATE NEEDED',
      value: `${analytics.breakevenWinRate.toFixed(2)}%`,
      explanation:
        'Minimum win rate required to break even given your Risk:Reward ratio.',
    },
    {
      label: 'BEST TRADE (R)',
      value: analytics.bestTradeR.toFixed(2),
      explanation:
        'Highest single-trade R-multiple achieved on XAUUSD. Click that trade to review its checklist, mistakes, notes, and chart image.',
    },
    {
      label: 'WORST TRADE (R)',
      value: analytics.worstTradeR.toFixed(2),
      explanation:
        'Largest single-trade loss in R. Values worse than -1.00R usually mean slippage or widening stops.',
    },
    {
      label: 'TOTAL R (SUM)',
      value: analytics.totalR.toFixed(3),
      valueClass:
        analytics.totalR > 0
          ? 'text-slate-100'
          : analytics.totalR < 0
            ? 'text-rose-400'
            : 'text-slate-100',
      explanation: 'Net cumulative R earned across all Gold trades.',
    },
    {
      label: 'PROFIT FACTOR',
      value: pfDisplay,
      badge:
        analytics.totalTrades > 0
          ? analytics.profitFactor >= 1.5
            ? 'Strong'
            : analytics.profitFactor >= 1
              ? 'Profitable'
              : 'Losing'
          : undefined,
      badgeTone:
        analytics.profitFactor >= 1.5
          ? 'good'
          : analytics.profitFactor >= 1
            ? 'warn'
            : 'bad',
      explanation:
        'Gross winning R divided by gross losing R. Above 1.00 is profitable; 1.50+ is strong.',
    },
    {
      label: 'MAX DRAWDOWN (R)',
      value: analytics.maxDrawdownR.toFixed(2),
      explanation:
        'Largest peak-to-trough drop in cumulative R.',
    },
    {
      label: 'WIN STREAK',
      value: `${analytics.maxWinStreakCount} (${analytics.maxWinStreakR.toFixed(2)}R)`,
      explanation:
        'Longest consecutive winning streak and total R gained during that streak.',
    },
    {
      label: 'LOSS STREAK',
      value: `${analytics.maxLossStreakCount} (${analytics.maxLossStreakR.toFixed(2)}R)`,
      explanation:
        'Longest consecutive losing streak and total R lost during it.',
    },
    {
      label: `TOTAL RETURN (${accountLabel.toUpperCase()})`,
      value: analytics.actualTotalPnl.toFixed(2),
      badge: `${analytics.accountReturnPct >= 0 ? '+' : ''}${analytics.accountReturnPct.toFixed(2)}%`,
      badgeTone:
        analytics.accountReturnPct > 0
          ? 'good'
          : analytics.accountReturnPct < 0
            ? 'bad'
            : 'neutral',
      valueClass:
        analytics.actualTotalPnl > 0
          ? 'text-emerald-400'
          : analytics.actualTotalPnl < 0
            ? 'text-rose-400'
            : 'text-slate-200',
      explanation: `Net P&L (${currency}) and % return calculated against your ${currency}${analytics.accountBalanceStart.toLocaleString()} ${sheetTitle} account.`,
    },
  ];

  return (
    <div className="space-y-3">
      {/* Account Balance & Risk Guardrail Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800/80 bg-[#121826] px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-slate-400">
            Account:{' '}
            <strong className="text-amber-300">
              {sheetTitle} ({formatCurrency(analytics.accountBalanceStart, currency)})
            </strong>
          </span>
          <span className="text-slate-400">
            Current Balance:{' '}
            <strong
              className={
                analytics.accountBalanceCurrent >= analytics.accountBalanceStart
                  ? 'text-emerald-400'
                  : 'text-rose-400'
              }
            >
              {formatCurrency(analytics.accountBalanceCurrent, currency)}
            </strong>
          </span>
          <span className="text-slate-400">
            Return:{' '}
            <strong
              className={
                analytics.accountReturnPct >= 0
                  ? 'text-emerald-400'
                  : 'text-rose-400'
              }
            >
              {analytics.accountReturnPct >= 0 ? '+' : ''}
              {analytics.accountReturnPct.toFixed(2)}%
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span>
            Max 1% Risk/Trade:{' '}
            <strong className="text-slate-200">
              {formatCurrency(analytics.accountBalanceStart * 0.01, currency)}
            </strong>
          </span>
          {mode === 'Real' && (
            <span>
              Daily Limit (2.5%):{' '}
              <strong className="text-slate-200">
                {formatCurrency(analytics.accountBalanceStart * 0.025, currency)}
              </strong>
            </span>
          )}
          <span>
            Max SL: <strong className="text-slate-200">70 Pips</strong>
          </span>
        </div>
      </div>

      {/* 16-card 2x8 grid */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
        {cards.map((card, idx) => {
          const isHelpOpen = activeHelpIndex === idx;
          return (
            <div
              key={card.label}
              onClick={() => setActiveHelpIndex(isHelpOpen ? null : idx)}
              title="Click for plain-English explanation"
              className="group relative flex cursor-pointer flex-col justify-between rounded-lg border border-slate-800/90 bg-[#141b27] px-3.5 py-3 transition hover:border-slate-700 hover:bg-[#172030]"
            >
              <div className="flex items-start justify-between gap-1">
                <div
                  className={`text-xl font-semibold tracking-tight tabular-nums ${
                    card.valueClass ?? 'text-slate-100'
                  }`}
                >
                  {card.value}
                </div>
                <HelpCircle className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-600 opacity-0 transition group-hover:opacity-100" />
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span className="text-[10px] font-medium uppercase leading-tight tracking-wider text-slate-400">
                  {card.label}
                </span>
                {card.badge && (
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                      card.badgeTone === 'good'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : card.badgeTone === 'warn'
                          ? 'bg-amber-500/15 text-amber-400'
                          : card.badgeTone === 'bad'
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-slate-700/60 text-slate-300'
                    }`}
                  >
                    {card.badge}
                  </span>
                )}
              </div>

              {isHelpOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute inset-x-0 top-full z-30 mt-1.5 rounded-lg border border-amber-500/40 bg-[#0f1623] p-3 text-xs leading-relaxed text-slate-200 shadow-xl"
                >
                  <div className="mb-1 font-semibold text-amber-400">
                    {card.label}
                  </div>
                  <p className="text-slate-300">{card.explanation}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Plain-English Digest Bar */}
      <div className="rounded-lg border border-slate-800/80 bg-[#111722] px-4 py-2.5 text-xs text-slate-300">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
            {analytics.totalTrades === 0 ? (
              <span>
                No trades logged yet in <strong>{sheetTitle}</strong>. Open the{' '}
                <strong>Current Trade</strong> bar above or click{' '}
                <strong>Past</strong> to log your first XAUUSD trade.
              </span>
            ) : (
              <span>
                <strong className="text-slate-100">
                  {hasEdge
                    ? `Positive ${sheetTitle} Edge:`
                    : `${sheetTitle} Needs Tuning:`}
                </strong>{' '}
                You win{' '}
                <strong className="text-slate-100">
                  {analytics.winRate.toFixed(1)}%
                </strong>{' '}
                vs{' '}
                <strong className="text-slate-100">
                  {analytics.breakevenWinRate.toFixed(1)}%
                </strong>{' '}
                breakeven at <strong className="text-slate-100">{rrrDisplay}</strong>{' '}
                R:R. Expectancy is{' '}
                <strong
                  className={
                    analytics.expectedR >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }
                >
                  {analytics.expectedR >= 0 ? '+' : ''}
                  {analytics.expectedR.toFixed(3)}R
                </strong>{' '}
                (avg risk{' '}
                {((analytics.avgRiskDollars / analytics.accountBalanceStart) * 100).toFixed(2)}
                % per trade).
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleExplanations}
            className="text-[11px] font-medium text-amber-400 hover:text-amber-300"
          >
            {showExplanations ? 'Hide metric guide' : 'What do these mean?'}
          </button>
        </div>

        {showExplanations && (
          <div className="mt-3 grid gap-2 border-t border-slate-800 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded bg-[#161e2e] p-2.5">
              <div className="font-semibold text-amber-400">
                1. Win Rate vs Breakeven
              </div>
              <p className="mt-1 text-slate-400">
                At 1:3.00 Risk:Reward, you only need a 25% win rate to break even. Anything higher grows your account.
              </p>
            </div>
            <div className="rounded bg-[#161e2e] p-2.5">
              <div className="font-semibold text-amber-400">
                2. Account Risk Rules
              </div>
              <p className="mt-1 text-slate-400">
                Keep risk under 1% per trade, daily risk under 2.5%, and SL ≤ 70 pips on your active account ({accountLabel}).
              </p>
            </div>
            <div className="rounded bg-[#161e2e] p-2.5">
              <div className="font-semibold text-amber-400">
                3. Separate Account Tables
              </div>
              <p className="mt-1 text-slate-400">
                25k, 6k, 5k, New Account, and BackTest each maintain separate trade tables and return % calculations.
              </p>
            </div>
            <div className="rounded bg-[#161e2e] p-2.5">
              <div className="font-semibold text-amber-400">
                4. Mistakes &amp; Sessions
              </div>
              <p className="mt-1 text-slate-400">
                Review Asia, London, NY AM, and NY PM stats plus logged mistakes to eliminate leaks.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
