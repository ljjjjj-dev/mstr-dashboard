<p align="center">
  <img src="docs/icon.svg" width="120" alt="mstr-dashboard icon">
</p>

<h1 align="center">mstr-dashboard</h1>

<p align="center">
  <a href="README.md">中文</a> | <strong>English</strong>
</p>

<p align="center">
  A local, zero-dependency macOS dashboard for tracking MSTR (Strategy Inc) live quotes, mNAV, BTC holdings, multi-asset comparisons, and integrated AI multi-agent equity research.<br>
  High-contrast minimalist design with Light & Dark themes — seven workspaces in one local app.
</p>

<p align="center">
  <a href="https://github.com/ljjjjj-dev/mstr-dashboard/actions/workflows/test.yml"><img src="https://github.com/ljjjjj-dev/mstr-dashboard/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"></a>
  <img src="https://img.shields.io/badge/macOS-Apple%20Silicon%20%7C%20Intel-black?logo=apple" alt="macOS">
  <img src="https://img.shields.io/badge/Server-Zero--Dep%20Python%203-3776AB?logo=python&logoColor=white" alt="Zero-Dep Python 3">
  <img src="https://img.shields.io/badge/Charts-Lightweight%20Charts-2962FF" alt="Lightweight Charts">
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#ai-research-optional">AI Research</a> •
  <a href="#how-it-works">How It Works</a> •
  <a href="#privacy--disclaimer">Privacy & Disclaimer</a>
</p>

---

## Features

Seven focused workspaces accessible from the left sidebar (or keyboard shortcuts `1`–`7`):

1. **Overview (`1`)**: Live MSTR quote with pre/post-market progress bar, plain-language core metrics (official Strategy mNAV, 1-year daily range percentile, moving-average trend, 60-day volatility & BTC Beta), BTC key-level price map, market sentiment & VIX, and golden/death cross history — every indicator clearly labeled with its timeframe (`Live` / `4H` / `Daily` / `Weekly` / `Futures`).
2. **K-Line Charts (`2`)**: MSTR & BTC interactive charts with dual-screen sync. Includes daily/weekly MAs, MACD/RSI subcharts, personal cost-basis line, and BTC price-action overlays: Vegas Tunnel (`EMA 144/169`), Fibonacci Golden Pocket (`0.618–0.66`), Volume Profile (`POC` / `VAH` / `VAL`), 2B liquidity sweeps, weekly open, and CME weekend futures gaps.
3. **Valuation & BTC Holdings (`3`)**: Official mNAV history since 2020 (marking the July 23, 2026 methodology update), BTC-per-share (BPS) trend, capital structure (equity vs. debt/preferreds), Nasdaq earnings dates, and inferred BTC purchase history.
4. **Position & Trading Plan (`4`)**: Track personal cost basis and shares (with one-click privacy masking), extreme drawdown stress testing, conditional alerts (price, drawdown, 200-day MA, mNAV, review date) with historical backtesting, trade journal, and a 6-point plan checkup.
5. **Multi-Asset Comparison & DCA (`5`)**: Rebased performance comparison against the Magnificent 7, Nasdaq 100 (`QQQ`), S&P 500 (`SPY`), CSI 300, BTC, BitMine (`BMNR`), and Coinbase (`COIN`), plus historical monthly DCA simulation.
6. **China QDII Funds (`6`)**: Track onshore RMB Nasdaq 100 / S&P 500 QDII fund subscription limits (A/C share classes, buyable filter, and status-change date tracking).
7. **AI Research (`7` · TradingAgents Integration)**: Built-in multi-agent financial research workspace powered by local [TradingAgents CLI](https://github.com/TauricResearch/TradingAgents). Automatically injects your live dashboard snapshot (MSTR price, BTC price, official mNAV, BTC holdings, VIX) into the AI prompt — plus an optional masked toggle to include your cost basis and trading rules (never total share count or total dollar equity). Includes 6 MSTR-tailored research templates, multi-provider model switching (`OpenAI` / `Google Gemini` / `DeepSeek` / `Tauric`), streaming tool-call citations, session follow-ups, and local report history. Gracefully degrades if `tradingagents` CLI is not installed.

## Quick Start

Requires **macOS** and built-in **Python 3** (zero third-party packages required):

```bash
git clone https://github.com/ljjjjj-dev/mstr-dashboard.git
cd mstr-dashboard
python3 server.py
```

Open `http://127.0.0.1:8765` in your browser (or customize with `PORT=3458 python3 server.py`).

To build a double-clickable macOS desktop app:

```bash
sh build-mac-app.sh
```

## AI Research (Optional)

The first 6 workspaces work out of the box with zero extra setup. To unlock Tab 7 (**AI Research**):

```bash
# Install official TradingAgents CLI
curl -fsSL https://tauric.ai/tradingagents/install.sh | sh

# Connect Tauric data key + your preferred LLM provider (e.g. OpenAI, Google Gemini, DeepSeek)
tradingagents key tauric
tradingagents key openai   # or: google / deepseek
```

## How It Works

```mermaid
flowchart LR
    A[Browser UI<br/>web/index.html + ES Modules] --> B[server.py<br/>Zero-Dep Python 3 Local Server]
    B --> C[Yahoo Finance<br/>MSTR · BTC · CME · VIX · Indices]
    B --> D[Strategy API<br/>mNAV · BTC Holdings · History]
    B --> E[Nasdaq & QDII<br/>Earnings · Fund Limits]
    B --> F[TradingAgents CLI<br/>Optional Multi-Agent AI Research]
    B <--> G[data/<br/>Local Position, Rules & AI Reports]
```

## Privacy & Disclaimer

- **100% Local**: The server binds strictly to `127.0.0.1`. Your personal positions, trading plans, and AI research history stay in `data/` (excluded from Git via `.gitignore`).
- **One-Click Privacy Masking**: Press `P` to blur all personal share counts and dollar amounts.
- **Not Investment Advice**: All market data, metrics, and AI-generated research reports are for informational purposes only and do not constitute financial or investment advice.
