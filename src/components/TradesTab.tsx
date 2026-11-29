import {
  CheckSquare,
  Edit2,
  History,
  Image as ImageIcon,
  Search,
  Trash2,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CHECKLIST_ITEMS, type Outcome, type Trade } from '../types/trade';
import { formatCurrency, getOutcome } from '../utils/analytics';

interface TradesTabProps {
  trades: Trade[];
  currency: string;
  onOpenCurrentTrade: () => void;
  onOpenPastTrade: () => void;
  onSelectTrade: (trade: Trade) => void;
  onEditTrade: (trade: Trade) => void;
  onDeleteTrade: (id: string) => void;
}

export function TradesTab({
  trades,
  currency,
  onOpenCurrentTrade,
  onOpenPastTrade,
  onSelectTrade,
  onEditTrade,
  onDeleteTrade,
}: TradesTabProps) {
  const [search, setSearch] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<'ALL' | Outcome>('ALL');
  const [directionFilter, setDirectionFilter] = useState<
    'ALL' | 'Long' | 'Short'
  >('ALL');
  const [sortDesc, setSortDesc] = useState(true);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...trades]
      .filter((t) => {
        if (
          outcomeFilter !== 'ALL' &&
          getOutcome(t.rMultiple) !== outcomeFilter
        ) {
          return false;
        }
        if (directionFilter !== 'ALL' && t.direction !== directionFilter) {
          return false;
        }
        if (q) {
          const hay = `${t.setup} ${t.notes} ${t.date} ${t.entryPrice} ${t.tradeCategory}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
        return sortDesc ? -diff : diff;
      });
  }, [trades, search, outcomeFilter, directionFilter, sortDesc]);

  return (
    <div className="rounded-xl border border-slate-800/90 bg-[#131926]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search setup, notes, price..."
              className="w-52 rounded-lg border border-slate-700/80 bg-[#0b0f17] py-1.5 pl-8 pr-3 text-xs text-slate-200 outline-none focus:border-amber-500"
            />
          </div>

          <select
            value={outcomeFilter}
            onChange={(e) =>
              setOutcomeFilter(e.target.value as 'ALL' | Outcome)
            }
            className="rounded-lg border border-slate-700/80 bg-[#0b0f17] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-amber-500"
          >
            <option value="ALL">All Outcomes</option>
            <option value="Win">Wins Only</option>
            <option value="Loss">Losses Only</option>
            <option value="Breakeven">Breakeven</option>
          </select>

          <select
            value={directionFilter}
            onChange={(e) =>
              setDirectionFilter(
                e.target.value as 'ALL' | 'Long' | 'Short'
              )
            }
            className="rounded-lg border border-slate-700/80 bg-[#0b0f17] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-amber-500"
          >
            <option value="ALL">All Directions</option>
            <option value="Long">Buy / Long</option>
            <option value="Short">Sell / Short</option>
          </select>

          <button
            type="button"
            onClick={() => setSortDesc((s) => !s)}
            className="rounded-lg border border-slate-700/80 bg-[#0b0f17] px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-600"
          >
            Sort: {sortDesc ? 'Newest First' : 'Oldest First'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCurrentTrade}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
          >
            <Zap className="h-3.5 w-3.5" />
            Current Trade
          </button>
          <button
            type="button"
            onClick={onOpenPastTrade}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-[#1a2234] px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition hover:border-amber-500/60"
          >
            <History className="h-3.5 w-3.5 text-amber-400" />
            Past
          </button>
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-slate-400">
          {trades.length === 0
            ? 'No trades logged in this sheet yet. Use the Current Trade bar above or click Past.'
            : 'No trades match your current filters.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800/80 bg-[#0f1420] text-[11px] uppercase tracking-wider text-slate-400">
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-2.5 py-2.5 font-medium">Type</th>
                <th className="px-2.5 py-2.5 font-medium">Dir</th>
                <th className="px-2.5 py-2.5 font-medium">Setup</th>
                <th className="px-2.5 py-2.5 text-right font-medium">Lot</th>
                <th className="px-2.5 py-2.5 text-right font-medium">Entry</th>
                <th className="px-2.5 py-2.5 text-right font-medium">SL (Pips)</th>
                <th className="px-2.5 py-2.5 text-right font-medium">TP</th>
                <th className="px-2.5 py-2.5 text-right font-medium">Plan R:R</th>
                <th className="px-2.5 py-2.5 text-right font-medium">R-Mult</th>
                <th className="px-2.5 py-2.5 text-right font-medium">Return</th>
                <th className="px-2.5 py-2.5 text-center font-medium">Rules</th>
                <th className="px-2.5 py-2.5 text-center font-medium">Chart</th>
                <th className="px-2.5 py-2.5 font-medium">Notes</th>
                <th className="px-4 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.map((trade) => {
                const outcome = getOutcome(trade.rMultiple);
                const formattedDate = trade.date.replace('T', ' ').slice(0, 16);
                const hasImage = Boolean(
                  trade.localImageDataUrl || trade.imageDriveFileId
                );

                return (
                  <tr
                    key={trade.id}
                    onClick={() => onSelectTrade(trade)}
                    className="cursor-pointer transition hover:bg-slate-800/45"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-400">
                      {formattedDate}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          trade.tradeCategory === 'Current'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {trade.tradeCategory}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          trade.direction === 'Long'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {trade.direction}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5 text-slate-300">
                      {trade.setup || <span className="text-slate-600">—</span>}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-300">
                      {trade.lotSize.toFixed(2)}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                      {trade.entryPrice.toFixed(2)}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono tabular-nums text-rose-300/90">
                      {trade.stopLoss.toFixed(2)}{' '}
                      <span className="text-[10px] text-slate-400">
                        ({trade.slPips.toFixed(0)}p)
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono tabular-nums text-emerald-300/90">
                      {trade.takeProfit.toFixed(2)}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-300">
                      1:{trade.plannedRRR.toFixed(2)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-2.5 py-2.5 text-right font-semibold tabular-nums ${
                        outcome === 'Win'
                          ? 'text-emerald-400'
                          : outcome === 'Loss'
                            ? 'text-rose-400'
                            : 'text-slate-300'
                      }`}
                    >
                      {trade.rMultiple > 0 ? '+' : ''}
                      {trade.rMultiple.toFixed(2)}R
                    </td>
                    <td
                      className={`whitespace-nowrap px-2.5 py-2.5 text-right font-medium tabular-nums ${
                        trade.pnl > 0
                          ? 'text-emerald-400'
                          : trade.pnl < 0
                            ? 'text-rose-400'
                            : 'text-slate-300'
                      }`}
                    >
                      {trade.pnl > 0 ? '+' : ''}
                      {formatCurrency(trade.pnl, currency)}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5 text-center">
                      <span className="inline-flex items-center gap-1 rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                        <CheckSquare className="h-3 w-3 text-emerald-400" />
                        {trade.checklist.length}/{CHECKLIST_ITEMS.length}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5 text-center">
                      {hasImage ? (
                        <span
                          title="Has chart screenshot — click row to view"
                          className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300"
                        >
                          <ImageIcon className="h-3 w-3" />
                          View
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td
                      className="max-w-[160px] truncate px-2.5 py-2.5 text-slate-400"
                      title={trade.notes}
                    >
                      {trade.notes || <span className="text-slate-600">—</span>}
                    </td>
                    <td
                      className="whitespace-nowrap px-4 py-2.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditTrade(trade)}
                          title="Edit trade"
                          className="rounded p-1 text-slate-400 hover:bg-slate-700/60 hover:text-amber-300"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTrade(trade.id)}
                          title="Delete trade"
                          className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
