import {
  Cloud,
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Settings,
  Trash,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarTab } from './components/CalendarTab';
import { DriveSyncModal } from './components/DriveSyncModal';
import { EquityCurveTab } from './components/EquityCurveTab';
import { KpiGrid } from './components/KpiGrid';
import { StreaksTab } from './components/StreaksTab';
import { TradeDetailModal } from './components/TradeDetailModal';
import { TradeModal } from './components/TradeModal';
import { TradesTab } from './components/TradesTab';
import { SAMPLE_TRADES } from './data/sampleTrades';
import {
  buildWorkbook,
  downloadExcelFile,
  parseWorkbookBuffer,
  workbookToArrayBuffer,
} from './services/excelService';
import {
  ensureJournalFolders,
  ensureLinkedSpreadsheet,
  readTradesFromSheet,
  requestGoogleAccessToken,
  uploadExcelBackupToDrive,
  uploadTradeImageToDrive,
  writeTradesToSheet,
} from './services/googleIntegrationService';
import type { JournalSettings, TabKey, Trade } from './types/trade';
import { computeAnalytics } from './utils/analytics';

const TRADES_STORAGE_KEY = 'xauusd_journal_trades_v1';
const SETTINGS_STORAGE_KEY = 'xauusd_journal_settings_v1';
const SAMPLE_FLAG_KEY = 'xauusd_journal_is_sample_v1';
const DEFAULT_GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '181709095878-3i3mvrciuf8d9b17kmnmkgdbkgmmk125.apps.googleusercontent.com';

const DEFAULT_SETTINGS: JournalSettings = {
  riskPerTrade: 500,
  currency: '$',
  googleClientId: DEFAULT_GOOGLE_CLIENT_ID,
  spreadsheetId: '',
  spreadsheetTitle: 'XAUUSD Trading Journal',
  driveFileName: 'xauusd-trading-journal.xlsx',
  autoSyncGoogle: true,
};

function loadInitialTrades(): { trades: Trade[]; isSample: boolean } {
  try {
    const raw = localStorage.getItem(TRADES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Trade[];
      if (Array.isArray(parsed)) {
        const isSample = localStorage.getItem(SAMPLE_FLAG_KEY) === 'true';
        return { trades: parsed, isSample };
      }
    }
  } catch {
    // ignore storage errors
  }
  localStorage.setItem(SAMPLE_FLAG_KEY, 'true');
  return { trades: SAMPLE_TRADES, isSample: true };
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

export function App() {
  const initial = useMemo(() => loadInitialTrades(), []);
  const [trades, setTrades] = useState<Trade[]>(initial.trades);
  const [isSampleMode, setIsSampleMode] = useState<boolean>(initial.isSample);
  const [settings, setSettings] = useState<JournalSettings>(loadInitialSettings);

  const [activeTab, setActiveTab] = useState<TabKey>('trades');
  const [showExplanations, setShowExplanations] = useState(false);

  // Add/Edit Trade Modal
  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);

  // Trade Detail Modal (click on trade to view image & notes)
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);

  // Google Sheets & Drive Integration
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

  const showToast = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ msg, tone });
    setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(TRADES_STORAGE_KEY, JSON.stringify(trades));
    } catch {
      // ignore storage quota errors; Drive holds cloud backups
    }
  }, [trades]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  const analytics = useMemo(
    () => computeAnalytics(trades, settings.riskPerTrade),
    [trades, settings.riskPerTrade]
  );

  const selectedTrade = useMemo(
    () => trades.find((t) => t.id === selectedTradeId) ?? null,
    [trades, selectedTradeId]
  );

  const isGoogleConnected = Boolean(driveToken);

  const pushAllToGoogle = useCallback(
    async (
      nextTrades: Trade[],
      nextSettings: JournalSettings,
      token: string
    ) => {
      if (!nextSettings.spreadsheetId) return;
      const nextAnalytics = computeAnalytics(
        nextTrades,
        nextSettings.riskPerTrade
      );
      await writeTradesToSheet(
        token,
        nextSettings.spreadsheetId,
        nextTrades,
        nextAnalytics,
        nextSettings
      );
      const wb = buildWorkbook(nextTrades, nextSettings);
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

  async function handleSaveTrade(
    incomingTrade: Trade,
    imageFile: File | null,
    removeImage: boolean
  ) {
    markRealJournal();
    let finalTrade = { ...incomingTrade };

    // Upload image to Google Drive Screenshots folder if connected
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
          // Keep Drive as source of truth so localStorage stays lightweight
          localImageDataUrl: undefined,
        };
      } catch (err) {
        showToast(
          err instanceof Error
            ? `Saved trade locally, but Drive image upload failed: ${err.message}`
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

    const exists = trades.some((t) => t.id === finalTrade.id);
    const nextTrades = exists
      ? trades.map((t) => (t.id === finalTrade.id ? finalTrade : t))
      : [...trades, finalTrade];

    setTrades(nextTrades);
    setIsTradeModalOpen(false);
    setEditingTrade(null);
    showToast(exists ? 'XAUUSD trade updated.' : 'XAUUSD trade logged.');

    if (
      settings.autoSyncGoogle &&
      isGoogleConnected &&
      driveToken &&
      settings.spreadsheetId
    ) {
      try {
        await pushAllToGoogle(nextTrades, settings, driveToken);
        showToast('Trade & screenshot synced to Google Sheets & Drive.');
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
    const nextTrades = trades.filter((t) => t.id !== id);
    setTrades(nextTrades);
    if (selectedTradeId === id) setSelectedTradeId(null);
    showToast('Trade deleted.');

    if (
      settings.autoSyncGoogle &&
      isGoogleConnected &&
      driveToken &&
      settings.spreadsheetId
    ) {
      try {
        await pushAllToGoogle(nextTrades, settings, driveToken);
      } catch {
        // silent background sync fallback
      }
    }
  }

  function handleClearSample() {
    setTrades([]);
    setIsSampleMode(false);
    localStorage.setItem(SAMPLE_FLAG_KEY, 'false');
    showToast('Sample data cleared. Ready for your own XAUUSD trades!');
  }

  async function handleImportExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseWorkbookBuffer(buffer);
      if (parsed.trades.length === 0) {
        showToast('No valid trades found in that Excel file.', 'err');
        return;
      }
      markRealJournal();
      setTrades(parsed.trades);
      if (parsed.riskPerTrade || parsed.currency) {
        setSettings((prev) => ({
          ...prev,
          riskPerTrade: parsed.riskPerTrade ?? prev.riskPerTrade,
          currency: parsed.currency ?? prev.currency,
        }));
      }
      showToast(`Loaded ${parsed.trades.length} XAUUSD trades from ${file.name}.`);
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

      // 1. Ensure Drive folder + Screenshots subfolder
      const folders = await ensureJournalFolders(token);

      // 2. Ensure linked Google Sheet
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

      // 3. Read existing trades from the Google Sheet, or initialize it if empty
      const sheetTrades = await readTradesFromSheet(
        token,
        sheetInfo.spreadsheetId,
        updatedSettings.riskPerTrade
      );

      if (sheetTrades.length > 0) {
        markRealJournal();
        setTrades(sheetTrades);
        setLastSyncedAt(new Date().toLocaleTimeString());
        setDriveStatus(
          `Auto-linked Google Sheet "${sheetInfo.title}" and loaded ${sheetTrades.length} trades.`
        );
        showToast(
          `Loaded ${sheetTrades.length} trades from Google Sheet "${sheetInfo.title}".`
        );
      } else {
        await pushAllToGoogle(trades, updatedSettings, token);
        setDriveStatus(
          sheetInfo.isNew
            ? `Created & auto-linked Google Sheet "${sheetInfo.title}" + Drive folder!`
            : `Linked Google Sheet "${sheetInfo.title}" and synced your current trades.`
        );
        showToast(`Auto-linked Google Sheet "${sheetInfo.title}" & Drive.`);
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
      const sheetTrades = await readTradesFromSheet(
        driveToken,
        settings.spreadsheetId,
        settings.riskPerTrade
      );
      markRealJournal();
      setTrades(sheetTrades);
      setLastSyncedAt(new Date().toLocaleTimeString());
      setDriveStatus(
        `Read ${sheetTrades.length} trades from Google Sheet "${settings.spreadsheetTitle}".`
      );
      showToast(`Loaded ${sheetTrades.length} trades from Google Sheets.`);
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
      await pushAllToGoogle(trades, settings, driveToken);
      setDriveStatus(
        `Synced ${trades.length} trades to Google Sheet and Excel backup to Google Drive.`
      );
      showToast('Synced to Google Sheets & Drive.');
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
                Auto R:R from Entry/SL/TP • Google Sheets &amp; Drive Screenshots • Excel Backup
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Primary Prominent Add Trade Button */}
            <button
              type="button"
              onClick={() => {
                setEditingTrade(null);
                setIsTradeModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" />
              Add XAUUSD Trade
            </button>

            {/* Quick Read from Google Sheet when connected */}
            {isGoogleConnected && settings.spreadsheetId && (
              <button
                type="button"
                disabled={driveBusy}
                onClick={handleReadFromSheet}
                title="Refresh trades from linked Google Sheet"
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${driveBusy ? 'animate-spin' : ''}`}
                />
                Sync Sheet
              </button>
            )}

            {/* Google Sheets & Drive Integration */}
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

            {/* Export Excel */}
            <button
              type="button"
              onClick={() => {
                downloadExcelFile(trades, settings);
                showToast('Downloaded Excel (.xlsx) workbook.');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#131a29] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/50 hover:text-emerald-300"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              Export Excel
            </button>

            {/* Import Excel */}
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

            {/* Risk / Settings button */}
            <button
              type="button"
              onClick={() => setIsDriveModalOpen(true)}
              title="Portfolio & Google Integration Settings"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#131a29] px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-500"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>
                1R={settings.currency}
                {settings.riskPerTrade}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        {/* Sample Data Notice */}
        {isSampleMode && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-amber-400" />
              <span>
                Showing <strong>{trades.length} sample XAUUSD trades</strong> so you can preview the analytics. Click any trade to see its details, or clear sample data to start your own Gold journal.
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
        <div className="border-b border-slate-800/90">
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
        </div>

        {/* 16-Card KPI Dashboard Grid */}
        <KpiGrid
          analytics={analytics}
          riskPerTrade={settings.riskPerTrade}
          currency={settings.currency}
          showExplanations={showExplanations}
          onToggleExplanations={() => setShowExplanations((s) => !s)}
        />

        {/* Active Tab View */}
        {activeTab === 'trades' && (
          <TradesTab
            trades={trades}
            currency={settings.currency}
            onAddTrade={() => {
              setEditingTrade(null);
              setIsTradeModalOpen(true);
            }}
            onSelectTrade={(trade) => setSelectedTradeId(trade.id)}
            onEditTrade={(trade) => {
              setEditingTrade(trade);
              setIsTradeModalOpen(true);
            }}
            onDeleteTrade={handleDeleteTrade}
          />
        )}

        {activeTab === 'streaks' && <StreaksTab analytics={analytics} />}

        {activeTab === 'equity' && (
          <EquityCurveTab
            analytics={analytics}
            currency={settings.currency}
            riskPerTrade={settings.riskPerTrade}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarTab
            trades={trades}
            currency={settings.currency}
            riskPerTrade={settings.riskPerTrade}
            onSelectTrade={(trade) => setSelectedTradeId(trade.id)}
          />
        )}
      </main>

      {/* Add / Edit Trade Modal */}
      {isTradeModalOpen && (
        <TradeModal
          key={editingTrade?.id ?? 'new'}
          editingTrade={editingTrade}
          defaultRisk={settings.riskPerTrade}
          currency={settings.currency}
          isDriveConnected={isGoogleConnected}
          onClose={() => {
            setIsTradeModalOpen(false);
            setEditingTrade(null);
          }}
          onSave={handleSaveTrade}
        />
      )}

      {/* Trade Detail Modal (Notes + Uploaded Drive Image) */}
      {selectedTrade && (
        <TradeDetailModal
          trade={selectedTrade}
          currency={settings.currency}
          driveToken={driveToken}
          onClose={() => setSelectedTradeId(null)}
          onEdit={(t) => {
            setSelectedTradeId(null);
            setEditingTrade(t);
            setIsTradeModalOpen(true);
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
