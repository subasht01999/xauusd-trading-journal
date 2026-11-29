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
  calculatePnlDollars,
  calculateRealizedR,
  calculateRiskDollars,
  calculateSlPips,
  computeAnalytics,
  getOutcome,
  sortTradesChronologically,
} from '../utils/analytics';

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/spreadsheets',
].join(' ');

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const TRADE_SHEET_HEADERS = [
  'ID',
  'Date',
  'Pair',
  'Mode',
  'Account',
  'Category',
  'Direction',
  'Session',
  'EntryPrice',
  'StopLoss',
  'TakeProfit',
  'ExitPrice',
  'LotSize',
  'SLPips',
  'PlannedRRR',
  'RiskAmount',
  'RMultiple',
  'PnL',
  'Outcome',
  'Checklist',
  'Mistakes',
  'Notes',
  'ImageDriveFileId',
  'ImageDriveUrl',
  'ImageFileName',
];

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken: (opts?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: TokenResponse) => void;
          }) => TokenClient;
        };
      };
    };
  }
}

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () =>
        reject(new Error('Failed to load Google Identity Services script.'))
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(
        new Error(
          'Could not load Google Sign-In script. Check your internet connection.'
        )
      );
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestGoogleAccessToken(
  clientId: string,
  prompt: 'consent' | '' = ''
): Promise<{ token: string; expiresAt: number }> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Please enter your Google OAuth Client ID first.');
  }
  if (!trimmed.endsWith('.apps.googleusercontent.com')) {
    throw new Error(
      'Invalid Google OAuth Client ID. It must end with ".apps.googleusercontent.com".'
    );
  }

  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services did not initialize.');
  }

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: trimmed,
      scope: GOOGLE_SCOPES,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description ||
                resp.error ||
                'Google authorization was cancelled.'
            )
          );
          return;
        }
        const expiresInSec = resp.expires_in ?? 3500;
        resolve({
          token: resp.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
        });
      },
    });
    client.requestAccessToken({ prompt });
  });
}

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

async function driveFetch<T>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google API error (${res.status}): ${text}`);
  }
  return (await res.json()) as T;
}

async function findOrCreateFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<string> {
  const parentClause = parentId ? ` and '${parentId}' in parents` : '';
  const q = encodeURIComponent(
    `mimeType='${FOLDER_MIME}' and name='${name.replace(/'/g, "\\'")}' and trashed=false${parentClause}`
  );
  const found = await driveFetch<{ files?: DriveFileMeta[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
    accessToken
  );
  if (found.files && found.files.length > 0) {
    return found.files[0].id;
  }

  const created = await driveFetch<DriveFileMeta>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        mimeType: FOLDER_MIME,
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    }
  );
  return created.id;
}

export async function ensureJournalFolders(accessToken: string): Promise<{
  journalFolderId: string;
  screenshotsFolderId: string;
}> {
  const journalFolderId = await findOrCreateFolder(
    accessToken,
    'XAUUSD Trading Journal'
  );
  const screenshotsFolderId = await findOrCreateFolder(
    accessToken,
    'Screenshots',
    journalFolderId
  );
  return { journalFolderId, screenshotsFolderId };
}

const REQUIRED_TABS = [
  'Real_25k',
  'Real_6k',
  'Real_5k',
  'Real_New',
  'BackTest',
  'Analytics_Summary',
];

async function ensureRequiredTabs(
  accessToken: string,
  spreadsheetId: string,
  existingTitles: string[]
) {
  const missing = REQUIRED_TABS.filter(
    (title) => !existingTitles.includes(title)
  );
  if (missing.length === 0) return;

  await driveFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: missing.map((title) => ({
          addSheet: {
            properties: {
              title,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        })),
      }),
    }
  );
}

export async function ensureLinkedSpreadsheet(
  accessToken: string,
  journalFolderId: string,
  existingIdOrUrl: string,
  title: string
): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  isNew: boolean;
}> {
  const cleanedId = extractSpreadsheetId(existingIdOrUrl);

  if (cleanedId) {
    try {
      const meta = await driveFetch<{
        spreadsheetId: string;
        spreadsheetUrl: string;
        properties?: { title?: string };
        sheets?: Array<{ properties?: { title?: string } }>;
      }>(
        `https://sheets.googleapis.com/v4/spreadsheets/${cleanedId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
        accessToken
      );

      const existingTitles = (meta.sheets ?? [])
        .map((s) => s.properties?.title || '')
        .filter(Boolean);
      await ensureRequiredTabs(accessToken, meta.spreadsheetId, existingTitles);

      return {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetUrl:
          meta.spreadsheetUrl ||
          `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`,
        title: meta.properties?.title || title,
        isNew: false,
      };
    } catch {
      // Fall through
    }
  }

  const safeTitle = title.trim() || 'XAUUSD Trading Journal';
  const q = encodeURIComponent(
    `mimeType='${SHEET_MIME}' and name='${safeTitle.replace(/'/g, "\\'")}' and trashed=false`
  );
  const existingSheets = await driveFetch<{ files?: DriveFileMeta[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)`,
    accessToken
  );

  if (existingSheets.files && existingSheets.files.length > 0) {
    const file = existingSheets.files[0];
    const meta = await driveFetch<{
      sheets?: Array<{ properties?: { title?: string } }>;
    }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${file.id}?fields=sheets.properties.title`,
      accessToken
    );
    const existingTitles = (meta.sheets ?? [])
      .map((s) => s.properties?.title || '')
      .filter(Boolean);
    await ensureRequiredTabs(accessToken, file.id, existingTitles);

    return {
      spreadsheetId: file.id,
      spreadsheetUrl:
        file.webViewLink ||
        `https://docs.google.com/spreadsheets/d/${file.id}/edit`,
      title: file.name,
      isNew: false,
    };
  }

  const created = await driveFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: { title: safeTitle },
      sheets: REQUIRED_TABS.map((tabTitle) => ({
        properties: {
          title: tabTitle,
          gridProperties: { frozenRowCount: 1 },
        },
      })),
    }),
  });

  try {
    const fileMeta = await driveFetch<{ parents?: string[] }>(
      `https://www.googleapis.com/drive/v3/files/${created.spreadsheetId}?fields=parents`,
      accessToken
    );
    const prevParents = (fileMeta.parents ?? []).join(',');
    await driveFetch(
      `https://www.googleapis.com/drive/v3/files/${created.spreadsheetId}?addParents=${journalFolderId}&removeParents=${prevParents}`,
      accessToken,
      { method: 'PATCH' }
    );
  } catch {
    // non-fatal
  }

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    title: created.properties?.title || safeTitle,
    isNew: true,
  };
}

function parseTradeValues(
  rows: string[][],
  forcedMode: JournalMode,
  forcedAccountKey: RealAccountKey,
  defaultLotSize: number
): Trade[] {
  if (rows.length <= 1) return [];

  const headerRow = rows[0].map((h) => h.trim().toLowerCase());
  const colIndex = (aliases: string[], fallback: number): number => {
    for (const a of aliases) {
      const idx = headerRow.indexOf(a.toLowerCase());
      if (idx !== -1) return idx;
    }
    return fallback;
  };

  const idxId = colIndex(['id'], 0);
  const idxDate = colIndex(['date', 'datetime'], 1);
  const idxCat = colIndex(['category', 'tradecategory'], 5);
  const idxDir = colIndex(['direction', 'side'], 6);
  const idxSession = colIndex(['session', 'setup', 'strategy'], 7);
  const idxEntry = colIndex(['entryprice', 'entry'], 8);
  const idxSl = colIndex(['stoploss', 'sl'], 9);
  const idxTp = colIndex(['takeprofit', 'tp'], 10);
  const idxExit = colIndex(['exitprice', 'exit'], 11);
  const idxLot = colIndex(['lotsize', 'lot', 'lots'], 12);
  const idxPips = colIndex(['slpips', 'pips'], 13);
  const idxPlanned = colIndex(['plannedrrr', 'rrr'], 14);
  const idxRisk = colIndex(['riskamount', 'risk'], 15);
  const idxR = colIndex(['rmultiple', 'r'], 16);
  const idxPnl = colIndex(['pnl', 'return'], 17);
  const idxChecklist = colIndex(['checklist'], 19);
  const idxMistakes = colIndex(['mistakes', 'mistake'], 20);
  const idxNotes = colIndex(['notes', 'note'], 21);
  const idxImgId = colIndex(['imagedrivefileid', 'imageid'], 22);
  const idxImgUrl = colIndex(['imagedriveurl', 'imageurl'], 23);
  const idxImgName = colIndex(['imagefilename'], 24);

  const trades: Trade[] = [];
  rows.slice(1).forEach((row, i) => {
    const date = (row[idxDate] || '').trim();
    const entryPrice = Number(row[idxEntry] || 0);
    const stopLoss = Number(row[idxSl] || 0);
    const takeProfit = Number(row[idxTp] || 0);
    const exitPrice = Number(row[idxExit] || entryPrice);
    if (!date && entryPrice === 0 && !row[idxR]) return;

    const dirRaw = (row[idxDir] || 'Long').trim().toLowerCase();
    const direction: Direction =
      dirRaw === 'short' || dirRaw === 'sell' ? 'Short' : 'Long';

    const lotVal = Number(row[idxLot]);
    const lotSize =
      Number.isFinite(lotVal) && lotVal > 0 ? lotVal : defaultLotSize;

    const slPips =
      Number(row[idxPips]) > 0
        ? Number(row[idxPips])
        : calculateSlPips(entryPrice, stopLoss);

    const riskAmount =
      Number(row[idxRisk]) > 0
        ? Number(row[idxRisk])
        : calculateRiskDollars(entryPrice, stopLoss, lotSize);

    let rMultiple = Number(row[idxR]);
    if (
      !Number.isFinite(rMultiple) ||
      row[idxR] === '' ||
      row[idxR] === undefined
    ) {
      rMultiple =
        calculateRealizedR(direction, entryPrice, stopLoss, exitPrice) ?? 0;
    }

    let pnl = Number(row[idxPnl]);
    if (!Number.isFinite(pnl) || row[idxPnl] === '' || row[idxPnl] === undefined) {
      pnl =
        entryPrice > 0 && exitPrice > 0
          ? calculatePnlDollars(direction, entryPrice, exitPrice, lotSize)
          : rMultiple * riskAmount;
    }

    const plannedRRR =
      calculatePlannedRRR(direction, entryPrice, stopLoss, takeProfit) ??
      (Number(row[idxPlanned]) || 0);

    const catRaw = (row[idxCat] || '').trim().toLowerCase();
    const tradeCategory: TradeCategory =
      catRaw === 'current' ? 'Current' : 'Past';

    const checklistStr = (row[idxChecklist] || '').trim();
    const checklist = checklistStr
      ? checklistStr
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    trades.push({
      id:
        (row[idxId] || '').trim() ||
        `sheet-${forcedMode}-${forcedAccountKey}-${i + 1}-${Date.now()}`,
      date: date || new Date().toISOString().slice(0, 16),
      pair: 'XAUUSD',
      mode: forcedMode,
      accountKey: forcedAccountKey,
      tradeCategory,
      direction,
      setup: (row[idxSession] || '').trim(),
      entryPrice,
      stopLoss,
      takeProfit,
      exitPrice,
      lotSize,
      slPips: Number(slPips.toFixed(1)),
      plannedRRR: Number(plannedRRR.toFixed(2)),
      riskAmount: Number(riskAmount.toFixed(2)),
      rMultiple: Number(rMultiple.toFixed(4)),
      pnl: Number(pnl.toFixed(2)),
      checklist,
      mistakes: (row[idxMistakes] || '').trim(),
      notes: (row[idxNotes] || '').trim(),
      imageDriveFileId: (row[idxImgId] || '').trim() || undefined,
      imageDriveUrl: (row[idxImgUrl] || '').trim() || undefined,
      imageFileName: (row[idxImgName] || '').trim() || undefined,
    });
  });

  return trades;
}

async function readSingleTab(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<string[][]> {
  try {
    const range = encodeURIComponent(`${tabName}!A1:Y2000`);
    const data = await driveFetch<{ values?: string[][] }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}`,
      accessToken
    );
    return data.values ?? [];
  } catch {
    return [];
  }
}

export async function readAllTradesFromSheet(
  accessToken: string,
  spreadsheetId: string,
  defaultLotSize: number
): Promise<{
  realByAccount: Record<RealAccountKey, Trade[]>;
  backTestTrades: Trade[];
}> {
  const [rows25k, rows6k, rows5k, rowsNew, rowsBt] = await Promise.all([
    readSingleTab(accessToken, spreadsheetId, 'Real_25k'),
    readSingleTab(accessToken, spreadsheetId, 'Real_6k'),
    readSingleTab(accessToken, spreadsheetId, 'Real_5k'),
    readSingleTab(accessToken, spreadsheetId, 'Real_New'),
    readSingleTab(accessToken, spreadsheetId, 'BackTest'),
  ]);

  const realByAccount: Record<RealAccountKey, Trade[]> = {
    '25k': parseTradeValues(rows25k, 'Real', '25k', defaultLotSize),
    '6k': parseTradeValues(rows6k, 'Real', '6k', defaultLotSize),
    '5k': parseTradeValues(rows5k, 'Real', '5k', defaultLotSize),
    new: parseTradeValues(rowsNew, 'Real', 'new', defaultLotSize),
  };

  // Fallback if sheet had legacy 'Real' or 'Trades' tab
  if (
    realByAccount['25k'].length === 0 &&
    realByAccount['6k'].length === 0 &&
    realByAccount['5k'].length === 0 &&
    realByAccount.new.length === 0
  ) {
    const legacyReal = await readSingleTab(accessToken, spreadsheetId, 'Real');
    if (legacyReal.length > 1) {
      realByAccount['25k'] = parseTradeValues(
        legacyReal,
        'Real',
        '25k',
        defaultLotSize
      );
    }
  }

  const backTestTrades = parseTradeValues(
    rowsBt,
    'BackTest',
    '25k',
    defaultLotSize
  );

  return { realByAccount, backTestTrades };
}

async function writeTradeTab(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  trades: Trade[]
) {
  const ordered = sortTradesChronologically(trades);
  const rows = ordered.map((t) => [
    t.id,
    t.date,
    'XAUUSD',
    t.mode,
    t.accountKey,
    t.tradeCategory,
    t.direction,
    t.setup || '',
    t.entryPrice,
    t.stopLoss,
    t.takeProfit,
    t.exitPrice,
    Number(t.lotSize.toFixed(2)),
    Number(t.slPips.toFixed(1)),
    Number(t.plannedRRR.toFixed(2)),
    Number(t.riskAmount.toFixed(2)),
    Number(t.rMultiple.toFixed(4)),
    Number(t.pnl.toFixed(2)),
    getOutcome(t.rMultiple),
    t.checklist.join(', '),
    t.mistakes || '',
    t.notes || '',
    t.imageDriveFileId || '',
    t.imageDriveUrl || '',
    t.imageFileName || '',
  ]);

  await driveFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${tabName}!A1:Y5000`)}:clear`,
    accessToken,
    { method: 'POST', headers: { 'Content-Type': 'application/json' } }
  );

  await driveFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(`${tabName}!A1`)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: [TRADE_SHEET_HEADERS, ...rows] }),
    }
  );
}

export async function writeAllTradesToSheet(
  accessToken: string,
  spreadsheetId: string,
  realByAccount: Record<RealAccountKey, Trade[]>,
  backTestTrades: Trade[],
  settings: JournalSettings
): Promise<void> {
  await Promise.all([
    ...REAL_ACCOUNTS.map((acc) =>
      writeTradeTab(
        accessToken,
        spreadsheetId,
        acc.sheetName,
        realByAccount[acc.key] ?? []
      )
    ),
    writeTradeTab(accessToken, spreadsheetId, 'BackTest', backTestTrades),
  ]);

  try {
    const summaryRows: Array<Array<string | number>> = [
      [
        'Sheet',
        'Starting Balance',
        'Current Balance',
        'Trades',
        'Win Rate (%)',
        'Total R',
        'Net PnL',
        'Return (%)',
      ],
    ];
    for (const acc of REAL_ACCOUNTS) {
      const startBal =
        acc.key === 'new' ? settings.newAccountBalance : acc.defaultBalance;
      const a = computeAnalytics(realByAccount[acc.key] ?? [], startBal);
      summaryRows.push([
        acc.sheetName,
        a.accountBalanceStart,
        Number(a.accountBalanceCurrent.toFixed(2)),
        a.totalTrades,
        Number(a.winRate.toFixed(2)),
        Number(a.totalR.toFixed(2)),
        Number(a.actualTotalPnl.toFixed(2)),
        Number(a.accountReturnPct.toFixed(2)),
      ]);
    }
    const btA = computeAnalytics(backTestTrades, settings.backTestBalance);
    summaryRows.push([
      'BackTest',
      btA.accountBalanceStart,
      Number(btA.accountBalanceCurrent.toFixed(2)),
      btA.totalTrades,
      Number(btA.winRate.toFixed(2)),
      Number(btA.totalR.toFixed(2)),
      Number(btA.actualTotalPnl.toFixed(2)),
      Number(btA.accountReturnPct.toFixed(2)),
    ]);

    await driveFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Analytics_Summary!A1')}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: summaryRows }),
      }
    );
  } catch {
    // Non-fatal
  }
}

export async function uploadTradeImageToDrive(
  accessToken: string,
  file: File,
  screenshotsFolderId: string,
  tradeId: string
): Promise<DriveFileMeta> {
  const safeExt = file.name.split('.').pop() || 'png';
  const fileName = `XAUUSD_${tradeId}_${Date.now()}.${safeExt}`;

  const metadata = {
    name: fileName,
    parents: [screenshotsFolderId],
  };

  const boundary = `-------xauusd_img_${Date.now()}`;
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const metaPart =
    `${delimiter}Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify(metadata);
  const fileHeader = `${delimiter}Content-Type: ${file.type || 'image/png'}\r\n\r\n`;

  const buffer = await file.arrayBuffer();
  const encoder = new TextEncoder();
  const bodyBlob = new Blob(
    [
      encoder.encode(metaPart),
      encoder.encode(fileHeader),
      new Uint8Array(buffer),
      encoder.encode(closeDelimiter),
    ],
    { type: `multipart/related; boundary="${boundary}"` }
  );

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: bodyBlob,
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to upload trade image to Drive (${res.status}): ${text}`);
  }
  return (await res.json()) as DriveFileMeta;
}

export async function fetchDriveImageBlobUrl(
  accessToken: string,
  fileId: string
): Promise<string> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Could not load image from Google Drive (${res.status}).`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function uploadExcelBackupToDrive(
  accessToken: string,
  fileName: string,
  buffer: ArrayBuffer,
  folderId?: string,
  existingFileId?: string
): Promise<DriveFileMeta> {
  const safeName = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;

  let targetId = existingFileId;
  if (!targetId) {
    const q = encodeURIComponent(
      `mimeType='${XLSX_MIME}' and name='${safeName.replace(/'/g, "\\'")}' and trashed=false`
    );
    const list = await driveFetch<{ files?: DriveFileMeta[] }>(
      `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
      accessToken
    );
    if (list.files && list.files.length > 0) targetId = list.files[0].id;
  }

  const metadata = targetId
    ? { name: safeName }
    : {
        name: safeName,
        mimeType: XLSX_MIME,
        ...(folderId ? { parents: [folderId] } : {}),
      };

  const boundary = `-------xauusd_xlsx_${Date.now()}`;
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;
  const encoder = new TextEncoder();

  const bodyBlob = new Blob(
    [
      encoder.encode(
        `${delimiter}Content-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}`
      ),
      encoder.encode(`${delimiter}Content-Type: ${XLSX_MIME}\r\n\r\n`),
      new Uint8Array(buffer),
      encoder.encode(closeDelimiter),
    ],
    { type: `multipart/related; boundary="${boundary}"` }
  );

  const url = targetId
    ? `https://www.googleapis.com/upload/drive/v3/files/${targetId}?uploadType=multipart&fields=id,name,modifiedTime,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,webViewLink';

  const res = await fetch(url, {
    method: targetId ? 'PATCH' : 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body: bodyBlob,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to upload Excel backup (${res.status}): ${text}`);
  }
  return (await res.json()) as DriveFileMeta;
}
