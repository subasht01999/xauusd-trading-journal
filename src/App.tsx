import {
  Cloud,
  Download,
  FileSpreadsheet,
  History,
  RefreshCw,
  Settings,
  Trash,
  Upload,
  Wallet,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarTab } from './components/CalendarTab';
import { CurrentTradeBar } from './components/CurrentTradeBar';
import { DriveSyncModal } from './components/DriveSyncModal';
import { EquityCurveTab } from './components/EquityCurveTab';
import { KpiGrid } from './components/KpiGrid';
import { StreaksTab } from './components/StreaksTab';
import { TradeDetailModal } from './components/TradeDetailModal';
import { TradeModal } from './components/TradeModal';
import { TradesTab } from './components/TradesTab';
import {
  SAMPLE_BACKTEST_TRADES,
  SAMPLE_REAL_TRADES_BY_ACCOUNT,
} from './data/sampleTrades';
import {
  buildWorkbook,
  downloadExcelFile,
  parseWorkbookBuffer,
  workbookToArrayBuffer,
} from './services/excelService';
import {
  ensureJournalFolders,
  ensureLinkedSpreadsheet,
  readAllTradesFromSheet,
  requestGoogleAccessToken,
  uploadExcelBackupToDrive,
  uploadTradeImageToDrive,
  writeAllTradesToSheet,
} from './services/googleIntegrationService';
import {
  REAL_ACCOUNTS,
  type JournalMode,
  type JournalSettings,
  type RealAccountKey,
  type TabKey,
  type Trade,
} from './types/trade';
import {
  computeAnalytics,
  formatCurrency,
  getAccountStartingBalance,
} from './utils/analytics';

const REAL_ACCOUNTS_KEY = 'xauusd_real_accounts_v3';
const BACKTEST_TRADES_KEY = 'xauusd_backtest_trades_v3';
const SETTINGS_STORAGE_KEY = 'xauusd_journal_settings_v3';
const SAMPLE_FLAG_KEY = 'xauusd_journal_is_sample_v3';
const MODE_STORAGE_KEY = 'xauusd_journal_mode_v3';
const ACCOUNT_STORAGE_KEY = 'xauusd_journal_account_v3';

const DEFAULT_GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '181709095878-3i3mvrciuf8d9b17kmnmkgdbkgmmk125.apps.googleusercontent.com';

const DEFAULT_SETTINGS: JournalSettings = {
  defaultLotSize: 0.1,
  newAccountBalance: 10000,
  backTestBalance: 10000,
  currency: '$',
  googleClientId: DEFAULT_GOOGLE_CLIENT_ID,
  spreadsheetId: '',
  spreadsheetTitle: 'XAUUSD Trading Journal',
  driveFileName: 'xauusd-trading-journal.xlsx',
  autoSyncGoogle: true,
};

function loadInitialData(): {
  realByAccount: Record<RealAccountKey, Trade[]>;
  backTestTrades: Trade[];
  isSample: boolean;
} {
  try {
    const rawReal = localStorage.getItem(REAL_ACCOUNTS_KEY);
    const rawBt = localStorage.getItem(BACKTEST_TRADES_KEY);
    if (rawReal || rawBt) {
      const parsedReal = rawReal
        ? (JSON.parse(rawReal) as Partial<Record<RealAccountKey, Trade[]>>)
        : {};
      const realByAccount: Record<RealAccountKey, Trade[]> = {
        '25k': Array.isArray(parsedReal['25k']) ? parsedReal['25k'] : [],
        '6k': Array.isArray(parsedReal['6k']) ? parsedReal['6k'] : [],
        '5k': Array.isArray(parsedReal['5k']) ? parsedReal['5k'] : [],
        new: Array.isArray(parsedReal.new) ? parsedReal.new : [],
      };
      const backTestTrades = rawBt ? (JSON.parse(rawBt) as Trade[]) : [];
      const isSample = localStorage.getItem(SAMPLE_FLAG_KEY) === 'true';
      return {
        realByAccount,
        backTestTrades: Array.isArray(backTestTrades) ? backTestTrades : [],
        isSample,
      };
    }
  } catch {
    // ignore
  }
  localStorage.setItem(SAMPLE_FLAG_KEY, 'true');
  return {
    realByAccount: SAMPLE_REAL_TRADES_BY_ACCOUNT,
    backTestTrades: SAMPLE_BACKTEST_TRADES,
    isSample: true,
  };
}

function loadInitialSettings(): JournalSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<JournalSettings>;
      const savedClientId = (parsed.googleClientId || '').trim();
      const validSavedId = savedClientId.endsWith('.apps.googleusercontent.com')
        ? savedClientId
        : DEFAULT_GOOGLE_CLIENT_ID;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        googleClientId: validSavedId,
      };
    }
  } catch {
    // ignore
  }
  return DEFAULT_SETTINGS;
}

function loadInitialMode(): JournalMode {
  try {
    const saved = localStorage.getItem(MODE_STORAGE_KEY);
    if (saved === 'BackTest') return 'BackTest';
  } catch {
    // ignore
  }
  return 'Real';
}

function loadInitialAccount(): RealAccountKey {
  try {
    const saved = localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (saved === '25k' || saved === '6k' || saved === '5k' || saved === 'new') {
      return saved;
    }
  } catch {
    // ignore
  }
  return '25k';
}

export function App() {
  const initial = useMemo(() => loadInitialData(), []);
  const [realByAccount, setRealByAccount] = useState<
    Record<RealAccountKey, Trade[]>
  >(initial.realByAccount);
  const [backTestTrades, setBackTestTrades] = useState<Trade[]>(
    initial.backTestTrades
  );
  const [isSampleMode, setIsSampleMode] = useState<boolean>(initial.isSample);
  const [mode, setMode] = useState<JournalMode>(loadInitialMode);
  const [accountKey, setAccountKey] =
    useState<RealAccountKey>(loadInitialAccount);
  const [settings, setSettings] = useState<JournalSettings>(loadInitialSettings);

  const [activeTab, setActiveTab] = useState<TabKey>('trades');
  const [showExplanations, setShowExplanations] = useState(false);

  const [isCurrentDropOpen, setIsCurrentDropOpen] = useState(false);
  const [isPastModalOpen, setIsPastModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);

  const [isDriveModalOpen, setIsDriveModalOpen] = useState(false);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveStatus, setDriveStatus] = useState('');
  const [driveError, setDriveError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'ok' | 'err' } | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const tokenExpiryTimerRef = useRef<number | null>(null);
  const currentBarRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(REAL_ACCOUNTS_KEY, JSON.stringify(realByAccount));
    } catch {
      // ignore quota errors
    }
  }, [realByAccount]);

  useEffect(() => {
    try {
      localStorage.setItem(BACKTEST_TRADES_KEY, JSON.stringify(backTestTrades));
    } catch {
      // ignore
    }
  }, [backTestTrades]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(MODE_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }, [mode]);

  useEffect(() => {
    try {
      localStorage.setItem(ACCOUNT_STORAGE_KEY, accountKey);
    } catch {
      // ignore
    }
  }, [accountKey]);

  const totalRealTradesCount = useMemo(
    () =>
      REAL_ACCOUNTS.reduce(
        (sum, acc) => sum + (realByAccount[acc.key]?.length ?? 0),
        0
      ),
    [realByAccount]
  );

  const activeAccountMeta =
    REAL_ACCOUNTS.find((a) => a.key === accountKey) ?? REAL_ACCOUNTS[0];

  const activeAccountLabel =
    mode === 'Real' ? activeAccountMeta.label : 'BackTest';

  const activeAccountBalance = getAccountStartingBalance(
    mode,
    accountKey,
    settings,
    REAL_ACCOUNTS
  );

  const activeTrades = useMemo(
    () =>
      mode === 'Real'
        ? realByAccount[accountKey] ?? []
        : backTestTrades,
    [mode, realByAccount, accountKey, backTestTrades]
  );

  const suggestedEntryPrice = useMemo(() => {
    if (activeTrades.length === 0) return 2740;
    const latest = [...activeTrades].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    )[0];
    return latest?.entryPrice > 0 ? latest.entryPrice : 2740;
  }, [activeTrades]);

  const analytics = useMemo(
    () => computeAnalytics(activeTrades, activeAccountBalance),
    [activeTrades, activeAccountBalance]
  );

  const selectedTrade = useMemo(() => {
    for (const acc of REAL_ACCOUNTS) {
      const found = realByAccount[acc.key]?.find(
        (t) => t.id === selectedTradeId
      );
      if (found) return found;
    }
    return backTestTrades.find((t) => t.id === selectedTradeId) ?? null;
  }, [realByAccount, backTestTrades, selectedTradeId]);

  const isGoogleConnected = Boolean(driveToken);

  const pushAllToGoogle = useCallback(
    async (
      nextRealByAcc: Record<RealAccountKey, Trade[]>,
      nextBackTest: Trade[],
      nextSettings: JournalSettings,
      token: string
    ) => {
      if (!nextSettings.spreadsheetId) return;
      await writeAllTradesToSheet(
        token,
        nextSettings.spreadsheetId,
        nextRealByAcc,
        nextBackTest,
        nextSettings
      );
      const wb = buildWorkbook(nextRealByAcc, nextBackTest, nextSettings);
      const buffer = workbookToArrayBuffer(wb);
      const uploaded = await uploadExcelBackupToDrive(
        token,
        nextSettings.driveFileName,
        buffer,
        nextSettings.driveFolderId,
        nextSettings.driveFileId
      );
      setSettings((prev) => ({ ...prev, driveFileId: uploaded.id }));
      setLastSyncedAt(new Date().toLocaleTimeString());
    },
    []
  );

  function markRealJournal() {
    if (isSampleMode) {
      setIsSampleMode(false);
      localStorage.setItem(SAMPLE_FLAG_KEY, 'false');
    }
  }

  function openCurrentTradeDrop() {
    setIsCurrentDropOpen(true);
    currentBarRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }

  async function handleSaveTrade(
    incomingTrade: Trade,
    imageFile: File | null,
    removeImage: boolean
  ) {
    markRealJournal();
    let finalTrade = { ...incomingTrade };

    if (imageFile && isGoogleConnected && driveToken) {
      try {
        showToast('Uploading chart screenshot to Google Drive...');
        let screenshotsId = settings.screenshotsFolderId;
        let journalId = settings.driveFolderId;
        if (!screenshotsId || !journalId) {
          const folders = await ensureJournalFolders(driveToken);
          journalId = folders.journalFolderId;
          screenshotsId = folders.screenshotsFolderId;
          setSettings((prev) => ({
            ...prev,
            driveFolderId: journalId,
            screenshotsFolderId: screenshotsId,
          }));
        }

        const uploaded = await uploadTradeImageToDrive(
          driveToken,
          imageFile,
          screenshotsId,
          finalTrade.id
        );
        finalTrade = {
          ...finalTrade,
          imageDriveFileId: uploaded.id,
          imageDriveUrl:
            uploaded.webViewLink ||
            `https://drive.google.com/file/d/${uploaded.id}/view`,
          imageFileName: uploaded.name,
          localImageDataUrl: undefined,
        };
      } catch (err) {
        showToast(
          err instanceof Error
            ? `Saved trade locally, Drive image upload failed: ${err.message}`
            : 'Drive image upload failed; saved locally.',
          'err'
        );
      }
    } else if (removeImage) {
      finalTrade = {
        ...finalTrade,
        imageDriveFileId: undefined,
        imageDriveUrl: undefined,
        imageFileName: undefined,
        localImageDataUrl: undefined,
      };
    }

    let nextRealByAcc = realByAccount;
    let nextBt = backTestTrades;

    if (finalTrade.mode === 'Real') {
      const targetAcc = finalTrade.accountKey || accountKey;
      const prevList = realByAccount[targetAcc] ?? [];
      const exists = prevList.some((t) => t.id === finalTrade.id);
      const updatedList = exists
        ? prevList.map((t) => (t.id === finalTrade.id ? finalTrade : t))
        : [...prevList, finalTrade];
      nextRealByAcc = {
        ...realByAccount,
        [targetAcc]: updatedList,
      };
      setRealByAccount(nextRealByAcc);
      showToast(
        exists
          ? `Real (${targetAcc}) trade updated.`
          : `Real (${targetAcc}) trade saved.`
      );
    } else {
      const exists = backTestTrades.some((t) => t.id === finalTrade.id);
      nextBt = exists
        ? backTestTrades.map((t) => (t.id === finalTrade.id ? finalTrade : t))
        : [...backTestTrades, finalTrade];
      setBackTestTrades(nextBt);
      showToast(exists ? 'BackTest trade updated.' : 'BackTest trade saved.');
    }

    setIsPastModalOpen(false);
    setEditingTrade(null);

    if (
      settings.autoSyncGoogle &&
      isGoogleConnected &&
      driveToken &&
      settings.spreadsheetId
    ) {
      try {
        await pushAllToGoogle(nextRealByAcc, nextBt, settings, driveToken);
        showToast('Synced all sheets to Google Sheets & Drive.');
      } catch (err) {
        showToast(
          err instanceof Error
            ? `Saved locally, Sheet sync failed: ${err.message}`
            : 'Google Sheet sync failed.',
          'err'
        );
      }
    }
  }

  async function handleDeleteTrade(id: string) {
    markRealJournal();
    const nextRealByAcc: Record<RealAccountKey, Trade[]> = {
      '25k': realByAccount['25k'].filter((t) => t.id !== id),
      '6k': realByAccount['6k'].filter((t) => t.id !== id),
      '5k': realByAccount['5k'].filter((t) => t.id !== id),
      new: realByAccount.new.filter((t) => t.id !== id),
    };
    const nextBt = backTestTrades.filter((t) => t.id !== id);
    setRealByAccount(nextRealByAcc);
    setBackTestTrades(nextBt);
    if (selectedTradeId === id) setSelectedTradeId(null);
    showToast('Trade deleted.');

    if (
      settings.autoSyncGoogle &&
      isGoogleConnected &&
      driveToken &&
      settings.spreadsheetId
    ) {
      try {
        await pushAllToGoogle(nextRealByAcc, nextBt, settings, driveToken);
      } catch {
        // silent fallback
      }
    }
  }

  function handleClearSample() {
    setRealByAccount({ '25k': [], '6k': [], '5k': [], new: [] });
    setBackTestTrades([]);
    setIsSampleMode(false);
    localStorage.setItem(SAMPLE_FLAG_KEY, 'false');
    showToast('Sample data cleared. Ready for your own trades!');
  }

  async function handleImportExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseWorkbookBuffer(buffer, settings.defaultLotSize);
      const realCount = Object.values(parsed.realByAccount).reduce(
        (s, list) => s + list.length,
        0
      );
      if (realCount + parsed.backTestTrades.length === 0) {
        showToast('No valid trades found in that Excel file.', 'err');
        return;
      }
      markRealJournal();
      setRealByAccount(parsed.realByAccount);
      setBackTestTrades(parsed.backTestTrades);
      if (
        parsed.defaultLotSize ||
        parsed.newAccountBalance ||
        parsed.currency
      ) {
        setSettings((prev) => ({
          ...prev,
          defaultLotSize: parsed.defaultLotSize ?? prev.defaultLotSize,
          newAccountBalance: parsed.newAccountBalance ?? prev.newAccountBalance,
          currency: parsed.currency ?? prev.currency,
        }));
      }
      showToast(
        `Loaded ${realCount} Real & ${parsed.backTestTrades.length} BackTest trades.`
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to parse Excel file.',
        'err'
      );
    }
  }

  async function handleConnectGoogle() {
    setDriveBusy(true);
    setDriveError('');
    setDriveStatus('');
    try {
      const { token, expiresAt } = await requestGoogleAccessToken(
        settings.googleClientId,
        'consent'
      );
      setDriveToken(token);
      if (tokenExpiryTimerRef.current) {
        window.clearTimeout(tokenExpiryTimerRef.current);
      }
      const ttlMs = Math.max(1000, expiresAt - Date.now());
      tokenExpiryTimerRef.current = window.setTimeout(() => {
        setDriveToken(null);
      }, ttlMs);

      const folders = await ensureJournalFolders(token);
      const sheetInfo = await ensureLinkedSpreadsheet(
        token,
        folders.journalFolderId,
        settings.spreadsheetId,
        settings.spreadsheetTitle
      );

      const updatedSettings: JournalSettings = {
        ...settings,
        driveFolderId: folders.journalFolderId,
        screenshotsFolderId: folders.screenshotsFolderId,
        spreadsheetId: sheetInfo.spreadsheetId,
        spreadsheetUrl: sheetInfo.spreadsheetUrl,
        spreadsheetTitle: sheetInfo.title,
      };
      setSettings(updatedSettings);

      const { realByAccount: sheetRealByAcc, backTestTrades: sheetBt } =
        await readAllTradesFromSheet(
          token,
          sheetInfo.spreadsheetId,
          updatedSettings.defaultLotSize
        );

      const sheetRealCount = Object.values(sheetRealByAcc).reduce(
        (s, list) => s + list.length,
        0
      );

      if (sheetRealCount > 0 || sheetBt.length > 0) {
        markRealJournal();
        setRealByAccount(sheetRealByAcc);
        setBackTestTrades(sheetBt);
        setLastSyncedAt(new Date().toLocaleTimeString());
        setDriveStatus(
          `Auto-linked "${sheetInfo.title}" and loaded ${sheetRealCount} Real + ${sheetBt.length} BackTest trades.`
        );
        showToast(
          `Loaded ${sheetRealCount} Real & ${sheetBt.length} BackTest trades from Google Sheets.`
        );
      } else {
        await pushAllToGoogle(
          realByAccount,
          backTestTrades,
          updatedSettings,
          token
        );
        setDriveStatus(
          sheetInfo.isNew
            ? `Created & auto-linked "${sheetInfo.title}" (25k, 6k, 5k, New & BackTest tabs)!`
            : `Linked "${sheetInfo.title}" and synced all sheets.`
        );
        showToast('Auto-linked Google Sheets & Drive.');
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google integration failed.';
      setDriveError(msg);
      showToast(msg, 'err');
    } finally {
      setDriveBusy(false);
    }
  }

  function handleDisconnectGoogle() {
    if (tokenExpiryTimerRef.current) {
      window.clearTimeout(tokenExpiryTimerRef.current);
      tokenExpiryTimerRef.current = null;
    }
    setDriveToken(null);
    setDriveStatus('');
    setDriveError('');
  }

  async function handleReadFromSheet() {
    if (!driveToken || !settings.spreadsheetId) return;
    setDriveBusy(true);
    setDriveError('');
    setDriveStatus('');
    try {
      const { realByAccount: sheetRealByAcc, backTestTrades: sheetBt } =
        await readAllTradesFromSheet(
          driveToken,
          settings.spreadsheetId,
          settings.defaultLotSize
        );
      const sheetRealCount = Object.values(sheetRealByAcc).reduce(
        (s, list) => s + list.length,
        0
      );
      markRealJournal();
      setRealByAccount(sheetRealByAcc);
      setBackTestTrades(sheetBt);
      setLastSyncedAt(new Date().toLocaleTimeString());
      setDriveStatus(
        `Read ${sheetRealCount} Real & ${sheetBt.length} BackTest trades from "${settings.spreadsheetTitle}".`
      );
      showToast(`Loaded ${sheetRealCount} Real & ${sheetBt.length} BackTest trades.`);
    } catch (err) {
      setDriveError(
        err instanceof Error
          ? err.message
          : 'Failed to read trades from Google Sheet.'
      );
    } finally {
      setDriveBusy(false);
    }
  }

  async function handleSyncAllToGoogle() {
    if (!driveToken || !settings.spreadsheetId) return;
    setDriveBusy(true);
    setDriveError('');
    setDriveStatus('');
    try {
      await pushAllToGoogle(realByAccount, backTestTrades, settings, driveToken);
      setDriveStatus('Synced all Real accounts & BackTest to Google Sheets + Drive.');
      showToast('Synced all sheets to Google.');
    } catch (err) {
      setDriveError(
        err instanceof Error ? err.message : 'Failed to sync to Google.'
      );
    } finally {
      setDriveBusy(false);
    }
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'trades', label: 'Trades' },
    { key: 'streaks', label: 'Win/Loss Streaks' },
    { key: 'equity', label: 'Equity Curve' },
    { key: 'calendar', label: 'Calendar' },
  ];

  return (
    <div className="min-h-screen bg-[#0b0f17] text-slate-100">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/90 bg-[#0e131e]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/20 text-xs font-extrabold text-amber-400 ring-1 ring-amber-500/40">
              Au
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight text-slate-100">
                  XAUUSD Gold Trading Journal
                </h1>
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                  GOLD ONLY
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Lot Size Auto-Calc • Risk Management Checklist • Multi-Account Real &amp; BackTest
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Real / BackTest Mode Switch */}
            <div
              className="flex items-center rounded-lg border border-slate-700 bg-[#0b0f17] p-0.5 text-xs"
              role="group"
              aria-label="Journal Mode"
            >
              <button
                type="button"
                onClick={() => setMode('Real')}
                className={`rounded-md px-3 py-1.5 font-semibold transition ${
                  mode === 'Real'
                    ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Real ({totalRealTradesCount})
              </button>
              <button
                type="button"
                onClick={() => setMode('BackTest')}
                className={`rounded-md px-3 py-1.5 font-semibold transition ${
                  mode === 'BackTest'
                    ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                BackTest ({backTestTrades.length})
              </button>
            </div>

            {/* 2 Clear Buttons: Current Trade & Past */}
            <button
              type="button"
              onClick={openCurrentTradeDrop}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400"
            >
              <Zap className="h-3.5 w-3.5" />
              Current Trade
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingTrade(null);
                setIsPastModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-[#182133] px-3.5 py-2 text-xs font-bold text-slate-100 transition hover:border-amber-500/60"
            >
              <History className="h-3.5 w-3.5 text-amber-400" />
              Past
            </button>

            {isGoogleConnected && settings.spreadsheetId && (
              <button
                type="button"
                disabled={driveBusy}
                onClick={handleReadFromSheet}
                title="Refresh all sheets from Google Sheets"
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${driveBusy ? 'animate-spin' : ''}`}
                />
                Sync Sheet
              </button>
            )}

            {!isGoogleConnected ? (
              <button
                type="button"
                disabled={driveBusy}
                onClick={handleConnectGoogle}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
              >
                <Cloud className="h-3.5 w-3.5" />
                {driveBusy ? 'Connecting...' : 'Sign in to Sheets & Drive'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsDriveModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
              >
                <Cloud className="h-3.5 w-3.5" />
                Sheets &amp; Drive Linked
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                downloadExcelFile(realByAccount, backTestTrades, settings);
                showToast('Downloaded Excel (.xlsx) with all account sheets.');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#131a29] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              Export Excel
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleImportExcel}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#131a29] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500"
            >
              <Upload className="h-3.5 w-3.5 text-sky-400" />
              Import Excel
            </button>

            <button
              type="button"
              onClick={() => setIsDriveModalOpen(true)}
              title="Account Balances, Lot & Google Settings"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#131a29] px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-500"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Lot:{settings.defaultLotSize}</span>
            </button>
          </div>
        </div>

        {/* Real Account Sub-Bar (25k, 6k, 5k, New Account) */}
        {mode === 'Real' && (
          <div className="border-t border-slate-800/70 bg-[#0b101a]">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 inline-flex items-center gap-1.5 font-semibold text-slate-400">
                  <Wallet className="h-3.5 w-3.5 text-amber-400" />
                  Real Accounts:
                </span>
                {REAL_ACCOUNTS.map((acc) => {
                  const list = realByAccount[acc.key] ?? [];
                  const startBal =
                    acc.key === 'new'
                      ? settings.newAccountBalance
                      : acc.defaultBalance;
                  const netPnl = list.reduce((s, t) => s + t.pnl, 0);
                  const retPct = (netPnl / startBal) * 100;
                  const isActive = accountKey === acc.key;
                  return (
                    <button
                      key={acc.key}
                      type="button"
                      onClick={() => setAccountKey(acc.key)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-300 shadow-sm'
                          : 'border-slate-800 bg-[#121826] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      <span>{acc.label}</span>
                      <span className="rounded bg-slate-900/80 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {list.length}
                      </span>
                      {list.length > 0 && (
                        <span
                          className={`text-[10px] ${
                            netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          {netPnl >= 0 ? '+' : ''}
                          {formatCurrency(netPnl, settings.currency)} (
                          {retPct >= 0 ? '+' : ''}
                          {retPct.toFixed(1)}%)
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {accountKey === 'new' && (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span>New Account Size ({settings.currency}):</span>
                  <input
                    type="number"
                    min="100"
                    step="100"
                    value={settings.newAccountBalance}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        newAccountBalance: Math.max(
                          100,
                          Number(e.target.value) || 10000
                        ),
                      }))
                    }
                    className="w-24 rounded border border-slate-700 bg-[#121826] px-2 py-1 font-mono text-xs text-slate-100 outline-none focus:border-amber-500"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        {/* Big Clickable Current Trade Bar + Drop Window */}
        <div ref={currentBarRef}>
          <CurrentTradeBar
            key={`${mode}-${accountKey}`}
            isOpen={isCurrentDropOpen}
            onToggleOpen={() => setIsCurrentDropOpen((o) => !o)}
            mode={mode}
            accountKey={accountKey}
            accountLabel={activeAccountLabel}
            accountBalance={activeAccountBalance}
            existingTradesInAccount={activeTrades}
            defaultLotSize={settings.defaultLotSize}
            suggestedEntryPrice={suggestedEntryPrice}
            currency={settings.currency}
            isDriveConnected={isGoogleConnected}
            onSaveTrade={handleSaveTrade}
          />
        </div>

        {/* Sample Data Notice */}
        {isSampleMode && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-amber-400" />
              <span>
                Showing sample trades across <strong>25k</strong>, <strong>6k</strong>, <strong>5k</strong>, and <strong>BackTest</strong> sheets. Clear sample data anytime to start your own journal.
              </span>
            </div>
            <button
              type="button"
              onClick={handleClearSample}
              className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2.5 py-1 font-semibold text-amber-300 hover:bg-amber-500/30"
            >
              <Trash className="h-3.5 w-3.5" />
              Clear Sample Data
            </button>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90">
          <nav className="-mb-px flex gap-6 overflow-x-auto">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`whitespace-nowrap border-b-2 pb-2.5 pt-1 text-sm font-medium transition ${
                    isActive
                      ? 'border-amber-400 text-amber-400'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <span
            className={`mb-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              mode === 'Real'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-sky-500/15 text-sky-300'
            }`}
          >
            Active Sheet:{' '}
            {mode === 'Real' ? activeAccountMeta.sheetName : 'BackTest'}
          </span>
        </div>

        {/* 16-Card KPI Dashboard Grid */}
        <KpiGrid
          analytics={analytics}
          mode={mode}
          accountLabel={activeAccountLabel}
          currency={settings.currency}
          showExplanations={showExplanations}
          onToggleExplanations={() => setShowExplanations((s) => !s)}
        />

        {/* Active Tab View */}
        {activeTab === 'trades' && (
          <TradesTab
            trades={activeTrades}
            accountBalance={activeAccountBalance}
            currency={settings.currency}
            onOpenCurrentTrade={openCurrentTradeDrop}
            onOpenPastTrade={() => {
              setEditingTrade(null);
              setIsPastModalOpen(true);
            }}
            onSelectTrade={(trade) => setSelectedTradeId(trade.id)}
            onEditTrade={(trade) => {
              setEditingTrade(trade);
              setIsPastModalOpen(true);
            }}
            onDeleteTrade={handleDeleteTrade}
          />
        )}

        {activeTab === 'streaks' && <StreaksTab analytics={analytics} />}

        {activeTab === 'equity' && (
          <EquityCurveTab
            analytics={analytics}
            currency={settings.currency}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarTab
            trades={activeTrades}
            currency={settings.currency}
            onSelectTrade={(trade) => setSelectedTradeId(trade.id)}
          />
        )}
      </main>

      {/* Past / Edit Trade Modal */}
      {isPastModalOpen && (
        <TradeModal
          key={editingTrade?.id ?? `new-past-${mode}-${accountKey}`}
          editingTrade={editingTrade}
          mode={mode}
          accountKey={accountKey}
          accountLabel={activeAccountLabel}
          accountBalance={activeAccountBalance}
          existingTradesInAccount={activeTrades}
          initialCategory="Past"
          defaultLotSize={settings.defaultLotSize}
          suggestedEntryPrice={suggestedEntryPrice}
          currency={settings.currency}
          isDriveConnected={isGoogleConnected}
          onClose={() => {
            setIsPastModalOpen(false);
            setEditingTrade(null);
          }}
          onSave={handleSaveTrade}
        />
      )}

      {/* Trade Detail Modal */}
      {selectedTrade && (
        <TradeDetailModal
          trade={selectedTrade}
          accountBalance={getAccountStartingBalance(
            selectedTrade.mode,
            selectedTrade.accountKey,
            settings,
            REAL_ACCOUNTS
          )}
          currency={settings.currency}
          driveToken={driveToken}
          onClose={() => setSelectedTradeId(null)}
          onEdit={(t) => {
            setSelectedTradeId(null);
            setEditingTrade(t);
            setIsPastModalOpen(true);
          }}
          onDelete={(id) => {
            handleDeleteTrade(id);
          }}
          onOpenDriveConnect={() => {
            setSelectedTradeId(null);
            setIsDriveModalOpen(true);
          }}
        />
      )}

      {/* Google Sheets & Drive Integration Modal */}
      <DriveSyncModal
        isOpen={isDriveModalOpen}
        settings={settings}
        isConnected={isGoogleConnected}
        isBusy={driveBusy}
        statusMessage={driveStatus}
        errorMessage={driveError}
        lastSyncedAt={lastSyncedAt}
        onClose={() => setIsDriveModalOpen(false)}
        onUpdateSettings={setSettings}
        onConnectGoogle={handleConnectGoogle}
        onDisconnectGoogle={handleDisconnectGoogle}
        onReadFromSheet={handleReadFromSheet}
        onSyncAllToGoogle={handleSyncAllToGoogle}
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-xl ${
            toast.tone === 'ok'
              ? 'border-emerald-500/40 bg-[#0f1c1a] text-emerald-300'
              : 'border-rose-500/40 bg-[#1e1116] text-rose-300'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}

export default App;
