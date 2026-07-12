# 🤖 AI Investment Research Agent

**InsideIIM × Altuni AI Labs — Take-Home Assignment**

An AI-powered Investment Research Agent that takes any company name, conducts a multi-stage analysis using real-time financial data, and delivers an **INVEST** or **PASS** decision — complete with financial analysis, SWOT breakdown, confidence scoring, and an interactive Q&A chat powered by Google Gemini.

---

## 📋 Overview

The agent accepts a company name (e.g., "Apple", "Infosys", "Tesla") and runs it through a **LangGraph.js multi-agent pipeline**:

1. **Ticker Resolution** — LLM identifies the correct stock ticker symbol
2. **Data Fetching** — Pulls real-time quote, statistics, and 30-day price history via **TwelveData API**
3. **Financial Analysis** — A virtual Quantitative Analyst evaluates valuation, profitability, financial health, and momentum
4. **Investment Committee** — A virtual CIO synthesizes the analysis into a final INVEST/PASS verdict with SWOT analysis, risk factors, and a full research report
5. **Interactive Q&A** — Users can chat with the AI analyst to ask follow-up questions about the company

The UI is a premium dark glassmorphic dashboard built with **Vanilla CSS** and **Next.js**, with a 3-panel layout: history sidebar, research dashboard, and live chat panel.

---

## ⚙️ How to Run

### Prerequisites
- Node.js 20+
- A [Google AI Studio](https://aistudio.google.com/) API Key (Gemini)
- A [TwelveData](https://twelvedata.com/) API Key (free tier works)

### Setup

```bash
# 1. Clone / unzip and navigate to the project
cd investment-agent

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env.local
# Edit .env.local and add your keys:
#   GEMINI_API_KEY=your_key_here
#   TWELVEDATA_API_KEY=your_key_here

# 4. Start the dev server
npm run dev

# 5. Open in browser
# → http://localhost:3000
```

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | ✅ Yes | Google Gemini API key (from Google AI Studio) |
| `TWELVEDATA_API_KEY` | ✅ Yes | TwelveData API key (free tier: 800 credits/day) |

---

## 🏗️ How It Works — Architecture

```
User Input (Company Name)
         │
         ▼
┌─────────────────────────────────────────┐
│         LangGraph StateGraph            │
│                                         │
│  [START] → [resolveTicker]              │
│               │                         │
│               ▼                         │
│          [fetchData]  ←─ TwelveData API │
│          /quote, /statistics,           │
│          /time_series, /profile         │
│               │                         │
│               ▼                         │
│    [financialAnalystNode]               │
│    Gemini analyzes ratios,              │
│    margins, health, momentum            │
│               │                         │
│               ▼                         │
│   [investmentCommitteeNode]             │
│   Gemini: INVEST/PASS decision,         │
│   SWOT, risks, full report (JSON)       │
│               │                         │
│             [END]                       │
└─────────────────────────────────────────┘
         │
         ▼
  JSON Response → Next.js Frontend
         │
         ▼
  ┌──────────────────────┐
  │  Chat Q&A            │
  │  /api/chat           │
  │  Gemini + context    │
  └──────────────────────┘
```

### Tech Stack
| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, Vanilla CSS |
| AI Orchestration | LangGraph.js `StateGraph`, LangChain.js |
| LLM | Google Gemini 2.0 Flash (`@langchain/google-genai`) |
| Financial Data | TwelveData REST API (`/quote`, `/statistics`, `/time_series`, `/profile`) |
| Styling | Pure Vanilla CSS — dark glassmorphic, no Tailwind |

### File Structure
```
investment-agent/
├── app/
│   ├── layout.js          # Root layout + SEO metadata
│   ├── page.js            # Main frontend dashboard (React)
│   ├── globals.css        # Complete CSS design system
│   └── api/
│       ├── research/
│       │   └── route.js   # POST /api/research — runs LangGraph agent
│       └── chat/
│           └── route.js   # POST /api/chat — conversational Q&A
├── lib/
│   └── agent.js           # LangGraph StateGraph with 4 nodes
├── .env.local             # API keys (gitignored)
├── .env.example           # Template
└── README.md
```

---

## 🔑 Key Decisions & Trade-offs

### What I chose and why

| Decision | Rationale |
|---|---|
| **LangGraph StateGraph** | Provides clear, testable, auditable multi-agent flow. Each node has a single responsibility — makes it easy to swap out models or data sources independently. |
| **Gemini 2.0 Flash** | Best cost/performance ratio for multi-step reasoning tasks. Fast enough for sequential graph execution while still highly capable for financial analysis. |
| **TwelveData API** | Clean REST API, generous free tier (800 credits/day), provides `/statistics` with valuation ratios, `/quote` for real-time prices, and `/time_series` for trend analysis. |
| **No Yahoo Finance** | Per assignment requirements — TwelveData gives structured, reliable JSON with proper key names vs. Yahoo's unofficial scraping approach. |
| **No News/RSS** | Per reviewer's feedback — focus on quantitative financial metrics rather than news sentiment, which can be noisy and unreliable. |
| **JSON output from Committee node** | Forces structured, parseable output from the LLM. The frontend can directly render SWOT arrays, confidence score, and decision without brittle text parsing. |
| **Vanilla CSS only** | No Tailwind, no component libraries — full control over the premium glassmorphic dark design with CSS custom properties, backdrop-filter, and micro-animations. |
| **LocalStorage history** | No backend DB needed — keeps the stack simple while still providing a useful "recent research" sidebar for the user. |

### What I left out (and would add with more time)
- **PDF Report Export** — Download the full research report as a branded PDF
- **Comparison Mode** — Analyze 2 companies side-by-side
- **Portfolio Tracking** — Save INVEST decisions and track price changes
- **Streaming Responses** — Stream LLM output token-by-token for faster perceived response
- **Sector Benchmarking** — Compare ratios against industry medians (requires additional TwelveData endpoints on paid tiers)
- **Historical Trend Analysis** — Chart the full 1-year price history using a charting library like Chart.js
- **Vercel Deployment** — CI/CD pipeline and production build optimization

---

## 📊 Example Runs

### Example 1: Apple Inc (AAPL)

**Input:** `Apple Inc`

**Verdict:** INVEST — 82% Confidence

> Apple continues to demonstrate exceptional cash flow generation and premium brand loyalty. Despite a premium valuation (P/E ~28x), the company's Services segment diversification, strong buyback program, and consistent margin expansion support a long-term INVEST thesis.

**SWOT Highlights:**
- ✅ Strengths: Services revenue diversification, $60B+ free cash flow, brand moat
- ⚠️ Weaknesses: iPhone dependence (~52% revenue), premium P/E vs peers
- 🚀 Opportunities: AI features integration (Apple Intelligence), India market expansion
- 🔴 Threats: China geopolitical risk, antitrust scrutiny, Samsung/Android competition

---

### Example 2: Tesla (TSLA)

**Input:** `Tesla`

**Verdict:** PASS — 61% Confidence

> While Tesla maintains its first-mover advantage in EVs and is building FSD/autonomy capabilities, the current valuation (~70x P/E) prices in extreme growth assumptions. Margins have compressed significantly (automotive gross margin ~18%), and competition from BYD and traditional OEMs intensifies.

**Key Concerns:** High valuation, margin compression, CEO distraction risk, EV market saturation.

---

### Example 3: Infosys (INFY)

**Input:** `Infosys`

**Verdict:** INVEST — 74% Confidence

> Infosys offers a compelling value proposition for long-term investors: consistent dividend yield (~2.5%), strong free cash flow conversion, and growing AI/cloud services revenue. With a P/E of ~24x and improving deal wins in Gen-AI segments, the risk/reward is favorable.

---

## 🔧 What I Would Improve With More Time

1. **Streaming Agent Execution** — Use LangGraph's `.stream()` to push live updates to the frontend via Server-Sent Events, so users see each node complete in real-time rather than waiting for the full pipeline
2. **Enhanced Chart Visualizations** — Interactive price chart, bar chart for ratio comparisons, and a radar chart for the multi-dimensional SWOT score
3. **Multi-company Comparison** — "AAPL vs MSFT" analysis mode, showing a side-by-side comparison dashboard
4. **Persistent Database** — Store analyses in a lightweight SQLite DB (or Vercel KV) so the history sidebar persists across sessions and devices
5. **Deeper Sector Context** — Fetch industry P/E medians and compare against company-specific ratios to make valuation judgments more precise
6. **Vercel Deployment** — Full production deployment with edge function optimization for the API routes
7. **Memory / Context Window** — Use LangGraph's built-in checkpointing to give the chat agent memory of past questions across sessions
8. **Unit Tests** — Jest test suite for the agent nodes and API routes with mocked TwelveData responses

---

## 💬 LLM Chat Session Logs

This project was built using **Google Gemini** (via the Antigravity AI coding assistant) as the development AI. The full conversation transcript documenting every decision, code iteration, and debugging step is included in `llm_chat_transcript.md`.

Key AI-assisted decisions included:
- Designing the LangGraph StateGraph architecture with proper reducers
- Structuring the JSON output format from the Investment Committee node to be both LLM-friendly and easily parsed by React
- Debugging the TwelveData API statistics data structure (nested `statistics.statistics` path)
- Choosing the CSS glassmorphic design patterns and animation keyframes

---

*Built for InsideIIM × Altuni AI Labs Take-Home Assignment*  
*Tech: Next.js · LangGraph.js · LangChain.js · Google Gemini · TwelveData API*



GitHub Repository: https://github.com/prathik3124/InsideIIM_Project
Vercel Live URL: https://inside-iim-project-nine.vercel.app/