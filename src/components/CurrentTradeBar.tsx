import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  ImagePlus,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  CHECKLIST_ITEMS,
  CONFLUENCE_CHECKLIST_ITEMS,
  MISTAKE_PRESETS,
  RISK_MANAGEMENT_ITEMS,
  SESSION_OPTIONS,
  type Direction,
  type JournalMode,
  type OutcomeChoice,
  type RealAccountKey,
  type Trade,
  type TradingSession,
} from '../types/trade';
import {
  calculatePlannedRRR,
  calculatePnlDollars,
  calculateRealizedR,
  calculateRiskDollars,
  calculateSlPips,
  getDailyRiskDollars,
  getOutcome,
  MAX_ALLOWED_SL_PIPS,
  MAX_DAILY_RISK_PCT,
  MAX_TRADE_RISK_PCT,
} from '../utils/analytics';

interface CurrentTradeBarProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  mode: JournalMode;
  accountKey: RealAccountKey;
  accountLabel: string;
  accountBalance: number;
  existingTradesInAccount: Trade[];
  defaultLotSize: number;
  suggestedEntryPrice: number;
  currency: string;
  isDriveConnected: boolean;
  onSaveTrade: (
    trade: Trade,
    imageFile: File | null,
    removeImage: boolean
  ) => void;
}

const LOT_PRESETS = [0.01, 0.05, 0.1, 0.25, 0.4, 0.5, 1.0];

function getNowLocal(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

function createCurrentTradeId(): string {
  return `xau-cur-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function getDefaultLevels(entry: number, dir: Direction) {
  const base = Number.isFinite(entry) && entry > 0 ? entry : 2740;
  const sl = dir === 'Long' ? base - 5 : base + 5;
  const tp = dir === 'Long' ? base + 15 : base - 15;
  return {
    entry: base.toFixed(2),
    sl: sl.toFixed(2),
    tp: tp.toFixed(2),
  };
}

export function CurrentTradeBar({
  isOpen,
  onToggleOpen,
  mode,
  accountKey,
  accountLabel,
  accountBalance,
  existingTradesInAccount,
  defaultLotSize,
  suggestedEntryPrice,
  currency,
  isDriveConnected,
  onSaveTrade,
}: CurrentTradeBarProps) {
  const initialLevels = getDefaultLevels(suggestedEntryPrice, 'Long');
  const [date, setDate] = useState(getNowLocal);
  const [direction, setDirection] = useState<Direction>('Long');
  const [lotSize, setLotSize] = useState(String(defaultLotSize));
  const [entryPrice, setEntryPrice] = useState(initialLevels.entry);
  const [stopLoss, setStopLoss] = useState(initialLevels.sl);
  const [takeProfit, setTakeProfit] = useState(initialLevels.tp);
  const [outcomeChoice, setOutcomeChoice] = useState<OutcomeChoice>('TP');
  const [customExitPrice, setCustomExitPrice] = useState('');
  const [session, setSession] = useState<TradingSession>('London');
  const [mistakes, setMistakes] = useState('None');
  const [notes, setNotes] = useState('');
  const [checklist, setChecklist] = useState<string[]>([]);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [error, setError] = useState('');

  const handleSelectImageFile = useCallback((file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please paste or select a valid image (PNG, JPG, WEBP).');
      return;
    }
    setError('');
    const namedFile =
      file.name && file.name !== 'image.png'
        ? file
        : new File([file], `xauusd-chart-${Date.now()}.png`, {
            type: file.type || 'image/png',
          });
    setImageFile(namedFile);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImagePreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(namedFile);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    function onWindowPaste(e: ClipboardEvent) {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            handleSelectImageFile(blob);
            break;
          }
        }
      }
    }
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [isOpen, handleSelectImageFile]);

  async function handlePasteButtonClick() {
    setError('');
    if (!navigator.clipboard?.read) {
      setError('Press Ctrl+V (Cmd+V on Mac) anywhere while this panel is open to paste your copied screenshot.');
      return;
    }
    try {
      const clipItems = await navigator.clipboard.read();
      for (const clipItem of clipItems) {
        const imgType = clipItem.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await clipItem.getType(imgType);
          const file = new File([blob], `xauusd-chart-${Date.now()}.png`, {
            type: imgType,
          });
          handleSelectImageFile(file);
          return;
        }
      }
      setError('No image found in clipboard. Copy a chart screenshot first.');
    } catch {
      setError('Press Ctrl+V directly anywhere in this window to paste your screenshot.');
    }
  }

  function handleDirectionChange(nextDir: Direction) {
    setDirection(nextDir);
    const curEntry = Number(entryPrice);
    const curSl = Number(stopLoss);
    const curTp = Number(takeProfit);
    if (
      Number.isFinite(curEntry) &&
      Number.isFinite(curSl) &&
      Number.isFinite(curTp)
    ) {
      const slDist = Math.abs(curEntry - curSl) || 5;
      const tpDist = Math.abs(curTp - curEntry) || 15;
      setStopLoss(
        (nextDir === 'Long' ? curEntry - slDist : curEntry + slDist).toFixed(2)
      );
      setTakeProfit(
        (nextDir === 'Long' ? curEntry + tpDist : curEntry - tpDist).toFixed(2)
      );
    }
  }

  function applyQuickPreset(slPipsVal: number, rrMultiple: number) {
    const base = Number(entryPrice);
    const entry = Number.isFinite(base) && base > 0 ? base : 2740;
    const slDelta = slPipsVal / 10;
    const tpDelta = slDelta * rrMultiple;
    setEntryPrice(entry.toFixed(2));
    setStopLoss(
      (direction === 'Long' ? entry - slDelta : entry + slDelta).toFixed(2)
    );
    setTakeProfit(
      (direction === 'Long' ? entry + tpDelta : entry - tpDelta).toFixed(2)
    );
  }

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
  const isSlWithinLimit =
    hasEntrySl && slPips > 0 && slPips <= MAX_ALLOWED_SL_PIPS;
  const riskDollars = hasEntrySl
    ? calculateRiskDollars(parsedEntry, parsedSl, parsedLot)
    : 0;
  const tpRewardDollars = hasAllPrices
    ? Math.abs(parsedTp - parsedEntry) * parsedLot * 100
    : 0;

  const safeBalance = accountBalance > 0 ? accountBalance : 25000;
  const riskPct = (riskDollars / safeBalance) * 100;
  const isRiskUnder1Pct = hasEntrySl && riskPct <= MAX_TRADE_RISK_PCT;

  const existingDayRisk = getDailyRiskDollars(existingTradesInAccount, date);
  const totalDayRiskPct = ((existingDayRisk + riskDollars) / safeBalance) * 100;
  const isDailyWithinLimit = totalDayRiskPct <= MAX_DAILY_RISK_PCT;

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

  function resetForm(lastEntry: number, dir: Direction) {
    const levels = getDefaultLevels(lastEntry, dir);
    setDate(getNowLocal());
    setEntryPrice(levels.entry);
    setStopLoss(levels.sl);
    setTakeProfit(levels.tp);
    setCustomExitPrice('');
    setMistakes('None');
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
      setError('Lot size must be greater than 0.');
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
      id: createCurrentTradeId(),
      date,
      pair: 'XAUUSD',
      mode,
      accountKey,
      tradeCategory: 'Current',
      direction,
      setup: session,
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
      mistakes: mistakes.trim(),
      notes: notes.trim(),
      imageFileName: imageFile?.name,
      localImageDataUrl: imagePreviewUrl || undefined,
    };

    onSaveTrade(trade, imageFile, false);
    resetForm(parsedEntry, direction);
    onToggleOpen();
  }

  const checklistScore = checklist.length;
  const totalChecklist = CHECKLIST_ITEMS.length;

  return (
    <div className="overflow-hidden rounded-xl border border-amber-500/35 bg-[#121826] shadow-lg">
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
                CURRENT TRADE — XAUUSD ({mode === 'Real' ? `REAL ${accountLabel}` : 'BACKTEST'})
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                {currency}
                {safeBalance.toLocaleString()} Account • 1% Max = {currency}
                {(safeBalance * 0.01).toFixed(0)}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {isOpen
                ? 'Checklist on top on mobile / right side on desktop • Press Ctrl+V to paste chart image'
                : 'Click this bar to drop open the Current Trade ticket & Risk Management Checklist'}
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
            {/* CHECKLIST: order-1 (TOP on mobile), lg:order-2 (RIGHT side on desktop) */}
            <div className="order-1 flex flex-col justify-between rounded-xl border border-slate-800 bg-[#131a29] p-4 lg:order-2 lg:col-span-5">
              <div>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                      Current Trade Checklist
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Confluence + Risk Management ({accountLabel})
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      checklistScore === totalChecklist
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : checklistScore >= 8
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {checklistScore} / {totalChecklist}
                  </span>
                </div>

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

                {/* 8 Confluence Checkboxes */}
                <div className="space-y-1.5">
                  {CONFLUENCE_CHECKLIST_ITEMS.map((item) => {
                    const checked = checklist.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleChecklistItem(item)}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-left text-xs transition ${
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
                      </button>
                    );
                  })}
                </div>

                {/* RISK MANAGEMENT SUB-HEADING */}
                <div className="mt-4 border-t border-slate-800 pt-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-300">
                    <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                    Risk Management
                  </div>
                  <div className="space-y-1.5">
                    {RISK_MANAGEMENT_ITEMS.map((item) => {
                      const checked = checklist.includes(item);
                      let statusBadge: { ok: boolean; text: string } | null =
                        null;

                      if (hasEntrySl) {
                        if (item === 'Risk less than 1%') {
                          statusBadge = {
                            ok: isRiskUnder1Pct,
                            text: `${riskPct.toFixed(2)}%`,
                          };
                        } else if (item === 'Daily limit max 2.5% risk') {
                          statusBadge = {
                            ok: isDailyWithinLimit,
                            text: `${totalDayRiskPct.toFixed(2)}%/2.5%`,
                          };
                        } else if (item === 'Max 70 Pips SL') {
                          statusBadge = {
                            ok: isSlWithinLimit,
                            text: `${slPips.toFixed(1)}p`,
                          };
                        }
                      }

                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleChecklistItem(item)}
                          className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-left text-xs transition ${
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

                          {statusBadge && (
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                statusBadge.ok
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {statusBadge.ok ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <AlertTriangle className="h-3 w-3" />
                              )}
                              {statusBadge.text}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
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

              {/* Desktop Submit Buttons stay here; also work cleanly on mobile */}
              <div className="mt-4 hidden items-center justify-end gap-2 border-t border-slate-800 pt-3 lg:flex">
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
                  Save Current {mode === 'Real' ? accountLabel : 'BackTest'} Trade
                </button>
              </div>
            </div>

            {/* TRADE INPUTS: order-2 (below checklist on mobile), lg:order-1 (LEFT side on desktop) */}
            <div className="order-2 space-y-4 lg:order-1 lg:col-span-7">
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
                        onClick={() => handleDirectionChange(dir)}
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
              <div className="space-y-3 rounded-xl border border-slate-800 bg-[#131a29] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Pre-filled Gold Prices (Click to edit)
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { sl: 30, rr: 3, label: '30p / 1:3' },
                      { sl: 50, rr: 3, label: '50p / 1:3' },
                      { sl: 70, rr: 3, label: '70p / 1:3' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applyQuickPreset(preset.sl, preset.rr)}
                        className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-amber-300 hover:bg-slate-700"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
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
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setEntryPrice(e.target.value)}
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
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setStopLoss(e.target.value)}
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
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setTakeProfit(e.target.value)}
                      className="w-full rounded-lg border border-emerald-500/40 bg-[#0b0f17] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>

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
                      Risk ({riskPct.toFixed(2)}%)
                    </div>
                    <div
                      className={`mt-0.5 font-mono font-bold ${
                        isRiskUnder1Pct ? 'text-rose-300' : 'text-rose-400'
                      }`}
                    >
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
                      placeholder="Actual Exit Price"
                      className="mt-2 w-full rounded-lg border border-amber-500/40 bg-[#0b0f17] px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-amber-400"
                    />
                  )}
                </div>

                {realizedR !== null && (
                  <div className="flex items-center justify-between rounded-md bg-[#0b0f17] px-3 py-1.5 text-xs">
                    <span className="text-slate-400">Net Result:</span>
                    <span
                      className={`font-semibold ${
                        previewOutcome === 'Win'
                          ? 'text-emerald-400'
                          : previewOutcome === 'Loss'
                            ? 'text-rose-400'
                            : 'text-slate-300'
                      }`}
                    >
                      {realizedR > 0 ? '+' : ''}
                      {realizedR.toFixed(2)}R ({realizedPnl >= 0 ? '+' : '-'}
                      {currency}
                      {Math.abs(realizedPnl).toFixed(2)} |{' '}
                      {((realizedPnl / safeBalance) * 100).toFixed(2)}%)
                    </span>
                  </div>
                )}
              </div>

              {/* Session Tag (ONLY Asia, London, NY AM, NY PM) + Screenshot Paste */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Session Tag *
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {SESSION_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setSession(opt)}
                        className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                          session === opt
                            ? 'border-amber-500/70 bg-amber-500/20 text-amber-300'
                            : 'border-slate-700/80 bg-[#0b0f17] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      Chart Screenshot ({isDriveConnected ? 'Drive' : 'Local'})
                    </span>
                    <button
                      type="button"
                      onClick={handlePasteButtonClick}
                      className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300 hover:bg-amber-500/25"
                    >
                      <ClipboardPaste className="h-3 w-3" />
                      Paste Image
                    </button>
                  </div>
                  {imagePreviewUrl ? (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-[#0b0f17] p-2">
                      <img
                        src={imagePreviewUrl}
                        alt="Preview"
                        className="h-12 w-16 rounded object-cover"
                      />
                      <div className="min-w-0 flex-1 truncate text-[11px] text-emerald-300">
                        {imageFile?.name || 'Pasted Screenshot'}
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
                    <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-700 bg-[#0b0f17] px-3 py-2 text-center text-xs text-slate-300 hover:border-amber-500/60">
                      <span className="flex items-center gap-1.5 font-medium">
                        <ImagePlus className="h-4 w-4 text-amber-400" />
                        Press Ctrl+V to Paste or Click to Upload
                      </span>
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

              {/* Trading Notes + Mistakes */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-rose-300">
                    Mistakes
                  </label>
                  <input
                    type="text"
                    value={mistakes}
                    onChange={(e) => setMistakes(e.target.value)}
                    placeholder="None, FOMO, Over-risked..."
                    className="w-full rounded-lg border border-rose-500/30 bg-[#0b0f17] px-3 py-2 text-xs text-slate-100 outline-none focus:border-rose-400"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {MISTAKE_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMistakes(m)}
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          mistakes === m
                            ? m === 'None'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                            : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Trading Notes
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Confluence notes, execution discipline, emotions..."
                    className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-xs text-slate-100 outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Mobile Submit Buttons */}
              <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3 lg:hidden">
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
                  Save Current {mode === 'Real' ? accountLabel : 'BackTest'} Trade
                </button>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
