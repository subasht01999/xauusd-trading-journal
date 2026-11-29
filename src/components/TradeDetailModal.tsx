import {
  AlertTriangle,
  CheckSquare,
  Cloud,
  Edit2,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchDriveImageBlobUrl } from '../services/googleIntegrationService';
import {
  CHECKLIST_ITEMS,
  CONFLUENCE_CHECKLIST_ITEMS,
  RISK_MANAGEMENT_ITEMS,
  type Trade,
} from '../types/trade';
import { formatCurrency, getOutcome } from '../utils/analytics';

interface TradeDetailModalProps {
  trade: Trade;
  accountBalance: number;
  currency: string;
  driveToken: string | null;
  onClose: () => void;
  onEdit: (trade: Trade) => void;
  onDelete: (id: string) => void;
  onOpenDriveConnect: () => void;
}

export function TradeDetailModal({
  trade,
  accountBalance,
  currency,
  driveToken,
  onClose,
  onEdit,
  onDelete,
  onOpenDriveConnect,
}: TradeDetailModalProps) {
  const [driveBlobUrl, setDriveBlobUrl] = useState<string>('');
  const [loadingImage, setLoadingImage] = useState(false);
  const [imageError, setImageError] = useState('');
  const [zoomImage, setZoomImage] = useState(false);

  const outcome = getOutcome(trade.rMultiple);
  const safeBal = accountBalance > 0 ? accountBalance : 25000;
  const riskPct = (trade.riskAmount / safeBal) * 100;
  const returnPct = (trade.pnl / safeBal) * 100;

  useEffect(() => {
    let cancelled = false;
    let createdUrl = '';

    async function loadFromDrive() {
      if (trade.localImageDataUrl || !trade.imageDriveFileId || !driveToken) {
        return;
      }
      setLoadingImage(true);
      setImageError('');
      try {
        const url = await fetchDriveImageBlobUrl(
          driveToken,
          trade.imageDriveFileId
        );
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setDriveBlobUrl(url);
      } catch (err) {
        if (!cancelled) {
          setImageError(
            err instanceof Error
              ? err.message
              : 'Could not load image from Google Drive.'
          );
        }
      } finally {
        if (!cancelled) setLoadingImage(false);
      }
    }

    loadFromDrive();
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [trade.localImageDataUrl, trade.imageDriveFileId, driveToken]);

  const resolvedImageSrc = trade.localImageDataUrl || driveBlobUrl;
  const hasImageReference = Boolean(
    trade.localImageDataUrl || trade.imageDriveFileId
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-700/80 bg-[#121826] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-300 ring-1 ring-amber-500/40">
              XAUUSD •{' '}
              {trade.mode === 'Real'
                ? `REAL ${trade.accountKey.toUpperCase()}`
                : 'BACKTEST'}
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
              {trade.tradeCategory}
            </span>
            <span
              className={`rounded px-2 py-0.5 text-xs font-semibold ${
                trade.direction === 'Long'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {trade.direction}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                outcome === 'Win'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : outcome === 'Loss'
                    ? 'bg-rose-500/15 text-rose-400'
                    : 'bg-slate-700 text-slate-300'
              }`}
            >
              {outcome} ({trade.rMultiple >= 0 ? '+' : ''}
              {trade.rMultiple.toFixed(2)}R)
            </span>
            <span className="font-mono text-xs text-slate-400">
              {trade.date.replace('T', ' ').slice(0, 16)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(trade)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/60 hover:text-amber-300"
            >
              <Edit2 className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDelete(trade.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-1.5 text-xs font-medium text-rose-300 hover:border-rose-500/60 hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-5 p-5">
          {/* Price & Lot Metrics */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div className="rounded-lg border border-slate-800 bg-[#0d131f] p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Entry Price
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-slate-100">
                {trade.entryPrice.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-rose-500/25 bg-[#0d131f] p-3">
              <div className="text-[10px] uppercase tracking-wider text-rose-300/80">
                Stop Loss ({trade.slPips.toFixed(1)}p)
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-rose-300">
                {trade.stopLoss.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-500/25 bg-[#0d131f] p-3">
              <div className="text-[10px] uppercase tracking-wider text-emerald-300/80">
                Take Profit
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-emerald-300">
                {trade.takeProfit.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0d131f] p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Actual Exit
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-slate-100">
                {trade.exitPrice.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-amber-500/25 bg-[#0d131f] p-3">
              <div className="text-[10px] uppercase tracking-wider text-amber-300/80">
                Lot Size
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-amber-300">
                {trade.lotSize.toFixed(2)} lots
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#0d131f] p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Planned R:R
              </div>
              <div className="mt-1 text-base font-semibold text-amber-400">
                1 : {trade.plannedRRR.toFixed(2)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0d131f] p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Risk ({riskPct.toFixed(2)}%)
              </div>
              <div className="mt-1 text-base font-semibold text-rose-300">
                -{formatCurrency(trade.riskAmount, currency)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0d131f] p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Realized R
              </div>
              <div
                className={`mt-1 text-base font-semibold ${
                  trade.rMultiple > 0
                    ? 'text-emerald-400'
                    : trade.rMultiple < 0
                      ? 'text-rose-400'
                      : 'text-slate-200'
                }`}
              >
                {trade.rMultiple > 0 ? '+' : ''}
                {trade.rMultiple.toFixed(2)}R
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0d131f] p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Net P&amp;L ({returnPct >= 0 ? '+' : ''}
                {returnPct.toFixed(2)}%)
              </div>
              <div
                className={`mt-1 text-base font-semibold ${
                  trade.pnl > 0
                    ? 'text-emerald-400'
                    : trade.pnl < 0
                      ? 'text-rose-400'
                      : 'text-slate-200'
                }`}
              >
                {trade.pnl > 0 ? '+' : ''}
                {formatCurrency(trade.pnl, currency)}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0d131f] p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                Session
              </div>
              <div className="mt-1 text-sm font-semibold text-slate-200">
                {trade.setup || '—'}
              </div>
            </div>
          </div>

          {/* Checklist + Mistakes & Notes */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-[#0d131f] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Strategy Confluence Checklist
                </span>
                <span className="text-xs font-semibold text-slate-300">
                  {trade.mode === 'BackTest'
                    ? `${trade.checklist.filter((i) => i !== 'Daily limit max 2.5% risk').length} / ${CHECKLIST_ITEMS.length - 1}`
                    : `${trade.checklist.length} / ${CHECKLIST_ITEMS.length}`}
                </span>
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {CONFLUENCE_CHECKLIST_ITEMS.map((item) => {
                  const checked = trade.checklist.includes(item);
                  return (
                    <div
                      key={item}
                      className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                        checked
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-800 bg-[#0b0f17] text-slate-500'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      ) : (
                        <Square className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                      )}
                      <span className="truncate">{item}</span>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-slate-800 pt-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-300">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                  Risk Management
                </div>
                <div className="space-y-1.5">
                  {(trade.mode === 'BackTest'
                    ? RISK_MANAGEMENT_ITEMS.filter(
                        (item) => item !== 'Daily limit max 2.5% risk'
                      )
                    : RISK_MANAGEMENT_ITEMS
                  ).map((item) => {
                    const checked = trade.checklist.includes(item);
                    return (
                      <div
                        key={item}
                        className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                          checked
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-slate-800 bg-[#0b0f17] text-slate-500'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        ) : (
                          <Square className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                        )}
                        <span>{item}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-rose-500/25 bg-[#0d131f] p-4">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-rose-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Mistakes
                </div>
                <p className="text-sm text-slate-200">
                  {trade.mistakes && trade.mistakes !== 'None' ? (
                    <span className="rounded bg-rose-500/15 px-2 py-0.5 text-rose-300">
                      {trade.mistakes}
                    </span>
                  ) : (
                    <span className="text-emerald-400">None — Clean Execution</span>
                  )}
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-[#0d131f] p-4">
                <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Trading Notes
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                  {trade.notes || 'No notes recorded for this trade.'}
                </p>
              </div>
            </div>
          </div>

          {/* Chart Screenshot */}
          <div className="rounded-xl border border-slate-800 bg-[#0d131f] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <ImageIcon className="h-4 w-4 text-amber-400" />
                Trade Chart Screenshot
              </div>
              {trade.imageDriveUrl && (
                <a
                  href={trade.imageDriveUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
                >
                  Open in Google Drive
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {!hasImageReference ? (
              <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
                No chart screenshot uploaded for this trade. Click{' '}
                <strong>Edit</strong> to paste or upload an image.
              </div>
            ) : loadingImage ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                Loading screenshot from Google Drive...
              </div>
            ) : resolvedImageSrc ? (
              <div className="space-y-2">
                <img
                  src={resolvedImageSrc}
                  alt={`XAUUSD trade chart ${trade.date}`}
                  onClick={() => setZoomImage((z) => !z)}
                  title="Click to toggle zoom"
                  className={`w-full cursor-zoom-in rounded-lg border border-slate-800 bg-[#0b0f17] object-contain transition ${
                    zoomImage ? 'max-h-[75vh]' : 'max-h-96'
                  }`}
                />
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{trade.imageFileName || 'Chart Screenshot'}</span>
                  <span>
                    {trade.imageDriveFileId
                      ? 'Stored in Google Drive'
                      : 'Stored locally'}
                  </span>
                </div>
              </div>
            ) : !driveToken && trade.imageDriveFileId ? (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-6 text-center text-xs text-slate-300">
                <p>
                  This screenshot is stored privately in your Google Drive. Sign in to Google Sheets &amp; Drive to view it directly here.
                </p>
                <button
                  type="button"
                  onClick={onOpenDriveConnect}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Cloud className="h-4 w-4" />
                  Sign in to Google Drive
                </button>
              </div>
            ) : (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300">
                {imageError || 'Unable to load image preview.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
