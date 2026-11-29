import { ImagePlus, Trash2, Upload, X } from 'lucide-react';
import { useState } from 'react';
import type { Direction, OutcomeChoice, Trade } from '../types/trade';
import {
  calculatePlannedRRR,
  calculateRealizedR,
  getOutcome,
} from '../utils/analytics';

interface TradeModalProps {
  editingTrade: Trade | null;
  defaultRisk: number;
  currency: string;
  isDriveConnected: boolean;
  onClose: () => void;
  onSave: (trade: Trade, imageFile: File | null, removeImage: boolean) => void;
}

const SETUP_SUGGESTIONS = [
  'London Sweep',
  'NY Open Rejection',
  'Break & Retest',
  'Trend Pullback',
  'Supply Tap',
  'FVG Fill',
];

function getDefaultLocalDateTime(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function createTradeId(): string {
  return `xau-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function inferOutcomeChoice(t: Trade | null): OutcomeChoice {
  if (!t) return 'TP';
  if (t.outcomeChoice) return t.outcomeChoice;
  if (Math.abs(t.exitPrice - t.takeProfit) < 0.01) return 'TP';
  if (Math.abs(t.exitPrice - t.stopLoss) < 0.01) return 'SL';
  if (Math.abs(t.rMultiple) < 0.01) return 'BE';
  return 'Custom';
}

export function TradeModal({
  editingTrade,
  defaultRisk,
  currency,
  isDriveConnected,
  onClose,
  onSave,
}: TradeModalProps) {
  const [date, setDate] = useState(() =>
    editingTrade ? editingTrade.date.slice(0, 16) : getDefaultLocalDateTime()
  );
  const [direction, setDirection] = useState<Direction>(() =>
    editingTrade ? editingTrade.direction : 'Long'
  );
  const [setup, setSetup] = useState(() =>
    editingTrade ? editingTrade.setup : ''
  );
  const [riskAmount, setRiskAmount] = useState(() =>
    String(editingTrade ? editingTrade.riskAmount : defaultRisk)
  );
  const [entryPrice, setEntryPrice] = useState(() =>
    editingTrade ? String(editingTrade.entryPrice) : ''
  );
  const [stopLoss, setStopLoss] = useState(() =>
    editingTrade ? String(editingTrade.stopLoss) : ''
  );
  const [takeProfit, setTakeProfit] = useState(() =>
    editingTrade ? String(editingTrade.takeProfit) : ''
  );
  const [outcomeChoice, setOutcomeChoice] = useState<OutcomeChoice>(() =>
    inferOutcomeChoice(editingTrade)
  );
  const [customExitPrice, setCustomExitPrice] = useState(() =>
    editingTrade ? String(editingTrade.exitPrice) : ''
  );
  const [notes, setNotes] = useState(() =>
    editingTrade ? editingTrade.notes : ''
  );

  // Screenshot upload state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string>(
    () => editingTrade?.localImageDataUrl || ''
  );
  const [existingDriveImageId, setExistingDriveImageId] = useState<string>(
    () => editingTrade?.imageDriveFileId || ''
  );
  const [removeImage, setRemoveImage] = useState(false);
  const [error, setError] = useState('');

  const parsedEntry = Number(entryPrice);
  const parsedSl = Number(stopLoss);
  const parsedTp = Number(takeProfit);
  const parsedRisk = Math.max(Number(riskAmount) || 0, 0);

  const hasAllPrices =
    entryPrice.trim() !== '' &&
    stopLoss.trim() !== '' &&
    takeProfit.trim() !== '' &&
    Number.isFinite(parsedEntry) &&
    Number.isFinite(parsedSl) &&
    Number.isFinite(parsedTp);

  const plannedRRR = hasAllPrices
    ? calculatePlannedRRR(direction, parsedEntry, parsedSl, parsedTp)
    : null;

  const slDistance = hasAllPrices ? Math.abs(parsedEntry - parsedSl) : 0;
  const tpDistance = hasAllPrices ? Math.abs(parsedTp - parsedEntry) : 0;

  // Compute exit price & realized R based on Outcome Choice
  let resolvedExit = parsedEntry;
  let realizedR: number | null = null;

  if (plannedRRR !== null) {
    if (outcomeChoice === 'TP') {
      resolvedExit = parsedTp;
      realizedR = plannedRRR;
    } else if (outcomeChoice === 'SL') {
      resolvedExit = parsedSl;
      realizedR = -1;
    } else if (outcomeChoice === 'BE') {
      resolvedExit = parsedEntry;
      realizedR = 0;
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
      }
    }
  }

  const realizedPnl = realizedR !== null ? realizedR * parsedRisk : 0;
  const previewOutcome =
    realizedR !== null ? getOutcome(realizedR) : 'Breakeven';

  function handleSelectImageFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WEBP).');
      return;
    }
    setError('');
    setImageFile(file);
    setRemoveImage(false);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleClearImage() {
    setImageFile(null);
    setImagePreviewUrl('');
    setExistingDriveImageId('');
    setRemoveImage(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!date) {
      setError('Please choose the trade date & time.');
      return;
    }
    if (parsedRisk <= 0) {
      setError('Risk amount must be greater than 0.');
      return;
    }
    if (!hasAllPrices) {
      setError('Please enter Entry Price, Stop Loss (SL), and Take Profit (TP).');
      return;
    }
    if (plannedRRR === null) {
      setError(
        direction === 'Long'
          ? 'For a Long XAUUSD trade, Stop Loss must be below Entry Price and Take Profit must be above Entry Price.'
          : 'For a Short XAUUSD trade, Stop Loss must be above Entry Price and Take Profit must be below Entry Price.'
      );
      return;
    }
    if (outcomeChoice === 'Custom' && realizedR === null) {
      setError('Please enter a valid Actual Exit Price for Custom Exit.');
      return;
    }

    const finalR = realizedR ?? 0;
    const trade: Trade = {
      id: editingTrade?.id ?? createTradeId(),
      date,
      pair: 'XAUUSD',
      direction,
      setup: setup.trim(),
      entryPrice: parsedEntry,
      stopLoss: parsedSl,
      takeProfit: parsedTp,
      exitPrice: resolvedExit,
      plannedRRR: Number(plannedRRR.toFixed(2)),
      outcomeChoice,
      riskAmount: parsedRisk,
      rMultiple: Number(finalR.toFixed(4)),
      pnl: Number((finalR * parsedRisk).toFixed(2)),
      notes: notes.trim(),
      imageDriveFileId: removeImage
        ? undefined
        : editingTrade?.imageDriveFileId,
      imageDriveUrl: removeImage ? undefined : editingTrade?.imageDriveUrl,
      imageFileName: removeImage
        ? undefined
        : imageFile?.name || editingTrade?.imageFileName,
      localImageDataUrl: removeImage
        ? undefined
        : imagePreviewUrl || editingTrade?.localImageDataUrl,
    };

    onSave(trade, imageFile, removeImage);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[93vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-700/80 bg-[#121826] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="rounded-md bg-amber-500/20 px-2.5 py-1 text-xs font-bold tracking-wide text-amber-300 ring-1 ring-amber-500/40">
              XAUUSD • GOLD
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                {editingTrade ? 'Edit Gold Trade' : 'Add Gold (XAUUSD) Trade'}
              </h2>
              <p className="text-xs text-slate-400">
                Enter Entry, SL &amp; TP prices to auto-calculate Risk:Reward and attach a chart screenshot.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-sm">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Row 1: Direction, Date, Risk */}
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
              <label className="mb-1 block text-xs font-medium text-slate-300">
                1R Risk ({currency}) *
              </label>
              <input
                type="number"
                step="any"
                min="1"
                value={riskAmount}
                onChange={(e) => setRiskAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Row 2: Entry, SL, TP + Auto-calculated Risk:Reward */}
          <div className="rounded-xl border border-slate-800 bg-[#0d131f] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                XAUUSD Price Levels &amp; Auto Risk:Reward
              </span>
              {plannedRRR !== null ? (
                <div className="flex items-center gap-2 rounded-md bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300">
                  <span>Planned R:R = 1 : {plannedRRR.toFixed(2)}</span>
                  <span className="text-[10px] font-normal text-amber-200/80">
                    (SL {slDistance.toFixed(2)} / TP {tpDistance.toFixed(2)})
                  </span>
                </div>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Enter Entry, SL &amp; TP to calculate R:R
                </span>
              )}
            </div>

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
                  placeholder="2720.00"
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
                  placeholder={direction === 'Long' ? '2712.00' : '2728.00'}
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
                  placeholder={direction === 'Long' ? '2744.00' : '2696.00'}
                  className="w-full rounded-lg border border-emerald-500/40 bg-[#0b0f17] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-emerald-400"
                />
              </div>
            </div>

            {/* Trade Outcome Selector */}
            <div className="pt-1">
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                How did the trade close?
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { key: 'TP', label: 'Hit TP (Win)', activeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/60' },
                    { key: 'SL', label: 'Hit SL (Loss)', activeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/60' },
                    { key: 'BE', label: 'Breakeven', activeClass: 'bg-slate-700 text-slate-100 border-slate-500' },
                    { key: 'Custom', label: 'Custom Exit', activeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/60' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setOutcomeChoice(opt.key)}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                      outcomeChoice === opt.key
                        ? opt.activeClass
                        : 'border-slate-700/80 bg-[#0b0f17] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {outcomeChoice === 'Custom' && (
                <div className="mt-2.5">
                  <label className="mb-1 block text-xs text-slate-400">
                    Actual Exit Price (calculates exact realized R)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={customExitPrice}
                    onChange={(e) => setCustomExitPrice(e.target.value)}
                    placeholder="2735.00"
                    className="w-full rounded-lg border border-amber-500/40 bg-[#0b0f17] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-amber-400"
                  />
                </div>
              )}
            </div>

            {/* Live Result Summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0b0f17] px-3 py-2 text-xs">
              <span className="text-slate-400">Calculated Trade Result:</span>
              {realizedR !== null ? (
                <div className="flex items-center gap-3 font-semibold">
                  <span
                    className={`rounded px-2 py-0.5 ${
                      previewOutcome === 'Win'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : previewOutcome === 'Loss'
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {previewOutcome}
                  </span>
                  <span
                    className={
                      realizedR > 0
                        ? 'text-emerald-400'
                        : realizedR < 0
                          ? 'text-rose-400'
                          : 'text-slate-200'
                    }
                  >
                    {realizedR > 0 ? '+' : ''}
                    {realizedR.toFixed(2)}R
                  </span>
                  <span className="text-slate-200">
                    ({realizedPnl >= 0 ? '+' : '-'}
                    {currency}
                    {Math.abs(realizedPnl).toFixed(2)})
                  </span>
                </div>
              ) : (
                <span className="text-amber-400">
                  Enter valid prices to see realized R &amp; P&amp;L
                </span>
              )}
            </div>
          </div>

          {/* Setup / Strategy */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Setup / Session Tag
            </label>
            <input
              type="text"
              value={setup}
              onChange={(e) => setSetup(e.target.value)}
              placeholder="e.g. London Sweep, NY Open Rejection..."
              className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-500"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {SETUP_SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSetup(s)}
                  className={`rounded px-2 py-0.5 text-[10px] font-medium transition ${
                    setup === s
                      ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                      : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Chart Screenshot Upload */}
          <div className="rounded-xl border border-slate-800 bg-[#0d131f] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <ImagePlus className="h-4 w-4 text-amber-400" />
                Trade Chart Screenshot
              </div>
              <span className="text-[11px] text-slate-400">
                {isDriveConnected
                  ? 'Will auto-upload to Google Drive'
                  : 'Saved locally (connect Drive to upload to cloud)'}
              </span>
            </div>

            {imagePreviewUrl || existingDriveImageId ? (
              <div className="relative overflow-hidden rounded-lg border border-slate-700 bg-[#0b0f17] p-2">
                {imagePreviewUrl ? (
                  <img
                    src={imagePreviewUrl}
                    alt="Trade chart preview"
                    className="max-h-52 w-full rounded object-contain"
                  />
                ) : (
                  <div className="py-6 text-center text-xs text-emerald-300">
                    Chart screenshot linked in Google Drive ({editingTrade?.imageFileName || existingDriveImageId})
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleClearImage}
                  className="mt-2 inline-flex items-center gap-1 rounded bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/25"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Screenshot
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-700 bg-[#0b0f17] px-4 py-5 text-center transition hover:border-amber-500/60">
                <Upload className="mb-1.5 h-5 w-5 text-slate-400" />
                <span className="text-xs font-medium text-slate-200">
                  Click to upload chart image (PNG, JPG, WEBP)
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500">
                  Displayed whenever you click this trade in your journal
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleSelectImageFile(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Trade Notes / Rules / Emotions
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Confluence, session timing, emotions, and what to repeat or improve..."
              className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-amber-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
            >
              {editingTrade ? 'Save Changes' : 'Save Gold Trade'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
