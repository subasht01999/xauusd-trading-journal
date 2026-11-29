import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Square,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import {
  CHECKLIST_ITEMS,
  type Direction,
  type JournalMode,
  type OutcomeChoice,
  type Trade,
} from '../types/trade';
import {
  calculatePlannedRRR,
  calculatePnlDollars,
  calculateRealizedR,
  calculateRiskDollars,
  calculateSlPips,
  getOutcome,
  MAX_ALLOWED_SL_PIPS,
} from '../utils/analytics';

interface CurrentTradeBarProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  mode: JournalMode;
  defaultLotSize: number;
  currency: string;
  isDriveConnected: boolean;
  onSaveTrade: (
    trade: Trade,
    imageFile: File | null,
    removeImage: boolean
  ) => void;
}

const LOT_PRESETS = [0.01, 0.05, 0.1, 0.25, 0.5, 1.0];
const SETUP_SUGGESTIONS = [
  'London Sweep',
  'NY Open Rejection',
  'Break & Retest',
  'Trend Pullback',
  'Supply Tap',
  'FVG Fill',
];

function getNowLocal(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function CurrentTradeBar({
  isOpen,
  onToggleOpen,
  mode,
  defaultLotSize,
  currency,
  isDriveConnected,
  onSaveTrade,
}: CurrentTradeBarProps) {
  const [date, setDate] = useState(getNowLocal);
  const [direction, setDirection] = useState<Direction>('Long');
  const [lotSize, setLotSize] = useState(String(defaultLotSize));
  const [entryPrice, setEntryPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [outcomeChoice, setOutcomeChoice] = useState<OutcomeChoice>('TP');
  const [customExitPrice, setCustomExitPrice] = useState('');
  const [setup, setSetup] = useState('');
  const [notes, setNotes] = useState('');
  const [checklist, setChecklist] = useState<string[]>([]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [error, setError] = useState('');

  const parsedEntry = Number(entryPrice);
  const parsedSl = Number(stopLoss);
  const parsedTp = Number(takeProfit);
  const parsedLot = Math.max(Number(lotSize) || 0, 0);

  const hasEntrySl =
    entryPrice.trim() !== '' &&
    stopLoss.trim() !== '' &&
    Number.isFinite(parsedEntry) &&
    Number.isFinite(parsedSl);

  const hasAllPrices =
    hasEntrySl && takeProfit.trim() !== '' && Number.isFinite(parsedTp);

  const slPips = hasEntrySl ? calculateSlPips(parsedEntry, parsedSl) : 0;
  const isSlWithinLimit = hasEntrySl && slPips > 0 && slPips <= MAX_ALLOWED_SL_PIPS;
  const riskDollars = hasEntrySl
    ? calculateRiskDollars(parsedEntry, parsedSl, parsedLot)
    : 0;
  const tpRewardDollars = hasAllPrices
    ? Math.abs(parsedTp - parsedEntry) * parsedLot * 100
    : 0;

  const plannedRRR = hasAllPrices
    ? calculatePlannedRRR(direction, parsedEntry, parsedSl, parsedTp)
    : null;

  let resolvedExit = parsedEntry;
  let realizedR: number | null = null;
  let realizedPnl = 0;

  if (plannedRRR !== null) {
    if (outcomeChoice === 'TP') {
      resolvedExit = parsedTp;
      realizedR = plannedRRR;
      realizedPnl = calculatePnlDollars(
        direction,
        parsedEntry,
        parsedTp,
        parsedLot
      );
    } else if (outcomeChoice === 'SL') {
      resolvedExit = parsedSl;
      realizedR = -1;
      realizedPnl = -riskDollars;
    } else if (outcomeChoice === 'BE') {
      resolvedExit = parsedEntry;
      realizedR = 0;
      realizedPnl = 0;
    } else {
      const customVal = Number(customExitPrice);
      if (customExitPrice.trim() !== '' && Number.isFinite(customVal)) {
        resolvedExit = customVal;
        realizedR = calculateRealizedR(
          direction,
          parsedEntry,
          parsedSl,
          customVal
        );
        realizedPnl = calculatePnlDollars(
          direction,
          parsedEntry,
          customVal,
          parsedLot
        );
      }
    }
  }

  const previewOutcome =
    realizedR !== null ? getOutcome(realizedR) : 'Breakeven';

  function toggleChecklistItem(item: string) {
    setChecklist((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );
  }

  function handleSelectImageFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WEBP).');
      return;
    }
    setError('');
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function resetForm() {
    setDate(getNowLocal());
    setEntryPrice('');
    setStopLoss('');
    setTakeProfit('');
    setCustomExitPrice('');
    setSetup('');
    setNotes('');
    setChecklist([]);
    setImageFile(null);
    setImagePreviewUrl('');
    setError('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!date) {
      setError('Please select a trade date & time.');
      return;
    }
    if (parsedLot <= 0) {
      setError('Lot size must be greater than 0 (e.g. 0.01 or 0.10).');
      return;
    }
    if (!hasAllPrices) {
      setError('Please enter Entry Price, Stop Loss (SL), and Take Profit (TP).');
      return;
    }
    if (plannedRRR === null) {
      setError(
        direction === 'Long'
          ? 'For Long XAUUSD, Stop Loss must be below Entry and Take Profit above Entry.'
          : 'For Short XAUUSD, Stop Loss must be above Entry and Take Profit below Entry.'
      );
      return;
    }
    if (outcomeChoice === 'Custom' && realizedR === null) {
      setError('Please enter a valid Actual Exit Price for Custom Exit.');
      return;
    }

    const finalR = realizedR ?? 0;
    const trade: Trade = {
      id: `xau-cur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date,
      pair: 'XAUUSD',
      mode,
      tradeCategory: 'Current',
      direction,
      setup: setup.trim(),
      entryPrice: parsedEntry,
      stopLoss: parsedSl,
      takeProfit: parsedTp,
      exitPrice: resolvedExit,
      lotSize: Number(parsedLot.toFixed(2)),
      slPips: Number(slPips.toFixed(1)),
      plannedRRR: Number(plannedRRR.toFixed(2)),
      outcomeChoice,
      riskAmount: Number(riskDollars.toFixed(2)),
      rMultiple: Number(finalR.toFixed(4)),
      pnl: Number(realizedPnl.toFixed(2)),
      checklist,
      notes: notes.trim(),
      imageFileName: imageFile?.name,
      localImageDataUrl: imagePreviewUrl || undefined,
    };

    onSaveTrade(trade, imageFile, false);
    resetForm();
    onToggleOpen();
  }

  const checklistScore = checklist.length;
  const totalChecklist = CHECKLIST_ITEMS.length;

  return (
    <div className="rounded-xl border border-amber-500/35 bg-[#121826] shadow-lg overflow-hidden">
      {/* Big Clickable Bar */}
      <button
        type="button"
        onClick={onToggleOpen}
        className="flex w-full items-center justify-between gap-4 bg-gradient-to-r from-amber-500/15 via-[#171f30] to-[#121826] px-5 py-3.5 text-left transition hover:from-amber-500/25"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950 shadow">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold tracking-wide text-amber-300">
                CURRENT TRADE — XAUUSD ({mode.toUpperCase()})
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                Lot Size Auto-Calc + 9-Point Checklist
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {isOpen
                ? 'Fill in Entry, SL, TP, Lot Size & complete your Strategy Checklist on the right'
                : 'Click this bar to drop open the Current Trade ticket & Confluence Checklist'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300">
          <span>{isOpen ? 'Close Drop Window' : 'Open Current Trade'}</span>
          {isOpen ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </div>
      </button>

      {/* Expandable Drop Window */}
      {isOpen && (
        <form
          onSubmit={handleSubmit}
          className="border-t border-slate-800 bg-[#0f1522] p-5"
        >
          {error && (
            <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-12">
            {/* LEFT SIDE: Trade Entry & Auto-Calculations */}
            <div className="space-y-4 lg:col-span-7">
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Direction *
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-700 bg-[#0b0f17] p-1">
                    {(['Long', 'Short'] as Direction[]).map((dir) => (
                      <button
                        key={dir}
                        type="button"
                        onClick={() => setDirection(dir)}
                        className={`rounded-md py-1.5 text-xs font-semibold transition ${
                          direction === dir
                            ? dir === 'Long'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : 'bg-rose-500/20 text-rose-400'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {dir === 'Long' ? 'Buy / Long' : 'Sell / Short'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Date &amp; Time *
                  </label>
                  <input
                    type="datetime-local"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-amber-300">
                    Lot Size (XAUUSD) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={lotSize}
                    onChange={(e) => setLotSize(e.target.value)}
                    className="w-full rounded-lg border border-amber-500/40 bg-[#0b0f17] px-3 py-2 font-mono text-sm font-semibold text-slate-100 outline-none focus:border-amber-400"
                  />
                  <div className="mt-1 flex flex-wrap gap-1">
                    {LOT_PRESETS.map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setLotSize(String(l))}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          Number(lotSize) === l
                            ? 'bg-amber-500/25 text-amber-300'
                            : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Entry / SL / TP */}
              <div className="rounded-xl border border-slate-800 bg-[#131a29] p-4 space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Entry Price *
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={entryPrice}
                      onChange={(e) => setEntryPrice(e.target.value)}
                      placeholder="2740.00"
                      className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-rose-300">
                      Stop Loss (SL) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={stopLoss}
                      onChange={(e) => setStopLoss(e.target.value)}
                      placeholder={direction === 'Long' ? '2734.00' : '2746.00'}
                      className="w-full rounded-lg border border-rose-500/40 bg-[#0b0f17] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-rose-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-emerald-300">
                      Take Profit (TP) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={takeProfit}
                      onChange={(e) => setTakeProfit(e.target.value)}
                      placeholder={direction === 'Long' ? '2758.00' : '2722.00'}
                      className="w-full rounded-lg border border-emerald-500/40 bg-[#0b0f17] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

                {/* Live Auto-Calculated Metrics from Lot Size + Entry/SL/TP */}
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-[#0b0f17] p-3 text-xs sm:grid-cols-4">
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">
                      SL Distance
                    </div>
                    <div
                      className={`mt-0.5 font-mono font-bold ${
                        !hasEntrySl
                          ? 'text-slate-500'
                          : isSlWithinLimit
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                      }`}
                    >
                      {hasEntrySl ? `${slPips.toFixed(1)} pips` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">
                      Auto Risk ({currency})
                    </div>
                    <div className="mt-0.5 font-mono font-bold text-rose-300">
                      {hasEntrySl
                        ? `-${currency}${riskDollars.toFixed(2)}`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">
                      TP Reward ({currency})
                    </div>
                    <div className="mt-0.5 font-mono font-bold text-emerald-300">
                      {hasAllPrices
                        ? `+${currency}${tpRewardDollars.toFixed(2)}`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">
                      Planned R:R
                    </div>
                    <div className="mt-0.5 font-mono font-bold text-amber-300">
                      {plannedRRR !== null
                        ? `1 : ${plannedRRR.toFixed(2)}`
                        : '—'}
                    </div>
                  </div>
                </div>

                {/* Outcome */}
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Trade Result
                  </label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        {
                          key: 'TP',
                          label: 'Hit TP (Win)',
                          active:
                            'bg-emerald-500/20 text-emerald-300 border-emerald-500/60',
                        },
                        {
                          key: 'SL',
                          label: 'Hit SL (Loss)',
                          active:
                            'bg-rose-500/20 text-rose-300 border-rose-500/60',
                        },
                        {
                          key: 'BE',
                          label: 'Breakeven',
                          active:
                            'bg-slate-700 text-slate-100 border-slate-500',
                        },
                        {
                          key: 'Custom',
                          label: 'Custom Exit',
                          active:
                            'bg-amber-500/20 text-amber-300 border-amber-500/60',
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setOutcomeChoice(opt.key)}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                          outcomeChoice === opt.key
                            ? opt.active
                            : 'border-slate-700/80 bg-[#0b0f17] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {outcomeChoice === 'Custom' && (
                    <input
                      type="number"
                      step="any"
                      value={customExitPrice}
                      onChange={(e) => setCustomExitPrice(e.target.value)}
                      placeholder="Actual Exit Price (e.g. 2750.00)"
                      className="mt-2 w-full rounded-lg border border-amber-500/40 bg-[#0b0f17] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-amber-400"
                    />
                  )}
                </div>

                {realizedR !== null && (
                  <div className="flex items-center justify-between rounded-md bg-[#0b0f17] px-3 py-1.5 text-xs">
                    <span className="text-slate-400">Net Result:</span>
                    <div className="flex items-center gap-2 font-semibold">
                      <span
                        className={
                          previewOutcome === 'Win'
                            ? 'text-emerald-400'
                            : previewOutcome === 'Loss'
                              ? 'text-rose-400'
                              : 'text-slate-300'
                        }
                      >
                        {realizedR > 0 ? '+' : ''}
                        {realizedR.toFixed(2)}R ({realizedPnl >= 0 ? '+' : '-'}
                        {currency}
                        {Math.abs(realizedPnl).toFixed(2)})
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Setup + Image + Notes */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Setup / Session Tag
                  </label>
                  <input
                    type="text"
                    value={setup}
                    onChange={(e) => setSetup(e.target.value)}
                    placeholder="London Sweep, NY Open..."
                    className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-500"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {SETUP_SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSetup(s)}
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          setup === s
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Chart Screenshot ({isDriveConnected ? 'Uploads to Drive' : 'Local'})
                  </label>
                  {imagePreviewUrl ? (
                    <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-[#0b0f17] p-2">
                      <img
                        src={imagePreviewUrl}
                        alt="Preview"
                        className="h-12 w-16 rounded object-cover"
                      />
                      <div className="min-w-0 flex-1 truncate text-[11px] text-slate-300">
                        {imageFile?.name}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setImageFile(null);
                          setImagePreviewUrl('');
                        }}
                        className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 bg-[#0b0f17] px-3 py-2.5 text-xs text-slate-300 hover:border-amber-500/60">
                      <ImagePlus className="h-4 w-4 text-amber-400" />
                      <span>Upload Chart Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) =>
                          handleSelectImageFile(e.target.files?.[0])
                        }
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Trade Notes
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Confluence notes, execution discipline, emotions..."
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
            </div>

            {/* RIGHT SIDE: Strategy Confluence Checklist */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-[#131a29] p-4 lg:col-span-5">
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                      Current Trade Checklist
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Verify every confluence before executing XAUUSD
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      checklistScore === totalChecklist
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : checklistScore >= 6
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {checklistScore} / {totalChecklist}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all ${
                      checklistScore === totalChecklist
                        ? 'bg-emerald-500'
                        : 'bg-amber-500'
                    }`}
                    style={{
                      width: `${(checklistScore / totalChecklist) * 100}%`,
                    }}
                  />
                </div>

                {/* 9 Checkboxes */}
                <div className="space-y-1.5">
                  {CHECKLIST_ITEMS.map((item) => {
                    const checked = checklist.includes(item);
                    const isRiskRow = item.includes('Max 70 Pips SL');
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleChecklistItem(item)}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                          checked
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                            : 'border-slate-800 bg-[#0b0f17] text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          {checked ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-slate-500" />
                          )}
                          <span className="font-medium">{item}</span>
                        </div>

                        {isRiskRow && hasEntrySl && (
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              isSlWithinLimit
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {isSlWithinLimit ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            {slPips.toFixed(1)}p
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px]">
                  <button
                    type="button"
                    onClick={() => setChecklist([...CHECKLIST_ITEMS])}
                    className="text-amber-400 hover:text-amber-300"
                  >
                    Check All
                  </button>
                  <button
                    type="button"
                    onClick={() => setChecklist([])}
                    className="text-slate-400 hover:text-slate-200"
                  >
                    Uncheck All
                  </button>
                </div>
              </div>

              {/* Submit Button */}
              <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={onToggleOpen}
                  className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Save Current {mode} Trade
                </button>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
