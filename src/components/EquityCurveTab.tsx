import { useState } from 'react';
import type { EquityPoint, JournalAnalytics } from '../types/trade';
import { formatCurrency } from '../utils/analytics';

interface EquityCurveTabProps {
  analytics: JournalAnalytics;
  currency: string;
}

export function EquityCurveTab({ analytics, currency }: EquityCurveTabProps) {
  const [unit, setUnit] = useState<'R' | 'currency'>('R');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const { equityCurve, setupStats } = analytics;

  if (equityCurve.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#131926] p-10 text-center text-sm text-slate-400">
        Log some XAUUSD trades to visualize your equity curve, drawdown, and setup breakdown.
      </div>
    );
  }

  const pointsWithOrigin = equityCurve.reduce<
    Array<{
      label: string;
      date: string;
      setup: string;
      val: number;
      dd: number;
      tradeR: number;
      peakPnl: number;
    }>
  >(
    (acc, pt: EquityPoint) => {
      const prevPeak = acc[acc.length - 1]?.peakPnl ?? 0;
      const nextPeak = Math.max(prevPeak, pt.cumulativePnl);
      const ddPnl = nextPeak - pt.cumulativePnl;
      acc.push({
        label: `#${pt.index}`,
        date: pt.date.slice(0, 10),
        setup: pt.setup,
        val: unit === 'R' ? pt.cumulativeR : pt.cumulativePnl,
        dd: unit === 'R' ? -pt.drawdownR : -ddPnl,
        tradeR: pt.tradeR,
        peakPnl: nextPeak,
      });
      return acc;
    },
    [
      {
        label: 'Start',
        date: 'Baseline',
        setup: '-',
        val: 0,
        dd: 0,
        tradeR: 0,
        peakPnl: 0,
      },
    ]
  );

  const width = 900;
  const eqHeight = 270;
  const ddHeight = 120;
  const padL = 56;
  const padR = 20;
  const padT = 20;
  const padB = 26;

  const vals = pointsWithOrigin.map((p) => p.val);
  const rawMin = Math.min(0, ...vals);
  const rawMax = Math.max(0, ...vals);
  const span = rawMax - rawMin || 1;
  const minVal = rawMin - span * 0.08;
  const maxVal = rawMax + span * 0.08;

  const xFor = (i: number) =>
    padL +
    (i / Math.max(1, pointsWithOrigin.length - 1)) * (width - padL - padR);
  const yForEq = (v: number) =>
    padT + ((maxVal - v) / (maxVal - minVal || 1)) * (eqHeight - padT - padB);

  const eqLinePoints = pointsWithOrigin
    .map((p, i) => `${xFor(i).toFixed(1)},${yForEq(p.val).toFixed(1)}`)
    .join(' ');

  const zeroY = yForEq(0);
  const areaPath =
    `M ${xFor(0).toFixed(1)},${zeroY.toFixed(1)} ` +
    pointsWithOrigin
      .map((p, i) => `L ${xFor(i).toFixed(1)},${yForEq(p.val).toFixed(1)}`)
      .join(' ') +
    ` L ${xFor(pointsWithOrigin.length - 1).toFixed(1)},${zeroY.toFixed(1)} Z`;

  const minDd = Math.min(-0.5, ...pointsWithOrigin.map((p) => p.dd));
  const yForDd = (d: number) =>
    10 + ((0 - d) / (0 - minDd || 1)) * (ddHeight - 30);

  const ddAreaPath =
    `M ${xFor(0).toFixed(1)},${yForDd(0).toFixed(1)} ` +
    pointsWithOrigin
      .map((p, i) => `L ${xFor(i).toFixed(1)},${yForDd(p.dd).toFixed(1)}`)
      .join(' ') +
    ` L ${xFor(pointsWithOrigin.length - 1).toFixed(1)},${yForDd(0).toFixed(1)} Z`;

  const activePoint =
    hoverIdx !== null
      ? pointsWithOrigin[hoverIdx]
      : pointsWithOrigin[pointsWithOrigin.length - 1];

  const isPositiveFinal =
    pointsWithOrigin[pointsWithOrigin.length - 1].val >= 0;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800 bg-[#131926] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              XAUUSD Cumulative Equity Curve &amp; Drawdown
            </h3>
            <p className="text-xs text-slate-400">
              Switch between R-Multiple and actual Lot Size P&amp;L ({currency}).
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-slate-800 bg-[#0b0f17] px-3 py-1.5 text-xs">
              <span className="text-slate-400">
                {activePoint.label} ({activePoint.date}):{' '}
              </span>
              <span
                className={`font-semibold ${
                  activePoint.val >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {unit === 'R'
                  ? `${activePoint.val >= 0 ? '+' : ''}${activePoint.val.toFixed(2)}R`
                  : `${activePoint.val >= 0 ? '+' : ''}${formatCurrency(activePoint.val, currency)}`}
              </span>
              {activePoint.setup !== '-' && (
                <span className="ml-2 text-slate-400">
                  • {activePoint.setup} ({activePoint.tradeR >= 0 ? '+' : ''}
                  {activePoint.tradeR.toFixed(2)}R)
                </span>
              )}
            </div>

            <div className="flex rounded-lg border border-slate-700 bg-[#0b0f17] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setUnit('R')}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  unit === 'R'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                R-Multiple
              </button>
              <button
                type="button"
                onClick={() => setUnit('currency')}
                className={`rounded-md px-2.5 py-1 font-medium ${
                  unit === 'currency'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Lot P&amp;L ({currency})
              </button>
            </div>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${width} ${eqHeight}`}
            className="w-full min-w-[540px]"
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={isPositiveFinal ? '#10b981' : '#f43f5e'}
                  stopOpacity="0.28"
                />
                <stop
                  offset="100%"
                  stopColor={isPositiveFinal ? '#10b981' : '#f43f5e'}
                  stopOpacity="0.02"
                />
              </linearGradient>
            </defs>

            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const v = minVal + t * (maxVal - minVal);
              const y = yForEq(v);
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    x2={width - padR}
                    y1={y}
                    y2={y}
                    stroke="#1e293b"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {unit === 'R'
                      ? `${v.toFixed(1)}R`
                      : `${currency}${Math.round(v)}`}
                  </text>
                </g>
              );
            })}

            <line
              x1={padL}
              x2={width - padR}
              y1={zeroY}
              y2={zeroY}
              stroke="#475569"
              strokeWidth="1"
            />

            <path d={areaPath} fill="url(#eqFill)" />
            <polyline
              fill="none"
              stroke={isPositiveFinal ? '#10b981' : '#f43f5e'}
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={eqLinePoints}
            />

            {hoverIdx !== null && (
              <g>
                <line
                  x1={xFor(hoverIdx)}
                  x2={xFor(hoverIdx)}
                  y1={padT}
                  y2={eqHeight - padB}
                  stroke="#f59e0b"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={xFor(hoverIdx)}
                  cy={yForEq(pointsWithOrigin[hoverIdx].val)}
                  r="4.5"
                  fill="#f59e0b"
                  stroke="#0b0f17"
                  strokeWidth="2"
                />
              </g>
            )}

            {pointsWithOrigin.map((_, i) => {
              const colW = (width - padL - padR) / pointsWithOrigin.length;
              return (
                <rect
                  key={i}
                  x={xFor(i) - colW / 2}
                  y={padT}
                  width={Math.max(6, colW)}
                  height={eqHeight - padT - padB}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                />
              );
            })}
          </svg>

          <div className="mt-2 border-t border-slate-800/80 pt-2">
            <div className="mb-1 flex items-center justify-between px-1 text-[11px] text-slate-400">
              <span>UNDERWATER DRAWDOWN</span>
              <span className="text-rose-400">
                Max Drawdown: -{analytics.maxDrawdownR.toFixed(2)}R
              </span>
            </div>
            <svg viewBox={`0 0 ${width} ${ddHeight}`} className="w-full min-w-[540px]">
              <line
                x1={padL}
                x2={width - padR}
                y1={yForDd(0)}
                y2={yForDd(0)}
                stroke="#334155"
              />
              <text
                x={padL - 8}
                y={yForDd(minDd)}
                textAnchor="end"
                fontSize="10"
                fill="#fb7185"
              >
                {unit === 'R'
                  ? `${minDd.toFixed(1)}R`
                  : `${currency}${Math.round(minDd)}`}
              </text>
              <path d={ddAreaPath} fill="#f43f5e" fillOpacity="0.25" />
              <polyline
                fill="none"
                stroke="#f43f5e"
                strokeWidth="1.75"
                points={pointsWithOrigin
                  .map((p, i) => `${xFor(i).toFixed(1)},${yForDd(p.dd).toFixed(1)}`)
                  .join(' ')}
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Setup / Strategy Breakdown */}
      <div className="rounded-xl border border-slate-800 bg-[#131926] p-5">
        <h3 className="text-sm font-semibold text-slate-100">
          XAUUSD Performance by Setup / Strategy
        </h3>
        <p className="mb-3 text-xs text-slate-400">
          See which Gold setups deliver the highest expectancy and profit factor.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-4 font-medium">Setup</th>
                <th className="px-3 py-2 text-right font-medium">Trades</th>
                <th className="px-3 py-2 text-right font-medium">W / L</th>
                <th className="px-3 py-2 text-right font-medium">Win Rate</th>
                <th className="px-3 py-2 text-right font-medium">Avg R</th>
                <th className="px-3 py-2 text-right font-medium">Profit Factor</th>
                <th className="py-2 pl-3 text-right font-medium">Total R</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {setupStats.map((st) => (
                <tr key={st.setup} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-4 font-semibold text-slate-100">
                    {st.setup}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">
                    {st.trades}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-400">
                    {st.wins} / {st.losses}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">
                    {st.winRate.toFixed(1)}%
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right tabular-nums ${
                      st.avgR >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {st.avgR >= 0 ? '+' : ''}
                    {st.avgR.toFixed(2)}R
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">
                    {Number.isFinite(st.profitFactor)
                      ? st.profitFactor.toFixed(2)
                      : '∞'}
                  </td>
                  <td
                    className={`py-2.5 pl-3 text-right font-semibold tabular-nums ${
                      st.totalR >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {st.totalR >= 0 ? '+' : ''}
                    {st.totalR.toFixed(2)}R
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
