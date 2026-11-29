import { HelpCircle, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { JournalAnalytics } from '../types/trade';

interface KpiGridProps {
  analytics: JournalAnalytics;
  riskPerTrade: number;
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
  riskPerTrade,
  currency,
  showExplanations,
  onToggleExplanations,
}: KpiGridProps) {
  const [activeHelpIndex, setActiveHelpIndex] = useState<number | null>(null);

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
      label: 'TRADES (XAUUSD)',
      value: String(analytics.totalTrades),
      explanation:
        'Total number of closed Gold (XAUUSD) trades in your journal. A larger sample (30+ trades) gives more reliable statistics.',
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
        'Percentage of all XAUUSD trades that ended in profit. Compare this against "Breakeven Win Rate Needed" to know if your edge is profitable.',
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
        'Average reward on winning trades expressed in Risk units (R). For example, 2.50R means your average winner makes 2.5× your initial risk.',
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
        'Ratio of your Average Win to your Average Loss. A 1:2.50 ratio means your average winning trade is 2.50× larger than your average losing trade.',
    },
    {
      label: 'BREAKEVEN WIN RATE NEEDED',
      value: `${analytics.breakevenWinRate.toFixed(2)}%`,
      explanation:
        'Minimum win rate required to break even given your Risk:Reward ratio. Anything above this win rate generates net profit.',
    },
    {
      label: 'BEST TRADE (R)',
      value: analytics.bestTradeR.toFixed(2),
      explanation:
        'Highest single-trade R-multiple achieved on XAUUSD. Click that trade to review its chart image and notes.',
    },
    {
      label: 'WORST TRADE (R)',
      value: analytics.worstTradeR.toFixed(2),
      explanation:
        'Largest single-trade loss in R. Values worse than -1.00R usually mean slippage or widening your stop loss.',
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
      explanation:
        'Net cumulative R earned across all Gold trades. Measuring in R lets you evaluate skill independently of lot size.',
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
        'Gross winning R divided by gross losing R. Above 1.00 is profitable; 1.25–1.50 is solid; 2.00+ is exceptional.',
    },
    {
      label: 'MAX DRAWDOWN (R)',
      value: analytics.maxDrawdownR.toFixed(2),
      explanation:
        'Largest peak-to-trough drop in cumulative R. Knowing this helps you size risk so a normal losing run will not hurt your account.',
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
        'Longest consecutive losing streak and total R lost during it. Expect streaks like this naturally—keep risk consistent.',
    },
    {
      label: `TOTAL RETURN (AT ${riskPerTrade}/TRADE)`,
      value: analytics.totalReturnAtFixedRisk.toFixed(2),
      valueClass:
        analytics.totalReturnAtFixedRisk > 0
          ? 'text-emerald-400'
          : analytics.totalReturnAtFixedRisk < 0
            ? 'text-rose-400'
            : 'text-slate-200',
      explanation: `Simulated net return (${currency}) if you risked a fixed ${currency}${riskPerTrade} on every XAUUSD trade: Total R × ${riskPerTrade}.`,
    },
  ];

  return (
    <div className="space-y-3">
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
                Add your first <strong>XAUUSD (Gold)</strong> trade to see
                plain-English insights about your win rate, Risk:Reward edge,
                and drawdown.
              </span>
            ) : (
              <span>
                <strong className="text-slate-100">
                  {hasEdge ? 'Positive Gold Edge:' : 'Needs Tuning:'}
                </strong>{' '}
                You win{' '}
                <strong className="text-slate-100">
                  {analytics.winRate.toFixed(1)}%
                </strong>{' '}
                of trades vs{' '}
                <strong className="text-slate-100">
                  {analytics.breakevenWinRate.toFixed(1)}%
                </strong>{' '}
                needed to break even at your{' '}
                <strong className="text-slate-100">{rrrDisplay}</strong>{' '}
                Risk:Reward. Expectancy is{' '}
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
                ({analytics.expectedR * riskPerTrade >= 0 ? '+' : '-'}
                {currency}
                {Math.abs(analytics.expectedR * riskPerTrade).toFixed(0)} per
                trade at {currency}
                {riskPerTrade} risk).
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
                You do not need a 50%+ win rate. If your average winner is 2.5×
                your loser (1:2.5), you only need to win 28.6% to make money.
              </p>
            </div>
            <div className="rounded bg-[#161e2e] p-2.5">
              <div className="font-semibold text-amber-400">
                2. Expected R / Trade
              </div>
              <p className="mt-1 text-slate-400">
                Your average outcome per XAUUSD trade in Risk units (R).
                Multiply Expected R × your risk ({currency}
                {riskPerTrade}) to see average profit per setup.
              </p>
            </div>
            <div className="rounded bg-[#161e2e] p-2.5">
              <div className="font-semibold text-amber-400">
                3. Profit Factor
              </div>
              <p className="mt-1 text-slate-400">
                Total winners ÷ Total losers. Above 1.0 means profitable. 1.25+
                is healthy; 1.75+ is strong.
              </p>
            </div>
            <div className="rounded bg-[#161e2e] p-2.5">
              <div className="font-semibold text-amber-400">
                4. Max Drawdown &amp; Streaks
              </div>
              <p className="mt-1 text-slate-400">
                Shows the worst losing dip you endured. Keeping risk per trade
                consistent ensures you survive normal losing streaks calmly.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
