'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { marked } from 'marked';

// ─── Configure marked ──────────────────────────────────────────────────────────
marked.setOptions({ breaks: true, gfm: true });

// ─── Mini SVG Sparkline ────────────────────────────────────────────────────────
function Sparkline({ data, color }) {
  if (!data || data.length < 2) return null;
  const values = data.map((d) => parseFloat(d.close)).filter((v) => !isNaN(v)).reverse();
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const W = 120, H = 40;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * W;
      const y = H - ((v - min) / range) * H;
      return `${x},${y}`;
    })
    .join(' ');
  const fillPts = `0,${H} ${pts} ${W},${H}`;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ overflow: 'visible' }}>
      <defs>
        <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={fillPts} fill="url(#sparkFill)" />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ─── Confidence Ring ──────────────────────────────────────────────────────────
function ConfidenceRing({ value, isInvest }) {
  const R = 40, C = 2 * Math.PI * R;
  const stroke = isInvest ? '#10b981' : '#ef4444';
  const dash = (value / 100) * C;
  return (
    <div className="confidence-ring">
      <svg width="100" height="100" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="8" />
        <circle
          cx="50" cy="50" r={R} fill="none"
          stroke={stroke} strokeWidth="8"
          strokeDasharray={`${dash} ${C}`}
          strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 1s ease-out', filter: `drop-shadow(0 0 6px ${stroke})` }}
        />
      </svg>
      <div className="confidence-value" style={{ color: stroke }}>{value}%</div>
    </div>
  );
}

// ─── Safe format ───────────────────────────────────────────────────────────────
function fmt(v, decimals = 2) {
  if (v === null || v === undefined || v === '' || v === 'N/A') return '—';
  const n = parseFloat(v);
  if (isNaN(n)) return String(v);
  if (Math.abs(n) >= 1e12) return (n / 1e12).toFixed(decimals) + 'T';
  if (Math.abs(n) >= 1e9) return (n / 1e9).toFixed(decimals) + 'B';
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(decimals) + 'M';
  return n.toFixed(decimals);
}

function pct(v) {
  if (v === null || v === undefined || v === '') return '—';
  const n = parseFloat(v);
  if (isNaN(n)) return '—';
  return (n * 100).toFixed(2) + '%';
}

// ─── History hook ─────────────────────────────────────────────────────────────
function useHistory() {
  const [history, setHistory] = useState([]);
  useEffect(() => {
    try {
      const stored = localStorage.getItem('research_history');
      if (stored) setHistory(JSON.parse(stored));
    } catch {}
  }, []);
  const add = useCallback((item) => {
    setHistory((prev) => {
      const filtered = prev.filter((h) => h.ticker !== item.ticker);
      const updated = [item, ...filtered].slice(0, 10);
      localStorage.setItem('research_history', JSON.stringify(updated));
      return updated;
    });
  }, []);
  return { history, add };
}

// ─── Render Markdown safely ────────────────────────────────────────────────────
function MDContent({ content, className }) {
  const html = marked.parse(content || '');
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

// ─── STEP TRACKER ─────────────────────────────────────────────────────────────
const PIPELINE_STEPS = [
  { id: 'ticker', label: 'Resolving ticker symbol…' },
  { id: 'fetch', label: 'Fetching financial data from TwelveData…' },
  { id: 'analysis', label: 'Running quantitative financial analysis…' },
  { id: 'committee', label: 'Investment Committee deliberation…' },
];

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function Home() {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [stepIdx, setStepIdx] = useState(-1);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [activeTab, setActiveTab] = useState('report');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);
  const textareaRef = useRef(null);
  const { history, add } = useHistory();

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  // ─── Submit research ─────────────────────────────────────────────────────────
  const handleSearch = async (companyOverride) => {
    const company = companyOverride || query.trim();
    if (!company) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setChatMessages([]);
    setStepIdx(0);

    // Animate pipeline steps
    const stepInterval = setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= PIPELINE_STEPS.length - 1) { clearInterval(stepInterval); return prev; }
        return prev + 1;
      });
    }, 4000);

    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companyName: company }),
      });
      clearInterval(stepInterval);
      setStepIdx(PIPELINE_STEPS.length);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Research failed.');
      setResult(data);
      setQuery(company);
      add({
        companyName: data.companyName || company,
        ticker: data.ticker,
        decision: data.decision,
        confidence: data.confidence,
        timestamp: Date.now(),
      });
    } catch (e) {
      clearInterval(stepInterval);
      setError(e.message);
      setStepIdx(-1);
    } finally {
      setLoading(false);
    }
  };

  // ─── Chat ────────────────────────────────────────────────────────────────────
  const handleChat = async (messageOverride) => {
    const msg = messageOverride || chatInput.trim();
    if (!msg) return;
    const newMessages = [...chatMessages, { role: 'user', content: msg }];
    setChatMessages(newMessages);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: newMessages, companyData: result || null }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Chat error.');
      setChatMessages([...newMessages, { role: 'assistant', content: data.reply }]);
    } catch (e) {
      setChatMessages([...newMessages, { role: 'assistant', content: `⚠️ Error: ${e.message}` }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleChat();
    }
  };

  // ─── Extract metrics ──────────────────────────────────────────────────────────
  const stats = result?.statistics?.statistics || result?.statistics || {};
  const valuation = stats.valuations_and_forward_metrics || stats.valuation || {};
  const fins = stats.financials || {};
  const q = result?.quote || {};

  const priceNum = parseFloat(q.close || q.price || 0);
  const epsNum = parseFloat(q.eps || 0);
  
  let peRatio = valuation.pe_ratio || valuation.trailing_pe || q.pe || null;
  let peSource = 'API';

  if (stats.isEstimated) {
    peSource = 'Estimated';
  }

  // Calculate PE ratio if missing but price and eps are available
  if (!peRatio && priceNum && epsNum && epsNum > 0) {
    peRatio = priceNum / epsNum;
    peSource = 'Calculated';
  }

  const forwardPE = valuation.forward_pe || null;
  const pbRatio = valuation.price_to_book || null;
  const debtToEquity = fins.debt_to_equity || stats.balance_sheet?.total_debt_equity || null;
  const profitMargin = fins.profit_margin || null;
  const roe = fins.return_on_equity || null;

  const changeNum = parseFloat(q.percent_change || 0);
  const isPositive = changeNum >= 0;
  const isInvest = result?.decision === 'INVEST';

  // ─── Flat stats for display ────────────────────────────────────────────────────
  const flatStats = [];
  const addStat = (key, val) => {
    if (val !== null && val !== undefined && val !== '' && val !== 'N/A') flatStats.push({ key, val });
  };
  addStat('Market Cap', q.market_cap ? fmt(q.market_cap) : '—');
  addStat('P/E Ratio', peRatio ? `${fmt(peRatio, 1)} (${peSource})` : '—');
  addStat('Forward P/E', forwardPE ? fmt(forwardPE, 1) : '—');
  addStat('Price/Book', pbRatio ? fmt(pbRatio, 2) : '—');
  addStat('Profit Margin', profitMargin ? pct(profitMargin) : '—');
  addStat('Debt/Equity', debtToEquity ? fmt(debtToEquity, 2) : '—');
  addStat('ROE', roe ? pct(roe) : '—');
  addStat('52w High', q['52_week_high'] ? `$${fmt(q['52_week_high'])}` : '—');
  addStat('52w Low', q['52_week_low'] ? `$${fmt(q['52_week_low'])}` : '—');
  addStat('Volume', q.volume ? fmt(q.volume, 0) : '—');
  addStat('Avg Volume', q.average_volume ? fmt(q.average_volume, 0) : '—');
  addStat('EPS', q.eps ? `$${fmt(q.eps)}` : '—');

  const QUICK_PROMPTS = [
    'Is the valuation cheap or expensive?',
    'What are the biggest risks?',
    'What is the bull case?',
    'Compare margins to industry',
  ];

  const GENERAL_QUICK_PROMPTS = [
    'Explain P/E Ratio vs P/B Ratio',
    'What is a good Debt-to-Equity?',
    'How to evaluate a growth stock?',
    'What is SWOT analysis in investing?',
  ];

  return (
    <div className="app-wrapper">
      {/* ─── Header ─────────────────────────────────────────────────────────────── */}
      <header className="header">
        <div className="header-logo">📊</div>
        <div>
          <div className="header-title">AI Investment Research Agent</div>
          <div className="header-subtitle">Powered by LangGraph · Gemini · TwelveData</div>
        </div>
        <div className="header-badge">⚡ LangGraph Multi-Agent</div>
      </header>

      {/* ─── Main Layout ─────────────────────────────────────────────────────────── */}
      <div className="main-content">
        {/* ─── Left Sidebar ────────────────────────────────────────────────────── */}
        <aside className="sidebar">
          <div className="sidebar-header">Recent Research</div>
          <div className="history-list">
            {history.length === 0 && (
              <div style={{ padding: '20px 12px', color: 'var(--text-muted)', fontSize: '12px', textAlign: 'center' }}>
                No research yet.<br />Search a company to get started.
              </div>
            )}
            {history.map((item) => (
              <div
                key={item.ticker + item.timestamp}
                className={`history-item${result?.ticker === item.ticker ? ' active' : ''}`}
                onClick={() => handleSearch(item.companyName)}
              >
                <div className="history-company">{item.companyName}</div>
                <div className="history-ticker">{item.ticker}</div>
                <span className={`history-badge ${item.decision?.toLowerCase()}`}>
                  {item.decision}
                </span>
              </div>
            ))}
          </div>
        </aside>

        {/* ─── Center Panel ────────────────────────────────────────────────────── */}
        <main className="center-panel">
          {/* Search */}
          <section className="search-section">
            <h1 className="search-title">Investment Research</h1>
            <p className="search-subtitle">
              Enter any company name to get an AI-powered investment analysis with detailed metrics, SWOT, and interactive Q&amp;A.
            </p>
            <form
              className="search-form"
              onSubmit={(e) => { e.preventDefault(); handleSearch(); }}
            >
              <div className="search-input-wrapper">
                <span className="search-icon">🔍</span>
                <input
                  id="company-search-input"
                  type="text"
                  className="search-input"
                  placeholder="e.g. Apple, Tesla, Infosys, Reliance Industries…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  disabled={loading}
                />
              </div>
              <button
                id="analyze-btn"
                type="submit"
                className="search-btn"
                disabled={loading || !query.trim()}
              >
                {loading ? <><span className="spinner" /> Analyzing…</> : <>🚀 Analyze</>}
              </button>
            </form>
            <div className="suggestions">
              {['Apple', 'Tesla', 'NVIDIA', 'Infosys', 'Reliance', 'Amazon'].map((s) => (
                <button
                  key={s}
                  className="suggestion-chip"
                  onClick={() => { setQuery(s); handleSearch(s); }}
                  disabled={loading}
                >
                  {s}
                </button>
              ))}
            </div>
          </section>

          {/* Error */}
          {error && (
            <div className="error-banner">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          {/* Loading Steps */}
          {loading && (
            <section className="progress-section">
              <div className="progress-title">Analysis Pipeline</div>
              <div className="progress-steps">
                {PIPELINE_STEPS.map((step, i) => {
                  const state = i < stepIdx ? 'done' : i === stepIdx ? 'active' : 'pending';
                  return (
                    <div key={step.id} className={`progress-step ${state}`}>
                      <div className={`step-icon ${state}`}>
                        {state === 'done' ? '✓' : state === 'active' ? '●' : '○'}
                      </div>
                      <span>{step.label}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Results */}
          {result && !loading && (
            <>
              {/* Verdict Banner */}
              <section className="verdict-section">
                <div className={`verdict-banner ${isInvest ? 'invest' : 'pass'}`}>
                  <div className="verdict-left">
                    <div className="verdict-label">Investment Decision</div>
                    <div className="verdict-decision">{result.decision}</div>
                    <div className="verdict-ticker">{result.ticker} · ${fmt(q.close || q.price, 2)} <span className={`metric-change ${isPositive ? 'positive' : 'negative'}`}>{isPositive ? '▲' : '▼'} {Math.abs(changeNum).toFixed(2)}%</span></div>
                  </div>
                  <div className="verdict-right">
                    <ConfidenceRing value={result.confidence} isInvest={isInvest} />
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center' }}>Confidence</div>
                  </div>
                </div>
              </section>

              {/* Key Metrics */}
              <section className="metrics-section">
                <div className="section-header">
                  <span className="section-icon">📈</span>
                  <span className="section-title">Key Metrics</span>
                  {result.timeSeries?.length > 0 && (
                    <div style={{ marginLeft: 'auto' }}>
                      <Sparkline data={result.timeSeries} color={isInvest ? '#10b981' : '#ef4444'} />
                    </div>
                  )}
                </div>
                <div className="metrics-grid">
                  <div className="metric-card">
                    <div className="metric-label-wrapper">
                      <span className="metric-label">Current Price</span>
                      <span className="metric-badge api">API</span>
                    </div>
                    <div className="metric-value">${fmt(q.close || q.price, 2)}</div>
                    <div className={`metric-change ${isPositive ? 'positive' : 'negative'}`}>
                      {isPositive ? '▲' : '▼'} {Math.abs(changeNum).toFixed(2)}% today
                    </div>
                  </div>
                  <div className="metric-card">
                    <div className="metric-label-wrapper">
                      <span className="metric-label">P/E Ratio</span>
                      <span className={`metric-badge ${peSource.toLowerCase()}`}>{peSource}</span>
                    </div>
                    <div className="metric-value">{peRatio ? fmt(peRatio, 1) : '—'}</div>
                    {forwardPE ? (
                      <div className="metric-sub">Fwd: {fmt(forwardPE, 1)}</div>
                    ) : (
                      peSource === 'Calculated' && epsNum > 0 && (
                        <div className="metric-sub">Derived: Price / EPS ({fmt(epsNum, 2)})</div>
                      )
                    )}
                  </div>
                  <div className="metric-card">
                    <div className="metric-label-wrapper">
                      <span className="metric-label">Profit Margin</span>
                      {stats.isEstimated && <span className="metric-badge estimated">Estimated</span>}
                    </div>
                    <div className="metric-value">{profitMargin ? pct(profitMargin) : '—'}</div>
                    {roe && <div className="metric-sub">ROE: {pct(roe)}</div>}
                  </div>
                  <div className="metric-card">
                    <div className="metric-label-wrapper">
                      <span className="metric-label">Debt / Equity</span>
                      {stats.isEstimated && <span className="metric-badge estimated">Estimated</span>}
                    </div>
                    <div className="metric-value">{debtToEquity ? fmt(debtToEquity, 2) : '—'}</div>
                    {pbRatio && <div className="metric-sub">P/B: {fmt(pbRatio, 2)}</div>}
                  </div>
                </div>
                {stats.isEstimated && (
                  <div className="metrics-notice">
                    <span className="notice-icon">🤖</span>
                    <span className="notice-text">
                      TwelveData fundamentals are restricted on the free tier. Key metrics were estimated by Google Gemini based on the company's latest public reports.
                    </span>
                  </div>
                )}
              </section>

              {/* SWOT */}
              {result.swot && (
                <section className="swot-section">
                  <div className="section-header">
                    <span className="section-icon">🧩</span>
                    <span className="section-title">SWOT Analysis</span>
                  </div>
                  <div className="swot-grid">
                    {[
                      { key: 'strengths', label: 'Strengths', icon: '💪' },
                      { key: 'weaknesses', label: 'Weaknesses', icon: '⚠️' },
                      { key: 'opportunities', label: 'Opportunities', icon: '🚀' },
                      { key: 'threats', label: 'Threats', icon: '🔴' },
                    ].map(({ key, label, icon }) => (
                      <div key={key} className={`swot-card ${key}`}>
                        <div className="swot-card-title">{icon} {label}</div>
                        <ul className="swot-items">
                          {(result.swot[key] || []).map((item, i) => (
                            <li key={i} className="swot-item">{item}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Tabs */}
              <section className="tabs-section">
                <div className="tab-list" role="tablist">
                  {[
                    { id: 'report', label: '📋 Full Report' },
                    { id: 'analysis', label: '📊 Financial Analysis' },
                    { id: 'stats', label: '🔢 Raw Statistics' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      id={`tab-${tab.id}`}
                      role="tab"
                      className={`tab-btn${activeTab === tab.id ? ' active' : ''}`}
                      onClick={() => setActiveTab(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="tab-content" role="tabpanel">
                  {activeTab === 'report' && (
                    <MDContent content={result.report} className="report-content" />
                  )}
                  {activeTab === 'analysis' && (
                    <MDContent content={result.financialAnalysis} className="report-content" />
                  )}
                  {activeTab === 'stats' && (
                    <div className="stats-grid">
                      {flatStats.map(({ key, val }) => (
                        <div key={key} className="stat-row">
                          <span className="stat-key">{key}</span>
                          <span className="stat-val">{val}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </>
          )}

          {/* Empty state */}
          {!result && !loading && !error && (
            <div className="empty-state">
              <div className="empty-icon">🤖</div>
              <div className="empty-title">Ready to Research</div>
              <p className="empty-text">
                Search any company above to get a comprehensive AI-powered investment analysis using real-time financial data.
              </p>
              {/* <div className="example-cards">
                {['Apple Inc', 'NVIDIA Corporation', 'Infosys', 'Tesla'].map((c) => (
                  <button key={c} className="example-card" onClick={() => { setQuery(c); handleSearch(c); }}>
                    {c}
                  </button>
                ))}
              </div> */}
            </div>
          )}
        </main>

        {/* ─── Right Chat Panel ─────────────────────────────────────────────────── */}
        <aside className="chat-panel">
          <div className="chat-header">
            <div className="chat-header-dot" />
            <div className="chat-header-title">AI Analyst Chat</div>
            {result && (
              <div className="chat-header-sub">{result.ticker}</div>
            )}
          </div>

          <div className="chat-messages">
            {chatMessages.length === 0 && (
              <div style={{ padding: '16px', textAlign: 'center' }}>
                <div style={{ fontSize: '28px', marginBottom: '10px', opacity: 0.4 }}>💬</div>
                {result ? (
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    Ask me anything about <strong style={{ color: 'var(--text-secondary)' }}>{result.companyName || result.ticker}</strong> — valuation, risks, growth outlook, and more.
                  </p>
                ) : (
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    I am your AI Investment Assistant. Ask me to explain any financial concept, investment strategy, or valuation metric. Once you search a company, I will also be able to answer questions specific to that company.
                  </p>
                )}
              </div>
            )}
            {chatMessages.map((msg, i) => (
              <div key={i} className={`chat-bubble ${msg.role}`}>
                {msg.role === 'assistant'
                  ? <MDContent content={msg.content} className="" />
                  : msg.content}
              </div>
            ))}
            {chatLoading && (
              <div className="chat-typing">
                <span /><span /><span />
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick prompts */}
          {chatMessages.length === 0 && (
            <div className="chat-quick-prompts">
              <div className="chat-quick-label">Quick Questions</div>
              <div className="chat-quick-btns">
                {(result ? QUICK_PROMPTS : GENERAL_QUICK_PROMPTS).map((p) => (
                  <button key={p} className="chat-quick-btn" onClick={() => handleChat(p)}>
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="chat-input-area">
            <textarea
              id="chat-input"
              ref={textareaRef}
              className="chat-textarea"
              placeholder={result ? "Ask about valuation, risks, growth…" : "Ask about financial concepts, strategies…"}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={handleChatKeyDown}
              disabled={chatLoading}
              rows={1}
            />
            <button
              id="chat-send-btn"
              className="chat-send-btn"
              onClick={() => handleChat()}
              disabled={chatLoading || !chatInput.trim()}
            >
              ➤
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
