# XAUUSD Gold Trading Journal & Analytics

A dark-mode **Gold (`XAUUSD`)** trading journal built with React, TypeScript, Tailwind CSS, and SheetJS (`xlsx`). Runs 100% client-side on **GitHub Pages** with **Google Sheets** + **Google Drive** auto-linking and local `.xlsx` Excel export/import.

## Features

- **Gold (`XAUUSD`) Specialized Entry:**
  - Enter **Entry Price**, **Stop Loss (SL)**, and **Take Profit (TP)** — automatically calculates **Planned Risk:Reward (`1 : X.XX`)**, realized R-Multiple, and net P&L.
  - Attach a **Chart Screenshot Image** to any trade (auto-uploaded to `XAUUSD Trading Journal/Screenshots` in Google Drive when connected).
  - Click any trade in the log or calendar to open the **Trade Detail View** showing full prices, notes, and the uploaded chart screenshot.
- **16 Analytics Cards (with plain-English explanations):**
  - Trades (`XAUUSD`), Wins / Losses, Win Rate, Expected R / Trade, Avg Win R, Avg Loss R, RRR Ratio, Breakeven Win Rate Needed
  - Best Trade (R), Worst Trade (R), Total R (Sum), Profit Factor, Max Drawdown (R), Win Streak, Loss Streak, Total Return (at configurable Risk/Trade)
- **4 Dashboard Tabs:** `Trades`, `Win/Loss Streaks`, `Equity Curve`, and `Calendar`.
- **Google Sheets & Google Drive Auto-Link:**
  - Automatically creates/links a Drive folder (`XAUUSD Trading Journal`), `Screenshots` subfolder, and Google Sheet (`XAUUSD Trading Journal`).
  - Reads trade data directly from Google Sheets into the app and auto-syncs changes back to Google Sheets + `.xlsx` backup in Drive.

## Run Locally

```bash
npm install
npm run dev
```

## Deploy to GitHub Pages

1. Push this repository to GitHub on the `main` branch.
2. In your GitHub repo, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/deploy.yml` and publishes the app to `https://<your-username>.github.io/<repo-name>/`.

## Google Sheets & Google Drive Integration Steps

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create (or select) a project.
2. Go to **APIs & Services → Library** and enable both:
   - **Google Drive API**
   - **Google Sheets API**
3. Go to **OAuth consent screen** (or **Google Auth Platform**):
   - Choose **External** user type (Testing mode).
   - Add your Gmail address under **Test users**.
4. Go to **Credentials → Create Credentials → OAuth client ID → Web application**.
5. Under **Authorized JavaScript origins**, add:
   - `http://localhost:5173` (for local use)
   - `https://<your-username>.github.io` (for GitHub Pages)
6. Copy the generated **Client ID** (`...apps.googleusercontent.com`).
7. In the app, click **Connect Sheets & Drive**, paste the **Client ID**, and click **Connect & Auto-Link Google Sheets + Drive**.
   - Optionally paste an existing Google Sheet URL/ID, or leave it blank to have the app create and link a new Google Sheet inside your `XAUUSD Trading Journal` Drive folder automatically.
