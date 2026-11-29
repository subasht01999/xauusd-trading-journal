import * as XLSX from 'xlsx';
import type {
  Direction,
  JournalMode,
  JournalSettings,
  Trade,
  TradeCategory,
} from '../types/trade';
import {
  calculatePlannedRRR,
  calculateRiskDollars,
  calculateSlPips,
  computeAnalytics,
  getOutcome,
  sortTradesChronologically,
} from '../utils/analytics';

interface ExcelTradeRow {
  ID: string;
  Date: string;
  Pair: string;
  Mode: string;
  Category: string;
  Direction: string;
  Setup: string;
  EntryPrice: number;
  StopLoss: number;
  TakeProfit: number;
  ExitPrice: number;
  LotSize: number;
  SLPips: number;
  PlannedRRR: number;
  RiskAmount: number;
  RMultiple: number;
  PnL: number;
  Outcome: string;
  Checklist: string;
  Notes: string;
  ImageDriveFileId: string;
  ImageDriveUrl: string;
  ImageFileName: string;
}

function tradesToSheetRows(trades: Trade[]): ExcelTradeRow[] {
  const ordered = sortTradesChronologically(trades);
  if (ordered.length === 0) {
    return [
      {
        ID: '',
        Date: '',
        Pair: 'XAUUSD',
        Mode: '',
        Category: '',
        Direction: 'Long',
        Setup: '',
        EntryPrice: 0,
        StopLoss: 0,
        TakeProfit: 0,
        ExitPrice: 0,
        LotSize: 0.1,
        SLPips: 0,
        PlannedRRR: 0,
        RiskAmount: 0,
        RMultiple: 0,
        PnL: 0,
        Outcome: '',
        Checklist: '',
        Notes: '',
        ImageDriveFileId: '',
        ImageDriveUrl: '',
        ImageFileName: '',
      },
    ];
  }

  return ordered.map((t) => ({
    ID: t.id,
    Date: t.date,
    Pair: 'XAUUSD',
    Mode: t.mode,
    Category: t.tradeCategory,
    Direction: t.direction,
    Setup: t.setup || '',
    EntryPrice: t.entryPrice,
    StopLoss: t.stopLoss,
    TakeProfit: t.takeProfit,
    ExitPrice: t.exitPrice,
    LotSize: Number(t.lotSize.toFixed(2)),
    SLPips: Number(t.slPips.toFixed(1)),
    PlannedRRR: Number(t.plannedRRR.toFixed(2)),
    RiskAmount: Number(t.riskAmount.toFixed(2)),
    RMultiple: Number(t.rMultiple.toFixed(4)),
    PnL: Number(t.pnl.toFixed(2)),
    Outcome: getOutcome(t.rMultiple),
    Checklist: t.checklist.join(', '),
    Notes: t.notes || '',
    ImageDriveFileId: t.imageDriveFileId || '',
    ImageDriveUrl: t.imageDriveUrl || '',
    ImageFileName: t.imageFileName || '',
  }));
}

function buildAnalyticsRows(trades: Trade[], label: string) {
  const analytics = computeAnalytics(trades);
  return [
    { Metric: `Trades (${label} XAUUSD)`, Value: analytics.totalTrades },
    { Metric: 'Wins / Losses', Value: `${analytics.wins} / ${analytics.losses}` },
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
      Metric: 'Total Return (Actual Lot P&L)',
      Value: Number(analytics.actualTotalPnl.toFixed(2)),
    },
  ];
}

const TRADE_COL_WIDTHS = [
  { wch: 16 },
  { wch: 18 },
  { wch: 10 },
  { wch: 10 },
  { wch: 10 },
  { wch: 10 },
  { wch: 18 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
  { wch: 10 },
  { wch: 10 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
  { wch: 12 },
  { wch: 36 },
  { wch: 36 },
  { wch: 24 },
  { wch: 32 },
  { wch: 20 },
];

export function buildWorkbook(
  realTrades: Trade[],
  backTestTrades: Trade[],
  settings: JournalSettings
): XLSX.WorkBook {
  const realSheet = XLSX.utils.json_to_sheet(tradesToSheetRows(realTrades));
  realSheet['!cols'] = TRADE_COL_WIDTHS;

  const backTestSheet = XLSX.utils.json_to_sheet(
    tradesToSheetRows(backTestTrades)
  );
  backTestSheet['!cols'] = TRADE_COL_WIDTHS;

  const realAnalyticsSheet = XLSX.utils.json_to_sheet(
    buildAnalyticsRows(realTrades, 'Real')
  );
  realAnalyticsSheet['!cols'] = [{ wch: 34 }, { wch: 22 }];

  const backTestAnalyticsSheet = XLSX.utils.json_to_sheet(
    buildAnalyticsRows(backTestTrades, 'BackTest')
  );
  backTestAnalyticsSheet['!cols'] = [{ wch: 34 }, { wch: 22 }];

  const settingsSheet = XLSX.utils.json_to_sheet([
    { Key: 'defaultLotSize', Value: settings.defaultLotSize },
    { Key: 'currency', Value: settings.currency },
    { Key: 'spreadsheetId', Value: settings.spreadsheetId },
  ]);
  settingsSheet['!cols'] = [{ wch: 20 }, { wch: 38 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, realSheet, 'Real');
  XLSX.utils.book_append_sheet(wb, backTestSheet, 'BackTest');
  XLSX.utils.book_append_sheet(wb, realAnalyticsSheet, 'Real_Analytics');
  XLSX.utils.book_append_sheet(wb, backTestAnalyticsSheet, 'BackTest_Analytics');
  XLSX.utils.book_append_sheet(wb, settingsSheet, 'Settings');
  return wb;
}

export function workbookToArrayBuffer(wb: XLSX.WorkBook): ArrayBuffer {
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
}

export function downloadExcelFile(
  realTrades: Trade[],
  backTestTrades: Trade[],
  settings: JournalSettings
): void {
  const wb = buildWorkbook(realTrades, backTestTrades, settings);
  const dateStr = new Date().toISOString().slice(0, 10);
  const baseName =
    settings.driveFileName.replace(/\.xlsx$/i, '') || 'xauusd-trading-journal';
  XLSX.writeFile(wb, `${baseName}_${dateStr}.xlsx`);
}

function parseDirection(val: unknown): Direction {
  const str = String(val ?? '').trim().toLowerCase();
  return str === 'short' || str === 'sell' ? 'Short' : 'Long';
}

function parseSheetRows(
  sheet: XLSX.WorkSheet,
  forcedMode: JournalMode,
  defaultLotSize: number
): Trade[] {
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
    const lotVal = Number(row.LotSize ?? row.Lot ?? row.Lots ?? defaultLotSize);
    const lotSize = Number.isFinite(lotVal) && lotVal > 0 ? lotVal : defaultLotSize;

    if (!dateVal && (rVal === undefined || rVal === '') && entryPrice === 0) {
      return;
    }

    const slPips =
      Number(row.SLPips) > 0
        ? Number(row.SLPips)
        : calculateSlPips(entryPrice, stopLoss);
    const riskAmount =
      Number(row.RiskAmount ?? row.Risk) > 0
        ? Number(row.RiskAmount ?? row.Risk)
        : calculateRiskDollars(entryPrice, stopLoss, lotSize);

    let rMultiple = Number(rVal);
    let pnl = Number(pnlVal);
    if (!Number.isFinite(rMultiple) && Number.isFinite(pnl) && riskAmount > 0) {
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

    const plannedRRR =
      calculatePlannedRRR(direction, entryPrice, stopLoss, takeProfit) ??
      (Number(row.PlannedRRR) || Math.max(0, rMultiple));

    const categoryRaw = String(row.Category ?? '').trim().toLowerCase();
    const tradeCategory: TradeCategory =
      categoryRaw === 'current' ? 'Current' : 'Past';

    const checklistStr = String(row.Checklist ?? '').trim();
    const checklist = checklistStr
      ? checklistStr
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    trades.push({
      id: String(row.ID ?? row.id ?? `import-${forcedMode}-${Date.now()}-${index}`),
      date: normalizedDate,
      pair: 'XAUUSD',
      mode: forcedMode,
      tradeCategory,
      direction,
      setup: String(row.Setup ?? row.Strategy ?? row.setup ?? '').trim(),
      entryPrice,
      stopLoss,
      takeProfit,
      exitPrice,
      lotSize,
      slPips: Number(slPips.toFixed(1)),
      plannedRRR: Number(plannedRRR.toFixed(2)),
      riskAmount: Number(riskAmount.toFixed(2)),
      rMultiple,
      pnl: Number.isFinite(pnl) ? pnl : rMultiple * riskAmount,
      checklist,
      notes: String(row.Notes ?? row.notes ?? '').trim(),
      imageDriveFileId: String(row.ImageDriveFileId ?? '').trim() || undefined,
      imageDriveUrl: String(row.ImageDriveUrl ?? '').trim() || undefined,
      imageFileName: String(row.ImageFileName ?? '').trim() || undefined,
    });
  });

  return trades;
}

export function parseWorkbookBuffer(
  buffer: ArrayBuffer,
  defaultLotSize = 0.1
): {
  realTrades: Trade[];
  backTestTrades: Trade[];
  defaultLotSize?: number;
  currency?: string;
} {
  const wb = XLSX.read(buffer, { type: 'array' });
  if (wb.SheetNames.length === 0) {
    throw new Error('The Excel file does not contain any readable sheets.');
  }

  const realSheetName =
    wb.SheetNames.find((n) => n.toLowerCase() === 'real') ??
    wb.SheetNames.find((n) => n.toLowerCase() === 'trades');
  const backTestSheetName = wb.SheetNames.find(
    (n) => n.toLowerCase() === 'backtest'
  );

  const realTrades = realSheetName
    ? parseSheetRows(wb.Sheets[realSheetName], 'Real', defaultLotSize)
    : [];
  const backTestTrades = backTestSheetName
    ? parseSheetRows(wb.Sheets[backTestSheetName], 'BackTest', defaultLotSize)
    : [];

  let parsedLotSize: number | undefined;
  let currency: string | undefined;
  const settingsSheetName = wb.SheetNames.find(
    (n) => n.toLowerCase() === 'settings'
  );
  if (settingsSheetName) {
    const settingsRows = XLSX.utils.sheet_to_json<{ Key: string; Value: unknown }>(
      wb.Sheets[settingsSheetName]
    );
    for (const r of settingsRows) {
      if (r.Key === 'defaultLotSize' && Number(r.Value) > 0) {
        parsedLotSize = Number(r.Value);
      }
      if (r.Key === 'currency' && typeof r.Value === 'string') {
        currency = r.Value;
      }
    }
  }

  return { realTrades, backTestTrades, defaultLotSize: parsedLotSize, currency };
}
