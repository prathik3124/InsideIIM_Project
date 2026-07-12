import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { StateGraph, Annotation, START, END } from '@langchain/langgraph';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';

// ─── State Definition ───────────────────────────────────────────────────────
const AgentState = Annotation.Root({
  companyName: Annotation({ reducer: (a, b) => b ?? a, default: () => '' }),
  ticker: Annotation({ reducer: (a, b) => b ?? a, default: () => '' }),
  quote: Annotation({ reducer: (a, b) => b ?? a, default: () => null }),
  statistics: Annotation({ reducer: (a, b) => b ?? a, default: () => null }),
  timeSeries: Annotation({ reducer: (a, b) => b ?? a, default: () => [] }),
  profile: Annotation({ reducer: (a, b) => b ?? a, default: () => null }),
  financialAnalysis: Annotation({ reducer: (a, b) => b ?? a, default: () => '' }),
  decision: Annotation({ reducer: (a, b) => b ?? a, default: () => '' }),
  confidence: Annotation({ reducer: (a, b) => b ?? a, default: () => 0 }),
  report: Annotation({ reducer: (a, b) => b ?? a, default: () => '' }),
  swot: Annotation({ reducer: (a, b) => b ?? a, default: () => null }),
  error: Annotation({ reducer: (a, b) => b ?? a, default: () => null }),
  steps: Annotation({
    reducer: (a, b) => (Array.isArray(b) ? a.concat(b) : a),
    default: () => [],
  }),
});

// ─── LLM Factory ────────────────────────────────────────────────────────────
function getLLM(temperature = 0.2) {
  return new ChatGoogleGenerativeAI({
    model: 'gemini-3.5-flash',
    apiKey: process.env.GEMINI_API_KEY,
    temperature,
    maxOutputTokens: 4096,
  });
}

// ─── TwelveData Fetcher ──────────────────────────────────────────────────────
async function fetchTwelveData(endpoint, params) {
  const base = 'https://api.twelvedata.com';
  const apiKey = process.env.TWELVEDATA_API_KEY;
  const url = new URL(`${base}${endpoint}`);
  url.searchParams.set('apikey', apiKey);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`TwelveData ${endpoint} HTTP ${res.status}`);
  const data = await res.json();
  if (data.status === 'error') throw new Error(data.message || `TwelveData error on ${endpoint}`);
  return data;
}

// ─── Node 1: Resolve Ticker ──────────────────────────────────────────────────
async function resolveTicker(state) {
  const llm = getLLM(0.0);
  const response = await llm.invoke([
    new SystemMessage(
      'You are a financial data assistant. Given a company name, return ONLY its primary stock ticker symbol (e.g. AAPL, TSLA, RELIANCE.NS, TCS.NS). ' +
      'For Indian companies use NSE suffix (.NS). Return only the ticker, nothing else, no explanation.'
    ),
    new HumanMessage(`Company: ${state.companyName}`),
  ]);
  const ticker = response.content.trim().toUpperCase().replace(/[^A-Z0-9.]/g, '');
  return { ticker, steps: ['✅ Ticker resolved: ' + ticker] };
}

// ─── Gemini Backup Metric Estimator ──────────────────────────────────────────
async function estimateMetrics(companyName, ticker, quote) {
  const llm = getLLM(0.1);
  const currentPrice = quote?.close || quote?.price || 'N/A';
  const prompt = `You are a financial database assistant. We could not fetch real-time fundamental statistics for the company "${companyName}" (${ticker}) due to API tier restrictions. The current stock price is ${currentPrice}.
  
  Please provide your best estimate for the following key financial ratios and statistics for this company based on the most recent financial reports (e.g. 2025/2026):
  1. Trailing P/E Ratio
  2. Forward P/E Ratio
  3. Price-to-Book (P/B) Ratio
  4. Debt-to-Equity Ratio
  5. Profit Margin (as a decimal, e.g. 0.18 for 18%)
  6. Return on Equity (ROE) (as a decimal, e.g. 0.22 for 22%)
  7. Earnings Per Share (EPS)
  8. Market Capitalization (in USD or local currency, e.g., 140000000000)

  Respond with ONLY a JSON object in this format (no markdown code fences, no other text):
  {
    "valuation": {
      "pe_ratio": <number or null>,
      "forward_pe": <number or null>,
      "price_to_book": <number or null>
    },
    "financials": {
      "debt_to_equity": <number or null>,
      "profit_margin": <number or null>,
      "return_on_equity": <number or null>
    },
    "quote": {
      "eps": <number or null>,
      "market_cap": <number or null>
    }
  }`;

  try {
    const response = await llm.invoke([
      new SystemMessage('You are a financial database assistant. Respond with raw JSON only.'),
      new HumanMessage(prompt),
    ]);
    const raw = response.content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
    return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to estimate metrics:', e);
    return null;
  }
}

// ─── Node 2: Fetch Financial Data ────────────────────────────────────────────
async function fetchData(state) {
  const { ticker } = state;
  const results = {};
  const errors = [];

  // Parse suffix for TwelveData support (e.g., TCS.NS -> TCS on NSE)
  let symbol = ticker;
  let exchange = undefined;
  if (ticker.endsWith('.NS')) {
    symbol = ticker.replace('.NS', '');
    exchange = 'NSE';
  } else if (ticker.endsWith('.BSE') || ticker.endsWith('.BO')) {
    symbol = ticker.replace('.BSE', '').replace('.BO', '');
    exchange = 'BSE';
  }

  const queryParams = { symbol };
  if (exchange) {
    queryParams.exchange = exchange;
  }

  // Always fetch quote (1 API credit)
  try {
    results.quote = await fetchTwelveData('/quote', queryParams);
  } catch (e) {
    errors.push(`Quote: ${e.message}`);
  }

  // Fetch statistics (50 credits)
  try {
    results.statistics = await fetchTwelveData('/statistics', queryParams);
  } catch (e) {
    errors.push(`Statistics: ${e.message}`);
  }

  // Fetch profile (1 credit)
  try {
    results.profile = await fetchTwelveData('/profile', queryParams);
  } catch (e) {
    errors.push(`Profile: ${e.message}`);
  }

  // Fetch 30-day price history for trend (1 credit per request)
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 45);
    const startDate = thirtyDaysAgo.toISOString().split('T')[0];
    const ts = await fetchTwelveData('/time_series', {
      ...queryParams,
      interval: '1day',
      outputsize: '30',
      start_date: startDate,
    });
    results.timeSeries = ts.values || [];
  } catch (e) {
    errors.push(`TimeSeries: ${e.message}`);
  }

  let isEstimated = false;
  // If statistics/profile endpoints failed (HTTP 403 or 404), estimate them using Gemini
  if (!results.statistics || errors.some(err => err.includes('Statistics') || err.includes('Profile'))) {
    console.log(`TwelveData statistics unavailable. Running Gemini metric estimation for ${state.companyName}...`);
    const est = await estimateMetrics(state.companyName, ticker, results.quote);
    if (est) {
      results.statistics = {
        valuation: est.valuation,
        financials: est.financials,
        isEstimated: true,
      };
      if (est.quote) {
        results.quote = {
          ...results.quote,
          eps: est.quote.eps || results.quote?.eps,
          market_cap: est.quote.market_cap || results.quote?.market_cap,
        };
      }
      isEstimated = true;
    }
  }

  if (!results.quote && !results.statistics) {
    return {
      error: 'Could not fetch financial data: ' + errors.join('; '),
      steps: ['❌ Data fetch failed'],
    };
  }

  const stepMsg = '✅ Financial data fetched from TwelveData' + 
    (errors.length ? ` (partial: ${errors.join(', ')})` : '') +
    (isEstimated ? ' [Missing fundamentals estimated by Gemini]' : '');

  return {
    quote: results.quote || null,
    statistics: results.statistics || null,
    timeSeries: results.timeSeries || [],
    profile: results.profile || null,
    steps: [stepMsg],
  };
}

// ─── Node 3: Financial Analyst ───────────────────────────────────────────────
async function financialAnalystNode(state) {
  const { companyName, ticker, quote, statistics, timeSeries, profile } = state;
  const llm = getLLM(0.3);

  const dataContext = JSON.stringify(
    {
      ticker,
      quote: quote || {},
      statistics: statistics?.statistics || statistics || {},
      profile: profile || {},
      recentPrices: (timeSeries || []).slice(0, 10).map((d) => ({ date: d.datetime, close: d.close })),
    },
    null,
    2
  );

  const response = await llm.invoke([
    new SystemMessage(
      `You are a Senior Quantitative Financial Analyst at a top-tier investment firm. 
      Analyze the provided financial data for ${companyName} (${ticker}) and produce a detailed, structured financial analysis.
      
      Your analysis MUST cover:
      1. **Valuation Assessment**: P/E ratio, Forward P/E, PEG ratio, Price-to-Book, EV/EBITDA - are they cheap, fair, or expensive vs sector norms?
      2. **Profitability**: Profit margins, operating margins, ROE, ROA trends.
      3. **Financial Health**: Debt-to-equity, current ratio, interest coverage, cash position.
      4. **Growth Metrics**: Revenue growth, earnings growth trajectory.
      5. **Price Momentum**: Recent price trend (use the timeSeries data).
      6. **Quantitative Score**: Give an overall financial health score from 0-100.
      
      Be specific with numbers from the data. If data is missing, note it but make reasonable inferences.
      Format your response as clear markdown with headers and bullet points.`
    ),
    new HumanMessage(`Financial data:\n${dataContext}`),
  ]);

  return {
    financialAnalysis: response.content,
    steps: ['✅ Financial analysis completed'],
  };
}

// ─── Node 4: Investment Committee ────────────────────────────────────────────
async function investmentCommitteeNode(state) {
  const { companyName, ticker, quote, statistics, financialAnalysis } = state;
  const llm = getLLM(0.4);

  const currentPrice = quote?.close || quote?.price || 'N/A';
  const change = quote?.percent_change || 'N/A';

  const prompt = `You are the Chief Investment Officer leading an Investment Committee meeting.
  
  Company Under Review: ${companyName} (${ticker})
  Current Price: ${currentPrice}
  Today's Change: ${change}%
  
  Financial Analyst Report:
  ${financialAnalysis}
  
  Based on this analysis, produce a comprehensive Investment Committee Report in this EXACT JSON structure (respond with ONLY valid JSON, no markdown code fences):
  
  {
    "decision": "INVEST" or "PASS",
    "confidence": <integer 0-100>,
    "verdict_summary": "<2-3 sentence executive summary of the decision>",
    "swot": {
      "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
      "weaknesses": ["<weakness 1>", "<weakness 2>", "<weakness 3>"],
      "opportunities": ["<opportunity 1>", "<opportunity 2>", "<opportunity 3>"],
      "threats": ["<threat 1>", "<threat 2>", "<threat 3>"]
    },
    "key_metrics_assessment": {
      "valuation": "<Cheap/Fair/Expensive> - <brief reason>",
      "profitability": "<Strong/Moderate/Weak> - <brief reason>",
      "financial_health": "<Healthy/Moderate/Stressed> - <brief reason>",
      "growth": "<Accelerating/Stable/Declining> - <brief reason>"
    },
    "investment_thesis": "<3-4 paragraph detailed bull case or bear case markdown text>",
    "risk_factors": ["<risk 1>", "<risk 2>", "<risk 3>", "<risk 4>"],
    "target_price_view": "<brief comment on valuation upside/downside vs current price>",
    "time_horizon": "<Short-term (< 1yr) / Medium-term (1-3yr) / Long-term (3yr+)>",
    "recommended_action": "<e.g. Buy on dips / Strong Buy / Hold / Avoid / Sell>"
  }`;

  const response = await llm.invoke([
    new SystemMessage('You are a Chief Investment Officer. Always respond with valid JSON only — no markdown, no code blocks, just raw JSON.'),
    new HumanMessage(prompt),
  ]);

  let parsed;
  try {
    // Strip any accidental markdown code fences
    const raw = response.content.replace(/```json\s*/g, '').replace(/```\s*/g, '').trim();
    parsed = JSON.parse(raw);
  } catch {
    // Fallback if JSON parse fails
    parsed = {
      decision: 'PASS',
      confidence: 50,
      verdict_summary: 'Unable to generate structured report. Please retry.',
      swot: { strengths: [], weaknesses: [], opportunities: [], threats: [] },
      key_metrics_assessment: {},
      investment_thesis: financialAnalysis,
      risk_factors: ['Incomplete data', 'Analysis error'],
      target_price_view: 'N/A',
      time_horizon: 'N/A',
      recommended_action: 'Review manually',
    };
  }

  // Build full markdown report
  const report = `# Investment Research Report: ${companyName} (${ticker})

## Verdict: ${parsed.decision} — ${parsed.confidence}% Confidence

${parsed.verdict_summary}

---

## Investment Thesis
${parsed.investment_thesis}

---

## SWOT Analysis

| Strengths | Weaknesses |
|-----------|-----------|
${parsed.swot.strengths.map((s, i) => `| ✅ ${s} | ⚠️ ${parsed.swot.weaknesses[i] || ''} |`).join('\n')}

| Opportunities | Threats |
|--------------|---------|
${parsed.swot.opportunities.map((o, i) => `| 🚀 ${o} | 🔴 ${parsed.swot.threats[i] || ''} |`).join('\n')}

---

## Key Risk Factors
${parsed.risk_factors.map((r) => `- ⚡ ${r}`).join('\n')}

---

## Recommendation
**Action:** ${parsed.recommended_action}  
**Time Horizon:** ${parsed.time_horizon}  
**Price View:** ${parsed.target_price_view}

---
*This report is generated by an AI Investment Research Agent. Not financial advice.*`;

  return {
    decision: parsed.decision,
    confidence: parsed.confidence,
    report,
    swot: parsed.swot,
    steps: ['✅ Investment Committee report generated'],
    // store full parsed result for frontend
    fullReport: parsed,
  };
}

// ─── Build the Graph ──────────────────────────────────────────────────────────
const workflow = new StateGraph(AgentState)
  .addNode('resolveTicker', resolveTicker)
  .addNode('fetchData', fetchData)
  .addNode('financialAnalystNode', financialAnalystNode)
  .addNode('investmentCommitteeNode', investmentCommitteeNode)
  .addEdge(START, 'resolveTicker')
  .addEdge('resolveTicker', 'fetchData')
  .addEdge('fetchData', 'financialAnalystNode')
  .addEdge('financialAnalystNode', 'investmentCommitteeNode')
  .addEdge('investmentCommitteeNode', END);

export const researchGraph = workflow.compile();

// ─── Run helper ───────────────────────────────────────────────────────────────
export async function runResearchAgent(companyName) {
  const result = await researchGraph.invoke({ companyName });
  return result;
}
