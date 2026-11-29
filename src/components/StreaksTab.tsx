import { Flame, ShieldAlert, TrendingDown, TrendingUp } from 'lucide-react';
import type { JournalAnalytics } from '../types/trade';

interface StreaksTabProps {
  analytics: JournalAnalytics;
}

export function StreaksTab({ analytics }: StreaksTabProps) {
  const {
    streaks,
    currentStreak,
    maxWinStreakCount,
    maxWinStreakR,
    maxLossStreakCount,
    maxLossStreakR,
    avgWinStreakLen,
    avgLossStreakLen,
  } = analytics;

  if (analytics.totalTrades === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#131926] p-10 text-center text-sm text-slate-400">
        Log some trades to analyze your winning and losing streaks.
      </div>
    );
  }

  const maxCountInHistory = Math.max(
    1,
    ...streaks.map((s) => s.count)
  );

  // Distribution of streak lengths
  const winDist = new Map<number, number>();
  const lossDist = new Map<number, number>();
  for (const s of streaks) {
    const target = s.type === 'Win' ? winDist : lossDist;
    target.set(s.count, (target.get(s.count) ?? 0) + 1);
  }
  const maxDistKey = Math.max(
    1,
    ...Array.from(winDist.keys()),
    ...Array.from(lossDist.keys())
  );

  return (
    <div className="space-y-4">
      {/* Top Streak Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#131926] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>CURRENT STREAK</span>
            <Flame className="h-4 w-4 text-amber-400" />
          </div>
          {currentStreak ? (
            <>
              <div
                className={`mt-2 text-2xl font-bold ${
                  currentStreak.type === 'Win'
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {currentStreak.count} {currentStreak.type}
                {currentStreak.count > 1 ? 's' : ''}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                Cumulative:{' '}
                <span className="font-semibold text-slate-200">
                  {currentStreak.totalR >= 0 ? '+' : ''}
                  {currentStreak.totalR.toFixed(2)}R
                </span>
              </div>
            </>
          ) : (
            <div className="mt-2 text-lg text-slate-400">Neutral (BE)</div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131926] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>BEST WIN STREAK</span>
            <TrendingUp className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-400">
            {maxWinStreakCount}{' '}
            <span className="text-base font-medium text-emerald-300/80">
              ({maxWinStreakR >= 0 ? '+' : ''}
              {maxWinStreakR.toFixed(2)}R)
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Average win streak: {avgWinStreakLen.toFixed(1)} trades
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131926] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>WORST LOSS STREAK</span>
            <TrendingDown className="h-4 w-4 text-rose-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-400">
            {maxLossStreakCount}{' '}
            <span className="text-base font-medium text-rose-300/80">
              ({maxLossStreakR.toFixed(2)}R)
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-400">
            Average loss streak: {avgLossStreakLen.toFixed(1)} trades
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131926] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>RISK GUIDANCE</span>
            <ShieldAlert className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 text-sm font-semibold text-slate-100">
            Surviving {maxLossStreakCount} Losses
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            At 1% risk per trade, your worst loss streak ({maxLossStreakR.toFixed(1)}R)
            would draw down ~{Math.abs(maxLossStreakR).toFixed(1)}%. Keep sizing consistent.
          </p>
        </div>
      </div>

      {/* Chronological Streak Timeline */}
      <div className="rounded-xl border border-slate-800 bg-[#131926] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Chronological Win / Loss Streak Sequence
            </h3>
            <p className="text-xs text-slate-400">
              Each bar represents a consecutive run of wins (up, green) or losses (down, red). Hover any bar for exact dates and R total.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Win Streak
            </span>
            <span className="flex items-center gap-1.5 text-rose-400">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Loss Streak
            </span>
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="flex min-w-[480px] flex-col">
            {/* Upper half: Wins */}
            <div className="flex h-36 items-end gap-1.5 border-b border-slate-700/80 px-2 pb-1 pt-5">
              {streaks.map((s, idx) => {
                const heightPct = (s.count / maxCountInHistory) * 82;
                return (
                  <div
                    key={idx}
                    className="group relative flex flex-1 min-w-[14px] max-w-[38px] flex-col items-center justify-end h-full"
                  >
                    {s.type === 'Win' && (
                      <div
                        style={{ height: `${Math.max(14, heightPct)}%` }}
                        className="w-full rounded-t bg-emerald-500/85 transition hover:bg-emerald-400"
                        title={`${s.count} Win${s.count > 1 ? 's' : ''} (+${s.totalR.toFixed(2)}R) | ${s.startDate.slice(0, 10)}`}
                      >
                        <span className="block -translate-y-4 text-center text-[10px] font-semibold text-emerald-300">
                          {s.count}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Lower half: Losses */}
            <div className="flex h-36 items-start gap-1.5 px-2 pb-5 pt-1">
              {streaks.map((s, idx) => {
                const heightPct = (s.count / maxCountInHistory) * 82;
                return (
                  <div
                    key={idx}
                    className="group relative flex flex-1 min-w-[14px] max-w-[38px] flex-col items-center justify-start h-full"
                  >
                    {s.type === 'Loss' && (
                      <div
                        style={{ height: `${Math.max(14, heightPct)}%` }}
                        className="relative w-full rounded-b bg-rose-500/85 transition hover:bg-rose-400"
                        title={`${s.count} Loss${s.count > 1 ? 'es' : ''} (${s.totalR.toFixed(2)}R) | ${s.startDate.slice(0, 10)}`}
                      >
                        <span className="absolute -bottom-4 inset-x-0 text-center text-[10px] font-semibold text-rose-300">
                          {s.count}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Streak Length Frequency Table */}
      <div className="rounded-xl border border-slate-800 bg-[#131926] p-5">
        <h3 className="text-sm font-semibold text-slate-100">
          Streak Length Breakdown
        </h3>
        <p className="mb-3 text-xs text-slate-400">
          How often you experience streaks of 1, 2, 3+ trades in a row.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {Array.from({ length: maxDistKey }, (_, i) => i + 1).map((len) => {
            const wCount = winDist.get(len) ?? 0;
            const lCount = lossDist.get(len) ?? 0;
            if (wCount === 0 && lCount === 0) return null;
            return (
              <div
                key={len}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0d131f] px-3.5 py-2 text-xs"
              >
                <span className="font-medium text-slate-200">
                  {len}-Trade Streak
                </span>
                <div className="flex items-center gap-4">
                  <span className="text-emerald-400">
                    {wCount} win streak{wCount === 1 ? '' : 's'}
                  </span>
                  <span className="text-rose-400">
                    {lCount} loss streak{lCount === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
