import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Compass,
  ShieldAlert,
} from 'lucide-react';
import type { Direction } from '../types/trade';
import {
  evaluateDirectionAlignment,
  type TfBias,
  type TimeframeBiases,
} from '../utils/directionRules';

interface DirectionCalculatorProps {
  interestedDirection: Direction;
  timeframes: TimeframeBiases;
  onChangeDirection: (dir: Direction) => void;
  onChangeTimeframes: (next: TimeframeBiases) => void;
}

const TF_KEYS: Array<{ key: keyof TimeframeBiases; label: string }> = [
  { key: 'tf4H', label: '4H' },
  { key: 'tf1H', label: '1H' },
  { key: 'tf15m', label: '15m' },
  { key: 'tf5m', label: '5m' },
  { key: 'tf3m', label: '3m' },
  { key: 'tf1m', label: '1m' },
];

export function DirectionCalculator({
  interestedDirection,
  timeframes,
  onChangeDirection,
  onChangeTimeframes,
}: DirectionCalculatorProps) {
  const result = evaluateDirectionAlignment(interestedDirection, timeframes);

  function setTf(key: keyof TimeframeBiases, bias: TfBias) {
    onChangeTimeframes({ ...timeframes, [key]: bias });
  }

  function setAll(bias: TfBias) {
    onChangeTimeframes({
      tf4H: bias,
      tf1H: bias,
      tf15m: bias,
      tf5m: bias,
      tf3m: bias,
      tf1m: bias,
    });
  }

  const toneClasses =
    result.severity === 'RED'
      ? {
          box: 'border-rose-500/60 bg-rose-500/15',
          badge: 'bg-rose-500 text-white',
          title: 'text-rose-300',
          icon: <AlertOctagon className="h-4 w-4 shrink-0 text-rose-400" />,
        }
      : result.severity === 'ORANGE'
        ? {
            box: 'border-orange-500/60 bg-orange-500/15',
            badge: 'bg-orange-500 text-slate-950',
            title: 'text-orange-300',
            icon: <ShieldAlert className="h-4 w-4 shrink-0 text-orange-400" />,
          }
        : result.severity === 'YELLOW'
          ? {
              box: 'border-amber-500/50 bg-amber-500/10',
              badge: 'bg-amber-400 text-slate-950',
              title: 'text-amber-300',
              icon: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />,
            }
          : {
              box: 'border-emerald-500/60 bg-emerald-500/15',
              badge: 'bg-emerald-500 text-slate-950',
              title: 'text-emerald-300',
              icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />,
            };

  return (
    <div className="mb-4 rounded-xl border border-slate-700/80 bg-[#0b101b] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Compass className="h-4 w-4 text-amber-400" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Direction Calculator
          </h4>
        </div>
        <div className="flex items-center gap-1.5 text-[10px]">
          <button
            type="button"
            onClick={() => setAll('UP')}
            className="rounded bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300 hover:bg-emerald-500/25"
          >
            All UP
          </button>
          <button
            type="button"
            onClick={() => setAll('DOWN')}
            className="rounded bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-300 hover:bg-rose-500/25"
          >
            All DOWN
          </button>
        </div>
      </div>

      {/* Interested Direction */}
      <div>
        <div className="mb-1 text-[11px] font-medium text-slate-300">
          Interested Direction
        </div>
        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-[#121826] p-1">
          <button
            type="button"
            onClick={() => onChangeDirection('Long')}
            className={`rounded-md py-1.5 text-xs font-bold transition ${
              interestedDirection === 'Long'
                ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-500/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            BUY (UP)
          </button>
          <button
            type="button"
            onClick={() => onChangeDirection('Short')}
            className={`rounded-md py-1.5 text-xs font-bold transition ${
              interestedDirection === 'Short'
                ? 'bg-rose-500/25 text-rose-300 ring-1 ring-rose-500/50'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            SELL (DOWN)
          </button>
        </div>
      </div>

      {/* 6 Timeframes: 4H, 1H, 15m, 5m, 3m, 1m */}
      <div>
        <div className="mb-1.5 text-[11px] font-medium text-slate-400">
          Current Direction by Timeframe
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          {TF_KEYS.map(({ key, label }) => {
            const val = timeframes[key];
            return (
              <div
                key={key}
                className="rounded-lg border border-slate-800 bg-[#121826] p-1.5 text-center"
              >
                <div className="mb-1 text-[10px] font-bold text-slate-300">
                  {label}
                </div>
                <div className="grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setTf(key, 'UP')}
                    className={`rounded py-0.5 text-[10px] font-bold transition ${
                      val === 'UP'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800/80 text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    UP
                  </button>
                  <button
                    type="button"
                    onClick={() => setTf(key, 'DOWN')}
                    className={`rounded py-0.5 text-[10px] font-bold transition ${
                      val === 'DOWN'
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-800/80 text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    DOWN
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Indication / Warning Result */}
      <div className={`rounded-lg border p-3 ${toneClasses.box}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {toneClasses.icon}
            <span className={`text-xs font-bold ${toneClasses.title}`}>
              {result.title}
            </span>
          </div>
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${toneClasses.badge}`}
          >
            {result.badge}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
          {result.logic}
        </p>
      </div>
    </div>
  );
}
