import * as XLSX from 'xlsx';
import {
  REAL_ACCOUNTS,
  type Direction,
  type JournalMode,
  type JournalSettings,
  type RealAccountKey,
  type Trade,
  type TradeCategory,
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
  Account: string;
  Category: string;
  Direction: string;
  Session: string;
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
  Mistakes: string;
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
        Account: '',
        Category: '',
        Direction: 'Long',
        Session: '',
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
        Mistakes: '',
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
    Account: t.accountKey,
    Category: t.tradeCategory,
    Direction: t.direction,
    Session: t.setup || '',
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
    Mistakes: t.mistakes || '',
    Notes: t.notes || '',
    ImageDriveFileId: t.imageDriveFileId || '',
    ImageDriveUrl: t.imageDriveUrl || '',
    ImageFileName: t.imageFileName || '',
  }));
}

function buildAnalyticsRows(
  realByAccount: Record<RealAccountKey, Trade[]>,
  backTestTrades: Trade[],
  settings: JournalSettings
) {
  const rows: Array<{
    Sheet: string;
    StartingBalance: number;
    CurrentBalance: number;
    Trades: number;
    WinRatePct: number;
    TotalR: number;
    NetPnL: number;
    ReturnPct: number;
  }> = [];

  for (const acc of REAL_ACCOUNTS) {
    const startBal =
      acc.key === 'new' ? settings.newAccountBalance : acc.defaultBalance;
    const a = computeAnalytics(realByAccount[acc.key] ?? [], startBal);
    rows.push({
      Sheet: acc.sheetName,
      StartingBalance: a.accountBalanceStart,
      CurrentBalance: Number(a.accountBalanceCurrent.toFixed(2)),
      Trades: a.totalTrades,
      WinRatePct: Number(a.winRate.toFixed(2)),
      TotalR: Number(a.totalR.toFixed(2)),
      NetPnL: Number(a.actualTotalPnl.toFixed(2)),
      ReturnPct: Number(a.accountReturnPct.toFixed(2)),
    });
  }

  const btA = computeAnalytics(backTestTrades, settings.backTestBalance);
  rows.push({
    Sheet: 'BackTest',
    StartingBalance: btA.accountBalanceStart,
    CurrentBalance: Number(btA.accountBalanceCurrent.toFixed(2)),
    Trades: btA.totalTrades,
    WinRatePct: Number(btA.winRate.toFixed(2)),
    TotalR: Number(btA.totalR.toFixed(2)),
    NetPnL: Number(btA.actualTotalPnl.toFixed(2)),
    ReturnPct: Number(btA.accountReturnPct.toFixed(2)),
  });

  return rows;
}

const TRADE_COL_WIDTHS = [
  { wch: 16 },
  { wch: 18 },
  { wch: 10 },
  { wch: 10 },
  { wch: 10 },
  { wch: 10 },
  { wch: 10 },
  { wch: 12 },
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
  { wch: 24 },
  { wch: 36 },
  { wch: 24 },
  { wch: 32 },
  { wch: 20 },
];

export function buildWorkbook(
  realByAccount: Record<RealAccountKey, Trade[]>,
  backTestTrades: Trade[],
  settings: JournalSettings
): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();

  for (const acc of REAL_ACCOUNTS) {
    const sheet = XLSX.utils.json_to_sheet(
      tradesToSheetRows(realByAccount[acc.key] ?? [])
    );
    sheet['!cols'] = TRADE_COL_WIDTHS;
    XLSX.utils.book_append_sheet(wb, sheet, acc.sheetName);
  }

  const backTestSheet = XLSX.utils.json_to_sheet(
    tradesToSheetRows(backTestTrades)
  );
  backTestSheet['!cols'] = TRADE_COL_WIDTHS;
  XLSX.utils.book_append_sheet(wb, backTestSheet, 'BackTest');

  const analyticsSheet = XLSX.utils.json_to_sheet(
    buildAnalyticsRows(realByAccount, backTestTrades, settings)
  );
  analyticsSheet['!cols'] = [
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 14 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, analyticsSheet, 'Analytics_Summary');

  const settingsSheet = XLSX.utils.json_to_sheet([
    { Key: 'defaultLotSize', Value: settings.defaultLotSize },
    { Key: 'newAccountBalance', Value: settings.newAccountBalance },
    { Key: 'backTestBalance', Value: settings.backTestBalance },
    { Key: 'currency', Value: settings.currency },
    { Key: 'spreadsheetId', Value: settings.spreadsheetId },
  ]);
  settingsSheet['!cols'] = [{ wch: 22 }, { wch: 38 }];
  XLSX.utils.book_append_sheet(wb, settingsSheet, 'Settings');

  return wb;
}

export function workbookToArrayBuffer(wb: XLSX.WorkBook): ArrayBuffer {
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
}

export function downloadExcelFile(
  realByAccount: Record<RealAccountKey, Trade[]>,
  backTestTrades: Trade[],
  settings: JournalSettings
): void {
  const wb = buildWorkbook(realByAccount, backTestTrades, settings);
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
  forcedAccountKey: RealAccountKey,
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
      id: String(
        row.ID ??
          row.id ??
          `import-${forcedMode}-${forcedAccountKey}-${Date.now()}-${index}`
      ),
      date: normalizedDate,
      pair: 'XAUUSD',
      mode: forcedMode,
      accountKey: forcedAccountKey,
      tradeCategory,
      direction,
      setup: String(
        row.Session ?? row.Setup ?? row.Strategy ?? row.setup ?? ''
      ).trim(),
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
      mistakes: String(row.Mistakes ?? row.mistakes ?? '').trim(),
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
  realByAccount: Record<RealAccountKey, Trade[]>;
  backTestTrades: Trade[];
  defaultLotSize?: number;
  newAccountBalance?: number;
  currency?: string;
} {
  const wb = XLSX.read(buffer, { type: 'array' });
  if (wb.SheetNames.length === 0) {
    throw new Error('The Excel file does not contain any readable sheets.');
  }

  const realByAccount: Record<RealAccountKey, Trade[]> = {
    '25k': [],
    '6k': [],
    '5k': [],
    new: [],
  };

  for (const acc of REAL_ACCOUNTS) {
    const match = wb.SheetNames.find(
      (n) => n.toLowerCase() === acc.sheetName.toLowerCase()
    );
    if (match) {
      realByAccount[acc.key] = parseSheetRows(
        wb.Sheets[match],
        'Real',
        acc.key,
        defaultLotSize
      );
    }
  }

  // Fallback for legacy single 'Real' or 'Trades' sheet
  if (
    realByAccount['25k'].length === 0 &&
    realByAccount['6k'].length === 0 &&
    realByAccount['5k'].length === 0 &&
    realByAccount.new.length === 0
  ) {
    const legacy = wb.SheetNames.find(
      (n) => n.toLowerCase() === 'real' || n.toLowerCase() === 'trades'
    );
    if (legacy) {
      realByAccount['25k'] = parseSheetRows(
        wb.Sheets[legacy],
        'Real',
        '25k',
        defaultLotSize
      );
    }
  }

  const backTestSheetName = wb.SheetNames.find(
    (n) => n.toLowerCase() === 'backtest'
  );
  const backTestTrades = backTestSheetName
    ? parseSheetRows(
        wb.Sheets[backTestSheetName],
        'BackTest',
        '25k',
        defaultLotSize
      )
    : [];

  let parsedLotSize: number | undefined;
  let newAccountBalance: number | undefined;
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
      if (r.Key === 'newAccountBalance' && Number(r.Value) > 0) {
        newAccountBalance = Number(r.Value);
      }
      if (r.Key === 'currency' && typeof r.Value === 'string') {
        currency = r.Value;
      }
    }
  }

  return {
    realByAccount,
    backTestTrades,
    defaultLotSize: parsedLotSize,
    newAccountBalance,
    currency,
  };
}
