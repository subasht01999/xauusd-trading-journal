import * as XLSX from 'xlsx';
import type { Direction, JournalSettings, Trade } from '../types/trade';
import {
  calculatePlannedRRR,
  computeAnalytics,
  getOutcome,
  sortTradesChronologically,
} from '../utils/analytics';

interface ExcelTradeRow {
  ID: string;
  Date: string;
  Pair: string;
  Direction: string;
  Setup: string;
  EntryPrice: number;
  StopLoss: number;
  TakeProfit: number;
  ExitPrice: number;
  PlannedRRR: number;
  RiskAmount: number;
  RMultiple: number;
  PnL: number;
  Outcome: string;
  Notes: string;
  ImageDriveFileId: string;
  ImageDriveUrl: string;
  ImageFileName: string;
}

export function buildWorkbook(
  trades: Trade[],
  settings: JournalSettings
): XLSX.WorkBook {
  const ordered = sortTradesChronologically(trades);
  const analytics = computeAnalytics(ordered, settings.riskPerTrade);

  const tradeRows: ExcelTradeRow[] = ordered.map((t) => ({
    ID: t.id,
    Date: t.date,
    Pair: 'XAUUSD',
    Direction: t.direction,
    Setup: t.setup || '',
    EntryPrice: t.entryPrice,
    StopLoss: t.stopLoss,
    TakeProfit: t.takeProfit,
    ExitPrice: t.exitPrice,
    PlannedRRR: Number(t.plannedRRR.toFixed(2)),
    RiskAmount: Number(t.riskAmount.toFixed(2)),
    RMultiple: Number(t.rMultiple.toFixed(4)),
    PnL: Number(t.pnl.toFixed(2)),
    Outcome: getOutcome(t.rMultiple),
    Notes: t.notes || '',
    ImageDriveFileId: t.imageDriveFileId || '',
    ImageDriveUrl: t.imageDriveUrl || '',
    ImageFileName: t.imageFileName || '',
  }));

  const tradesSheet = XLSX.utils.json_to_sheet(
    tradeRows.length > 0
      ? tradeRows
      : [
          {
            ID: '',
            Date: '',
            Pair: 'XAUUSD',
            Direction: 'Long',
            Setup: '',
            EntryPrice: 0,
            StopLoss: 0,
            TakeProfit: 0,
            ExitPrice: 0,
            PlannedRRR: 0,
            RiskAmount: settings.riskPerTrade,
            RMultiple: 0,
            PnL: 0,
            Outcome: '',
            Notes: '',
            ImageDriveFileId: '',
            ImageDriveUrl: '',
            ImageFileName: '',
          },
        ]
  );

  tradesSheet['!cols'] = [
    { wch: 16 },
    { wch: 18 },
    { wch: 10 },
    { wch: 10 },
    { wch: 18 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 36 },
    { wch: 24 },
    { wch: 32 },
    { wch: 20 },
  ];

  const analyticsRows = [
    { Metric: 'Trades (XAUUSD)', Value: analytics.totalTrades },
    { Metric: 'Wins', Value: analytics.wins },
    { Metric: 'Losses', Value: analytics.losses },
    { Metric: 'Breakevens', Value: analytics.breakevens },
    { Metric: 'Win Rate (%)', Value: Number(analytics.winRate.toFixed(2)) },
    { Metric: 'Expected R / Trade', Value: Number(analytics.expectedR.toFixed(3)) },
    { Metric: 'Avg Win R', Value: Number(analytics.avgWinR.toFixed(3)) },
    { Metric: 'Avg Loss R', Value: Number(analytics.avgLossR.toFixed(3)) },
    {
      Metric: 'RRR Ratio (Risk:Reward)',
      Value: Number.isFinite(analytics.rrrRatio)
        ? `1:${analytics.rrrRatio.toFixed(2)}`
        : 'Infinity',
    },
    {
      Metric: 'Breakeven Win Rate Needed (%)',
      Value: Number(analytics.breakevenWinRate.toFixed(2)),
    },
    { Metric: 'Best Trade (R)', Value: Number(analytics.bestTradeR.toFixed(2)) },
    { Metric: 'Worst Trade (R)', Value: Number(analytics.worstTradeR.toFixed(2)) },
    { Metric: 'Total R (Sum)', Value: Number(analytics.totalR.toFixed(3)) },
    {
      Metric: 'Profit Factor',
      Value: Number.isFinite(analytics.profitFactor)
        ? Number(analytics.profitFactor.toFixed(2))
        : 'Infinity',
    },
    { Metric: 'Max Drawdown (R)', Value: Number(analytics.maxDrawdownR.toFixed(2)) },
    {
      Metric: 'Max Win Streak',
      Value: `${analytics.maxWinStreakCount} (${analytics.maxWinStreakR.toFixed(2)}R)`,
    },
    {
      Metric: 'Max Loss Streak',
      Value: `${analytics.maxLossStreakCount} (${analytics.maxLossStreakR.toFixed(2)}R)`,
    },
    {
      Metric: `Total Return (at ${settings.riskPerTrade}/trade)`,
      Value: Number(analytics.totalReturnAtFixedRisk.toFixed(2)),
    },
  ];
  const analyticsSheet = XLSX.utils.json_to_sheet(analyticsRows);
  analyticsSheet['!cols'] = [{ wch: 34 }, { wch: 22 }];

  const settingsSheet = XLSX.utils.json_to_sheet([
    { Key: 'riskPerTrade', Value: settings.riskPerTrade },
    { Key: 'currency', Value: settings.currency },
    { Key: 'spreadsheetId', Value: settings.spreadsheetId },
  ]);
  settingsSheet['!cols'] = [{ wch: 20 }, { wch: 38 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, tradesSheet, 'Trades');
  XLSX.utils.book_append_sheet(wb, analyticsSheet, 'Analytics');
  XLSX.utils.book_append_sheet(wb, settingsSheet, 'Settings');
  return wb;
}

export function workbookToArrayBuffer(wb: XLSX.WorkBook): ArrayBuffer {
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
}

export function downloadExcelFile(
  trades: Trade[],
  settings: JournalSettings
): void {
  const wb = buildWorkbook(trades, settings);
  const dateStr = new Date().toISOString().slice(0, 10);
  const baseName =
    settings.driveFileName.replace(/\.xlsx$/i, '') || 'xauusd-trading-journal';
  XLSX.writeFile(wb, `${baseName}_${dateStr}.xlsx`);
}

function parseDirection(val: unknown): Direction {
  const str = String(val ?? '').trim().toLowerCase();
  return str === 'short' || str === 'sell' ? 'Short' : 'Long';
}

export function parseWorkbookBuffer(buffer: ArrayBuffer): {
  trades: Trade[];
  riskPerTrade?: number;
  currency?: string;
} {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase() === 'trades') ?? wb.SheetNames[0];

  if (!sheetName) {
    throw new Error('The Excel file does not contain any readable sheets.');
  }

  const sheet = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

  const trades: Trade[] = [];
  rawRows.forEach((row, index) => {
    const dateVal = row.Date ?? row.date ?? row.Time ?? row.time;
    const entryPrice = Number(row.EntryPrice ?? row.Entry ?? 0);
    const stopLoss = Number(row.StopLoss ?? row.SL ?? 0);
    const takeProfit = Number(row.TakeProfit ?? row.TP ?? 0);
    const exitPrice = Number(row.ExitPrice ?? row.Exit ?? entryPrice);
    const direction = parseDirection(row.Direction ?? row.Side ?? row.direction);

    const rVal = row.RMultiple ?? row.R ?? row.rMultiple ?? row['R-Multiple'];
    const pnlVal = row.PnL ?? row.pnl ?? row.Profit ?? row.Return;
    const riskVal = row.RiskAmount ?? row.Risk ?? row.riskAmount ?? 500;

    if (!dateVal && (rVal === undefined || rVal === '') && entryPrice === 0) {
      return;
    }

    const riskAmount = Number(riskVal) > 0 ? Number(riskVal) : 500;
    let rMultiple = Number(rVal);
    let pnl = Number(pnlVal);

    if (!Number.isFinite(rMultiple) && Number.isFinite(pnl)) {
      rMultiple = pnl / riskAmount;
    } else if (Number.isFinite(rMultiple) && !Number.isFinite(pnl)) {
      pnl = rMultiple * riskAmount;
    }

    if (!Number.isFinite(rMultiple)) return;

    let normalizedDate = new Date().toISOString().slice(0, 16);
    if (typeof dateVal === 'number') {
      const parsed = XLSX.SSF.parse_date_code(dateVal);
      if (parsed) {
        const y = String(parsed.y).padStart(4, '0');
        const m = String(parsed.m).padStart(2, '0');
        const d = String(parsed.d).padStart(2, '0');
        const hh = String(parsed.H ?? 0).padStart(2, '0');
        const mm = String(parsed.M ?? 0).padStart(2, '0');
        normalizedDate = `${y}-${m}-${d}T${hh}:${mm}`;
      }
    } else if (dateVal) {
      normalizedDate = String(dateVal).trim();
    }

    const computedPlanned =
      calculatePlannedRRR(direction, entryPrice, stopLoss, takeProfit) ??
      (Number(row.PlannedRRR) || Math.max(0, rMultiple));

    trades.push({
      id: String(row.ID ?? row.id ?? `import-${Date.now()}-${index}`),
      date: normalizedDate,
      pair: 'XAUUSD',
      direction,
      setup: String(row.Setup ?? row.Strategy ?? row.setup ?? '').trim(),
      entryPrice,
      stopLoss,
      takeProfit,
      exitPrice,
      plannedRRR: Number(computedPlanned.toFixed(2)),
      riskAmount,
      rMultiple,
      pnl: Number.isFinite(pnl) ? pnl : rMultiple * riskAmount,
      notes: String(row.Notes ?? row.notes ?? '').trim(),
      imageDriveFileId: String(row.ImageDriveFileId ?? '').trim() || undefined,
      imageDriveUrl: String(row.ImageDriveUrl ?? '').trim() || undefined,
      imageFileName: String(row.ImageFileName ?? '').trim() || undefined,
    });
  });

  let riskPerTrade: number | undefined;
  let currency: string | undefined;
  const settingsSheetName = wb.SheetNames.find(
    (n) => n.toLowerCase() === 'settings'
  );
  if (settingsSheetName) {
    const settingsRows = XLSX.utils.sheet_to_json<{ Key: string; Value: unknown }>(
      wb.Sheets[settingsSheetName]
    );
    for (const r of settingsRows) {
      if (r.Key === 'riskPerTrade' && Number(r.Value) > 0) {
        riskPerTrade = Number(r.Value);
      }
      if (r.Key === 'currency' && typeof r.Value === 'string') {
        currency = r.Value;
      }
    }
  }

  return { trades, riskPerTrade, currency };
}
