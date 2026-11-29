import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  HelpCircle,
  Loader2,
  LogIn,
  LogOut,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { JournalSettings } from '../types/trade';

interface DriveSyncModalProps {
  isOpen: boolean;
  settings: JournalSettings;
  isConnected: boolean;
  isBusy: boolean;
  statusMessage: string;
  errorMessage: string;
  lastSyncedAt: string | null;
  onClose: () => void;
  onUpdateSettings: (next: JournalSettings) => void;
  onConnectGoogle: () => void;
  onDisconnectGoogle: () => void;
  onReadFromSheet: () => void;
  onSyncAllToGoogle: () => void;
}

export function DriveSyncModal({
  isOpen,
  settings,
  isConnected,
  isBusy,
  statusMessage,
  errorMessage,
  lastSyncedAt,
  onClose,
  onUpdateSettings,
  onConnectGoogle,
  onDisconnectGoogle,
  onReadFromSheet,
  onSyncAllToGoogle,
}: DriveSyncModalProps) {
  const [showSetupGuide, setShowSetupGuide] = useState(!settings.googleClientId);

  if (!isOpen) return null;

  const currentOrigin =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://your-username.github.io';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-700/80 bg-[#121826] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Google Sheets, Drive &amp; Journal Settings
              </h2>
              <p className="text-xs text-slate-400">
                Auto-link a Google Sheet for trade data and Google Drive for trade screenshots &amp; Excel backups.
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

        <div className="space-y-5 p-5 text-xs">
          {/* Risk & Currency Settings */}
          <div className="rounded-xl border border-slate-800 bg-[#0d131f] p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-300">
              XAUUSD Risk &amp; Return Settings
            </h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-slate-400">
                  Default 1R Risk ({settings.currency})
                </label>
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={settings.riskPerTrade}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      riskPerTrade: Math.max(1, Number(e.target.value) || 500),
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">
                  Currency Symbol
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={settings.currency}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      currency: e.target.value || '$',
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">
                  Google Sheet Name
                </label>
                <input
                  type="text"
                  value={settings.spreadsheetTitle}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      spreadsheetTitle: e.target.value,
                    })
                  }
                  placeholder="XAUUSD Trading Journal"
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          {/* Google Sheets & Drive Auto-Link */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#0d131f] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Google Sheets &amp; Google Drive Integration
                </h3>
                {isConnected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" /> Auto-Linked
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowSetupGuide((s) => !s)}
                className="inline-flex items-center gap-1 text-amber-400 hover:text-amber-300"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                {showSetupGuide ? 'Hide setup steps' : 'Google setup steps'}
              </button>
            </div>

            {showSetupGuide && (
              <div className="space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3.5 leading-relaxed text-slate-300">
                <div className="font-semibold text-amber-300">
                  Steps to integrate Google Sheets &amp; Google Drive (100% Free, works on GitHub Pages):
                </div>
                <ol className="list-decimal space-y-1 pl-4 text-slate-300">
                  <li>
                    Open <strong>Google Cloud Console → APIs &amp; Services → Library</strong> and enable BOTH{' '}
                    <strong>Google Drive API</strong> and <strong>Google Sheets API</strong>.
                  </li>
                  <li>
                    Open <strong>Google Auth Platform / OAuth consent screen</strong> → select <strong>External</strong> (Testing mode) and add your Gmail under <strong>Test users</strong>.
                  </li>
                  <li>
                    Go to <strong>Credentials → Create Credentials → OAuth client ID → Web application</strong>.
                  </li>
                  <li>
                    Under <strong>Authorized JavaScript origins</strong>, add your app URL:{' '}
                    <code className="rounded bg-slate-900 px-1.5 py-0.5 text-amber-300">
                      {currentOrigin}
                    </code>{' '}
                    (add both <code>http://localhost:5173</code> and your <code>https://&lt;username&gt;.github.io</code> URL).
                  </li>
                  <li>
                    Copy the generated <strong>Client ID</strong> (<code>...apps.googleusercontent.com</code>), paste it below, and click <strong>Connect &amp; Auto-Link</strong>. The app will automatically create your Drive folder, Screenshots folder, and linked Google Sheet!
                  </li>
                </ol>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-slate-400">
                  Google OAuth Client ID *
                </label>
                <input
                  type="text"
                  value={settings.googleClientId}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      googleClientId: e.target.value.trim(),
                    })
                  }
                  placeholder="1234567890-xxxx.apps.googleusercontent.com"
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-slate-100 outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-slate-400">
                  Existing Google Sheet URL or ID (Optional — auto-created if empty)
                </label>
                <input
                  type="text"
                  value={settings.spreadsheetId}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      spreadsheetId: e.target.value.trim(),
                    })
                  }
                  placeholder="Leave blank to auto-create & link"
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0f17] px-3 py-2 text-slate-100 outline-none focus:border-amber-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {!isConnected ? (
                <button
                  type="button"
                  disabled={isBusy || !settings.googleClientId}
                  onClick={onConnectGoogle}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 font-semibold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <LogIn className="h-4 w-4" />
                  )}
                  Connect &amp; Auto-Link Google Sheets + Drive
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onDisconnectGoogle}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 font-medium text-slate-300 hover:bg-slate-800"
                >
                  <LogOut className="h-4 w-4" />
                  Disconnect Google
                </button>
              )}
            </div>

            {statusMessage && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-emerald-300">
                {statusMessage}
              </div>
            )}

            {errorMessage && (
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-rose-300">
                {errorMessage}
              </div>
            )}

            {isConnected && (
              <div className="space-y-3 border-t border-slate-800 pt-3">
                {/* Linked Resources Summary */}
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f17] px-3 py-2">
                    <div className="flex items-center gap-2 truncate">
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-400" />
                      <div className="truncate">
                        <div className="font-medium text-slate-200 truncate">
                          {settings.spreadsheetTitle || 'XAUUSD Trading Journal'}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          Linked Google Sheet
                        </div>
                      </div>
                    </div>
                    {settings.spreadsheetUrl && (
                      <a
                        href={settings.spreadsheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-amber-400 hover:text-amber-300"
                      >
                        Open <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f17] px-3 py-2">
                    <div className="flex items-center gap-2 truncate">
                      <FolderOpen className="h-4 w-4 shrink-0 text-amber-400" />
                      <div className="truncate">
                        <div className="font-medium text-slate-200 truncate">
                          XAUUSD Trading Journal / Screenshots
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          Auto-linked Drive Folders
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={settings.autoSyncGoogle}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          autoSyncGoogle: e.target.checked,
                        })
                      }
                      className="rounded border-slate-600 accent-amber-500"
                    />
                    Auto-sync trades &amp; images to Google Sheets + Drive on every change
                  </label>
                  {lastSyncedAt && (
                    <span className="text-[11px] text-slate-400">
                      Last synced: {lastSyncedAt}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onReadFromSheet}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 font-semibold text-sky-300 hover:bg-sky-500/20 disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CloudDownload className="h-4 w-4" />
                    )}
                    Read Data from Google Sheet
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onSyncAllToGoogle}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {isBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CloudUpload className="h-4 w-4" />
                    )}
                    Push Trades to Sheet + Excel to Drive
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
