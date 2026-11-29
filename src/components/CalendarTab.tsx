import { ChevronLeft, ChevronRight, Image as ImageIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Trade } from '../types/trade';
import { formatCurrency, getOutcome } from '../utils/analytics';

interface CalendarTabProps {
  trades: Trade[];
  currency: string;
  onSelectTrade: (trade: Trade) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getLatestTradeYearMonth(trades: Trade[]): {
  year: number;
  month: number;
} {
  if (trades.length === 0) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }
  const sorted = [...trades].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
  const parsed = new Date(sorted[0].date);
  if (Number.isNaN(parsed.getTime())) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }
  return { year: parsed.getFullYear(), month: parsed.getMonth() };
}

export function CalendarTab({
  trades,
  currency,
  onSelectTrade,
}: CalendarTabProps) {
  const initialYM = getLatestTradeYearMonth(trades);
  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonth, setViewMonth] = useState(initialYM.month);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  const dayMap = useMemo(() => {
    const map = new Map<
      string,
      { totalR: number; totalPnl: number; trades: Trade[] }
    >();
    for (const t of trades) {
      const key = t.date.slice(0, 10);
      const entry = map.get(key) ?? { totalR: 0, totalPnl: 0, trades: [] };
      entry.totalR += t.rMultiple;
      entry.totalPnl += t.pnl;
      entry.trades.push(t);
      map.set(key, entry);
    }
    return map;
  }, [trades]);

  const firstDay = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  let monthlyR = 0;
  let monthlyPnl = 0;
  let monthlyTrades = 0;
  let winDays = 0;
  let lossDays = 0;

  for (const [dayKey, info] of dayMap.entries()) {
    if (dayKey.startsWith(monthPrefix)) {
      monthlyR += info.totalR;
      monthlyPnl += info.totalPnl;
      monthlyTrades += info.trades.length;
      if (info.totalR > 0.0001) winDays += 1;
      else if (info.totalR < -0.0001) lossDays += 1;
    }
  }

  function prevMonth() {
    setSelectedDayKey(null);
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function nextMonth() {
    setSelectedDayKey(null);
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  const monthTitle = firstDay.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const selectedDayInfo = selectedDayKey ? dayMap.get(selectedDayKey) : null;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="rounded-xl border border-slate-800 bg-[#131926] p-5 lg:col-span-2">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevMonth}
              className="rounded-lg border border-slate-700 bg-[#0b0f17] p-1.5 text-slate-300 hover:border-slate-500"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h3 className="min-w-[150px] text-center text-sm font-semibold text-slate-100">
              {monthTitle}
            </h3>
            <button
              type="button"
              onClick={nextMonth}
              className="rounded-lg border border-slate-700 bg-[#0b0f17] p-1.5 text-slate-300 hover:border-slate-500"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-slate-400">
              Month:{' '}
              <strong
                className={monthlyR >= 0 ? 'text-emerald-400' : 'text-rose-400'}
              >
                {monthlyR >= 0 ? '+' : ''}
                {monthlyR.toFixed(2)}R
              </strong>{' '}
              ({formatCurrency(monthlyPnl, currency)})
            </span>
            <span className="text-slate-400">
              Trades: <strong className="text-slate-200">{monthlyTrades}</strong>
            </span>
            <span className="text-slate-400">
              Days: <strong className="text-emerald-400">{winDays}W</strong> /{' '}
              <strong className="text-rose-400">{lossDays}L</strong>
            </span>
          </div>
        </div>

        <div className="mb-1.5 grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium uppercase tracking-wider text-slate-500">
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: startOffset }).map((_, idx) => (
            <div
              key={`empty-${idx}`}
              className="h-20 rounded-lg border border-transparent bg-[#0d121c]/40"
            />
          ))}

          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const dayKey = `${monthPrefix}-${String(day).padStart(2, '0')}`;
            const info = dayMap.get(dayKey);
            const isSelected = selectedDayKey === dayKey;

            let toneClass =
              'border-slate-800/80 bg-[#0e1420] hover:border-slate-700';
            if (info) {
              if (info.totalR > 0.0001) {
                toneClass =
                  'border-emerald-500/35 bg-emerald-500/10 hover:border-emerald-400/70';
              } else if (info.totalR < -0.0001) {
                toneClass =
                  'border-rose-500/35 bg-rose-500/10 hover:border-rose-400/70';
              } else {
                toneClass =
                  'border-slate-600/50 bg-slate-800/40 hover:border-slate-500';
              }
            }

            return (
              <button
                key={dayKey}
                type="button"
                onClick={() => setSelectedDayKey(dayKey)}
                className={`flex h-20 flex-col justify-between rounded-lg border p-2 text-left transition ${toneClass} ${
                  isSelected ? 'ring-2 ring-amber-400' : ''
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-400">{day}</span>
                  {info && (
                    <span className="rounded bg-slate-900/80 px-1 text-[10px] text-slate-400">
                      {info.trades.length}t
                    </span>
                  )}
                </div>

                {info ? (
                  <div>
                    <div
                      className={`text-xs font-bold tabular-nums ${
                        info.totalR > 0
                          ? 'text-emerald-400'
                          : info.totalR < 0
                            ? 'text-rose-400'
                            : 'text-slate-300'
                      }`}
                    >
                      {info.totalR > 0 ? '+' : ''}
                      {info.totalR.toFixed(2)}R
                    </div>
                    <div className="truncate text-[10px] tabular-nums text-slate-400">
                      {info.totalPnl >= 0 ? '+' : ''}
                      {formatCurrency(info.totalPnl, currency)}
                    </div>
                  </div>
                ) : (
                  <div />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Trades */}
      <div className="rounded-xl border border-slate-800 bg-[#131926] p-5">
        <h3 className="text-sm font-semibold text-slate-100">
          {selectedDayKey
            ? `XAUUSD Trades on ${selectedDayKey}`
            : 'Daily Trade Inspector'}
        </h3>
        <p className="mb-4 text-xs text-slate-400">
          {selectedDayKey
            ? 'Click any trade below to view its chart screenshot, checklist, and notes.'
            : 'Select any highlighted day on the calendar to review that day’s trades.'}
        </p>

        {selectedDayKey && selectedDayInfo ? (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f17] px-3 py-2 text-xs">
              <span className="text-slate-400">Day Net Result</span>
              <span
                className={`font-semibold ${
                  selectedDayInfo.totalR >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {selectedDayInfo.totalR >= 0 ? '+' : ''}
                {selectedDayInfo.totalR.toFixed(2)}R (
                {formatCurrency(selectedDayInfo.totalPnl, currency)})
              </span>
            </div>

            {selectedDayInfo.trades.map((t) => {
              const outcome = getOutcome(t.rMultiple);
              const hasImg = Boolean(t.localImageDataUrl || t.imageDriveFileId);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTrade(t)}
                  className="w-full rounded-lg border border-slate-800 bg-[#0d131f] p-3 text-left transition hover:border-amber-500/50"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-amber-300">
                        XAUUSD
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          t.direction === 'Long'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {t.direction}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {t.lotSize.toFixed(2)}L
                      </span>
                      {hasImg && (
                        <ImageIcon className="h-3.5 w-3.5 text-amber-400" />
                      )}
                    </div>
                    <span
                      className={`text-xs font-bold ${
                        outcome === 'Win'
                          ? 'text-emerald-400'
                          : outcome === 'Loss'
                            ? 'text-rose-400'
                            : 'text-slate-300'
                      }`}
                    >
                      {t.rMultiple > 0 ? '+' : ''}
                      {t.rMultiple.toFixed(2)}R
                    </span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-slate-400">
                    E: {t.entryPrice.toFixed(2)} | SL: {t.stopLoss.toFixed(2)} |
                    TP: {t.takeProfit.toFixed(2)}
                  </div>
                  {t.setup && (
                    <div className="mt-1 text-[11px] text-amber-400/90">
                      Setup: {t.setup}
                    </div>
                  )}
                  {t.notes && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                      {t.notes}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
            {selectedDayKey
              ? 'No trades taken on this date.'
              : 'No day selected yet.'}
          </div>
        )}
      </div>
    </div>
  );
}
