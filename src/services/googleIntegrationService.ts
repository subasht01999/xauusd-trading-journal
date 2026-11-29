import type {
  Direction,
  JournalAnalytics,
  JournalSettings,
  Trade,
} from '../types/trade';
import {
  calculatePlannedRRR,
  calculateRealizedR,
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
  'Direction',
  'Setup',
  'EntryPrice',
  'StopLoss',
  'TakeProfit',
  'ExitPrice',
  'PlannedRRR',
  'RiskAmount',
  'RMultiple',
  'PnL',
  'Outcome',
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
      'Invalid Google OAuth Client ID. It must end with ".apps.googleusercontent.com" (do not paste a GitHub token or Client Secret).'
    );
  }

  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services did not initialize.');
  }

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId.trim(),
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

export async function ensureLinkedSpreadsheet(
  accessToken: string,
  journalFolderId: string,
  existingIdOrUrl: string,
  title: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; title: string; isNew: boolean }> {
  const cleanedId = extractSpreadsheetId(existingIdOrUrl);

  // 1. If user already has a spreadsheet ID, verify it's accessible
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

      const hasTradesTab = meta.sheets?.some(
        (s) => s.properties?.title === 'Trades'
      );
      if (!hasTradesTab) {
        await driveFetch(
          `https://sheets.googleapis.com/v4/spreadsheets/${cleanedId}:batchUpdate`,
          accessToken,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              requests: [{ addSheet: { properties: { title: 'Trades' } } }],
            }),
          }
        );
      }
      return {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetUrl:
          meta.spreadsheetUrl ||
          `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}/edit`,
        title: meta.properties?.title || title,
        isNew: false,
      };
    } catch {
      // Fall through to find/create if stored ID is invalid/deleted
    }
  }

  // 2. Search Drive folder for an existing Google Sheet with the title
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
    return {
      spreadsheetId: file.id,
      spreadsheetUrl:
        file.webViewLink ||
        `https://docs.google.com/spreadsheets/d/${file.id}/edit`,
      title: file.name,
      isNew: false,
    };
  }

  // 3. Create a new Google Sheet with Trades and Analytics tabs
  const created = await driveFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: { title: safeTitle },
      sheets: [
        { properties: { title: 'Trades', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'Analytics' } },
      ],
    }),
  });

  // Move it into the XAUUSD Trading Journal folder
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
    // Non-fatal if moving folder fails
  }

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    title: created.properties?.title || safeTitle,
    isNew: true,
  };
}

export async function readTradesFromSheet(
  accessToken: string,
  spreadsheetId: string,
  defaultRisk: number
): Promise<Trade[]> {
  const range = encodeURIComponent('Trades!A1:R2000');
  const data = await driveFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}`,
    accessToken
  );

  const rows = data.values ?? [];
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
  const idxDir = colIndex(['direction', 'side'], 3);
  const idxSetup = colIndex(['setup', 'strategy'], 4);
  const idxEntry = colIndex(['entryprice', 'entry'], 5);
  const idxSl = colIndex(['stoploss', 'sl'], 6);
  const idxTp = colIndex(['takeprofit', 'tp'], 7);
  const idxExit = colIndex(['exitprice', 'exit'], 8);
  const idxPlanned = colIndex(['plannedrrr', 'rrr'], 9);
  const idxRisk = colIndex(['riskamount', 'risk'], 10);
  const idxR = colIndex(['rmultiple', 'r'], 11);
  const idxPnl = colIndex(['pnl', 'return'], 12);
  const idxNotes = colIndex(['notes', 'note'], 14);
  const idxImgId = colIndex(['imagedrivefileid', 'imageid'], 15);
  const idxImgUrl = colIndex(['imagedriveurl', 'imageurl'], 16);
  const idxImgName = colIndex(['imagefilename'], 17);

  const trades: Trade[] = [];
  rows.slice(1).forEach((row, i) => {
    const date = (row[idxDate] || '').trim();
    const entryPrice = Number(row[idxEntry] || 0);
    const stopLoss = Number(row[idxSl] || 0);
    const takeProfit = Number(row[idxTp] || 0);
    const exitPrice = Number(row[idxExit] || 0);
    if (!date && entryPrice === 0 && !row[idxR]) return;

    const dirRaw = (row[idxDir] || 'Long').trim().toLowerCase();
    const direction: Direction =
      dirRaw === 'short' || dirRaw === 'sell' ? 'Short' : 'Long';

    const riskAmount = Number(row[idxRisk]) > 0 ? Number(row[idxRisk]) : defaultRisk;

    let rMultiple = Number(row[idxR]);
    if (!Number.isFinite(rMultiple) || row[idxR] === '' || row[idxR] === undefined) {
      const fromPrices = calculateRealizedR(
        direction,
        entryPrice,
        stopLoss,
        exitPrice
      );
      rMultiple = fromPrices ?? 0;
    }

    let pnl = Number(row[idxPnl]);
    if (!Number.isFinite(pnl) || row[idxPnl] === '' || row[idxPnl] === undefined) {
      pnl = rMultiple * riskAmount;
    }

    const plannedRRR =
      calculatePlannedRRR(direction, entryPrice, stopLoss, takeProfit) ??
      (Number(row[idxPlanned]) || 0);

    trades.push({
      id: (row[idxId] || '').trim() || `sheet-${i + 1}-${Date.now()}`,
      date: date || new Date().toISOString().slice(0, 16),
      pair: 'XAUUSD',
      direction,
      setup: (row[idxSetup] || '').trim(),
      entryPrice,
      stopLoss,
      takeProfit,
      exitPrice: exitPrice || entryPrice,
      plannedRRR: Number(plannedRRR.toFixed(2)),
      riskAmount,
      rMultiple: Number(rMultiple.toFixed(4)),
      pnl: Number(pnl.toFixed(2)),
      notes: (row[idxNotes] || '').trim(),
      imageDriveFileId: (row[idxImgId] || '').trim() || undefined,
      imageDriveUrl: (row[idxImgUrl] || '').trim() || undefined,
      imageFileName: (row[idxImgName] || '').trim() || undefined,
    });
  });

  return trades;
}

export async function writeTradesToSheet(
  accessToken: string,
  spreadsheetId: string,
  trades: Trade[],
  analytics: JournalAnalytics,
  settings: JournalSettings
): Promise<void> {
  const ordered = sortTradesChronologically(trades);
  const tradeRows = ordered.map((t) => [
    t.id,
    t.date,
    'XAUUSD',
    t.direction,
    t.setup || '',
    t.entryPrice,
    t.stopLoss,
    t.takeProfit,
    t.exitPrice,
    Number(t.plannedRRR.toFixed(2)),
    Number(t.riskAmount.toFixed(2)),
    Number(t.rMultiple.toFixed(4)),
    Number(t.pnl.toFixed(2)),
    getOutcome(t.rMultiple),
    t.notes || '',
    t.imageDriveFileId || '',
    t.imageDriveUrl || '',
    t.imageFileName || '',
  ]);

  // Clear Trades tab first so deleted rows don't linger
  await driveFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Trades!A1:R5000')}:clear`,
    accessToken,
    { method: 'POST', headers: { 'Content-Type': 'application/json' } }
  );

  await driveFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Trades!A1')}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        values: [TRADE_SHEET_HEADERS, ...tradeRows],
      }),
    }
  );

  // Also update Analytics tab if it exists (best-effort)
  try {
    const analyticsValues = [
      ['Metric', 'Value'],
      ['Trades (XAUUSD)', analytics.totalTrades],
      ['Wins / Losses', `${analytics.wins} / ${analytics.losses}`],
      ['Win Rate (%)', Number(analytics.winRate.toFixed(2))],
      ['Expected R / Trade', Number(analytics.expectedR.toFixed(3))],
      ['Avg Win R', Number(analytics.avgWinR.toFixed(3))],
      ['Avg Loss R', Number(analytics.avgLossR.toFixed(3))],
      [
        'RRR Ratio (Risk:Reward)',
        Number.isFinite(analytics.rrrRatio)
          ? `1:${analytics.rrrRatio.toFixed(2)}`
          : '1:Infinity',
      ],
      ['Breakeven Win Rate Needed (%)', Number(analytics.breakevenWinRate.toFixed(2))],
      ['Best Trade (R)', Number(analytics.bestTradeR.toFixed(2))],
      ['Worst Trade (R)', Number(analytics.worstTradeR.toFixed(2))],
      ['Total R (Sum)', Number(analytics.totalR.toFixed(3))],
      [
        'Profit Factor',
        Number.isFinite(analytics.profitFactor)
          ? Number(analytics.profitFactor.toFixed(2))
          : 'Infinity',
      ],
      ['Max Drawdown (R)', Number(analytics.maxDrawdownR.toFixed(2))],
      [
        'Win Streak',
        `${analytics.maxWinStreakCount} (${analytics.maxWinStreakR.toFixed(2)}R)`,
      ],
      [
        'Loss Streak',
        `${analytics.maxLossStreakCount} (${analytics.maxLossStreakR.toFixed(2)}R)`,
      ],
      [
        `Total Return (at ${settings.riskPerTrade}/trade)`,
        Number(analytics.totalReturnAtFixedRisk.toFixed(2)),
      ],
    ];
    await driveFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent('Analytics!A1')}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: analyticsValues }),
      }
    );
  } catch {
    // User's custom Sheet might only have a Trades tab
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
