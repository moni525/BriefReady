import React, { useEffect, useMemo, useRef, useState } from 'react';
import { analyseRequest, validateRequestInput } from './lib/analyse.js';
import {
  verifyAiFindings,
  mergeFindingsWithStats,
  formatAiOutcomeMessage,
} from './lib/verify.js';
import {
  generateAllOutputs,
  buildCombinedBriefMarkdown,
} from './lib/generators.js';
import { EXAMPLE_REQUESTS, getExampleById } from './lib/examples.js';
import { MAX_REQUEST_CHARS, STATUS } from './lib/schema.js';
import HighlightedText from './components/HighlightedText.jsx';
import FindingsPanel from './components/FindingsPanel.jsx';
import OutputCard from './components/OutputCard.jsx';

function formatPad(n) {
  return String(n).padStart(2, '0');
}

export default function App() {
  const [theme, setTheme] = useState('dark');
  const [inputText, setInputText] = useState('');
  const [selectedExample, setSelectedExample] = useState('');
  const [reviewedText, setReviewedText] = useState('');
  const [findings, setFindings] = useState([]);
  const [hasReviewed, setHasReviewed] = useState(false);

  const [useAi, setUseAi] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [discardedAiCount, setDiscardedAiCount] = useState(0);
  const [duplicateAiCount, setDuplicateAiCount] = useState(0);
  const [statusMessage, setStatusMessage] = useState(null);
  const [copiedAll, setCopiedAll] = useState(false);

  const [manualOutputs, setManualOutputs] = useState({
    draftBrief: null,
    checklist: null,
    questions: null,
  });

  const textareaRef = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Keyboard shortcut: press N when not inside an input/textarea to start a new review
  useEffect(() => {
    function onKeyDown(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        handleClear();
        textareaRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const counts = useMemo(() => {
    let confirmed = 0;
    let unclear = 0;
    let missing = 0;
    for (const f of findings) {
      if (f.status === STATUS.CONFIRMED) confirmed += 1;
      else if (f.status === STATUS.UNCLEAR) unclear += 1;
      else if (f.status === STATUS.MISSING) missing += 1;
    }
    return { confirmed, unclear, missing };
  }, [findings]);

  const generatedOutputs = useMemo(() => {
    if (!hasReviewed) {
      return { draftBrief: '', checklist: '', questions: '' };
    }
    return generateAllOutputs(findings, reviewedText);
  }, [hasReviewed, findings, reviewedText]);

  const displayedOutputs = {
    draftBrief:
      manualOutputs.draftBrief !== null
        ? manualOutputs.draftBrief
        : generatedOutputs.draftBrief,
    checklist:
      manualOutputs.checklist !== null
        ? manualOutputs.checklist
        : generatedOutputs.checklist,
    questions:
      manualOutputs.questions !== null
        ? manualOutputs.questions
        : generatedOutputs.questions,
  };

  async function runReview(textToReview) {
    const validation = validateRequestInput(textToReview);
    if (!validation.ok) {
      setStatusMessage({
        type: 'warning',
        text: validation.error,
      });
      return;
    }

    const ruleFindings = analyseRequest(textToReview);
    setReviewedText(textToReview);
    setFindings(ruleFindings);
    setHasReviewed(true);
    setDiscardedAiCount(0);
    setDuplicateAiCount(0);
    setManualOutputs({ draftBrief: null, checklist: null, questions: null });
    setStatusMessage(null);

    if (!useAi) {
      return;
    }

    setIsAiLoading(true);
    setStatusMessage({
      type: 'info',
      text: 'Checking request with AI while keeping rules-based findings ready...',
    });
    try {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToReview }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(payload.findings)) {
        setStatusMessage(
          formatAiOutcomeMessage({
            ok: false,
            status: response.status,
            error: payload.error || `Service returned status ${response.status}`,
          })
        );
        return;
      }

      const { verified, discardedCount } = verifyAiFindings(
        payload.findings,
        textToReview
      );
      const {
        findings: merged,
        duplicateCount,
        acceptedCount,
      } = mergeFindingsWithStats(ruleFindings, verified);
      setFindings(merged);
      setDiscardedAiCount(discardedCount);
      setDuplicateAiCount(duplicateCount);

      setStatusMessage(
        formatAiOutcomeMessage({
          ok: true,
          status: response.status,
          acceptedCount,
          discardedCount,
          duplicateCount,
        })
      );
    } catch (err) {
      setStatusMessage(
        formatAiOutcomeMessage({
          ok: false,
          timedOut: Boolean(err && err.name === 'AbortError'),
          error: 'Could not reach the AI extraction service',
        })
      );
    } finally {
      setIsAiLoading(false);
    }
  }

  function handleReview() {
    return runReview(inputText);
  }

  function handleSelectExample(e) {
    const id = e.target.value;
    setSelectedExample(id);
    const example = getExampleById(id);
    if (!example) return;
    setInputText(example.text);
    runReview(example.text);
  }

  function handleClear() {
    setInputText('');
    setSelectedExample('');
    setReviewedText('');
    setFindings([]);
    setHasReviewed(false);
    setDiscardedAiCount(0);
    setDuplicateAiCount(0);
    setStatusMessage(null);
    setManualOutputs({ draftBrief: null, checklist: null, questions: null });
  }

  function handleNewReview() {
    handleClear();
    textareaRef.current?.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleEditFinding(id, newValue) {
    const trimmed = newValue.trim();
    if (!trimmed) return;

    setFindings((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;

        if (item.status === STATUS.MISSING) {
          return {
            ...item,
            question: trimmed,
            edited: true,
          };
        }

        const exactIdx = reviewedText.indexOf(trimmed);
        const ciIdx =
          exactIdx !== -1
            ? exactIdx
            : reviewedText.toLowerCase().indexOf(trimmed.toLowerCase());

        if (ciIdx !== -1) {
          const slice = reviewedText.slice(ciIdx, ciIdx + trimmed.length);
          return {
            ...item,
            quote: slice,
            start: ciIdx,
            end: ciIdx + trimmed.length,
            edited: true,
          };
        }

        return {
          ...item,
          quote: trimmed,
          start: -1,
          end: -1,
          edited: true,
        };
      })
    );

    setManualOutputs({ draftBrief: null, checklist: null, questions: null });
  }

  function handleDeleteFinding(id) {
    setFindings((prev) => prev.filter((item) => item.id !== id));
    setManualOutputs({ draftBrief: null, checklist: null, questions: null });
  }

  async function handleCopyAll() {
    const combined = buildCombinedBriefMarkdown(displayedOutputs);
    let ok = false;

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(combined);
        ok = true;
      } catch {
        ok = false;
      }
    }

    if (!ok) {
      const temp = document.createElement('textarea');
      temp.value = combined;
      temp.setAttribute('readonly', '');
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      } finally {
        document.body.removeChild(temp);
      }
    }

    if (ok) {
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2000);
    }
  }

  function handleDownloadMarkdown() {
    const combined = buildCombinedBriefMarkdown(displayedOutputs);
    const blob = new Blob([combined], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'brief.md';
    document.body.appendChild(link);
    try {
      link.click();
    } finally {
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 100);
    }
  }

  function toggleTheme() {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }

  return (
    <div className="workspace-shell">
      <aside className="sidebar" aria-label="Workspace navigation and method">
        <div className="sidebar-top">
          <div className="brand-row">
            <a href="#top" className="brand-lockup">
              <span className="brand-icon" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span className="brand-name">briefready</span>
            </a>
          </div>

          <div className="sidebar-section">
            <span className="sidebar-label">Workspace</span>
            <button
              type="button"
              className="new-review-btn"
              onClick={handleNewReview}
            >
              <span>+ New review</span>
              <span className="shortcut-key" aria-hidden="true">
                N
              </span>
            </button>
          </div>

          <div className="sidebar-section">
            <span className="sidebar-label">The method</span>
            <div className="method-list">
              <div className="method-item">
                <div className="method-title">
                  <span className="method-num">01</span>
                  <span>Evidence first</span>
                </div>
                <p className="method-desc">
                  Every confirmed item quotes the client&apos;s exact words.
                </p>
              </div>
              <div className="method-item">
                <div className="method-title">
                  <span className="method-num">02</span>
                  <span>Gaps stay visible</span>
                </div>
                <p className="method-desc">
                  Missing details never get filled in by guesswork.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="sidebar-footer">
          <div className="status-dot-row">
            <span className="dot dot-confirmed" aria-hidden="true" />
            <span>Browser-based review</span>
          </div>
          <p className="sidebar-footer-note">
            Rules-based analysis runs in your browser. AI is optional and off by default.
          </p>
        </div>
      </aside>

      <div className="main-column" id="top">
        <header className="topbar">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <span>Workspace</span>
            <span aria-hidden="true">›</span>
            <strong>New review</strong>
          </nav>

          <div className="topbar-controls">
            <div className="mode-pill">
              <span className="dot dot-confirmed" aria-hidden="true" />
              <span>{useAi ? 'AI opt-in / verified' : 'Rules only / local'}</span>
            </div>
            <button
              type="button"
              className="theme-btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              <span aria-hidden="true">{theme === 'dark' ? '◐' : '◑'}</span>
              <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
            </button>
          </div>
        </header>

        <main className="workspace-content">
          <section className="hero-grid" aria-labelledby="hero-heading">
            <div>
              <span className="eyebrow">Project intake · 01 – 03</span>
              <h1 id="hero-heading" className="hero-title">
                Turn vague asks into
                <span className="hero-title-accent">clear briefs</span>
              </h1>
              <p className="hero-subtitle">
                Keep what the client said. Surface what they left out. Nothing becomes a fact without a quote.
              </p>

              <div className="stepper" aria-label="Workflow steps">
                <span className="step-item is-active">
                  <span className="step-num">01</span>
                  <span>Paste request</span>
                </span>
                <span className="step-divider" aria-hidden="true" />
                <span className={`step-item ${hasReviewed ? 'is-active' : ''}`}>
                  <span className="step-num">02</span>
                  <span>Inspect evidence</span>
                </span>
                <span className="step-divider" aria-hidden="true" />
                <span className={`step-item ${hasReviewed ? 'is-active' : ''}`}>
                  <span className="step-num">03</span>
                  <span>Build your brief</span>
                </span>
              </div>
            </div>

            <div className="quote-orbit" aria-hidden="true">
              <svg width="132" height="100" viewBox="0 0 132 100" fill="none">
                <ellipse
                  cx="66"
                  cy="50"
                  rx="56"
                  ry="22"
                  transform="rotate(-18 66 50)"
                  stroke="currentColor"
                  strokeOpacity="0.18"
                />
                <ellipse
                  cx="66"
                  cy="50"
                  rx="56"
                  ry="22"
                  transform="rotate(24 66 50)"
                  stroke="currentColor"
                  strokeOpacity="0.14"
                />
                <circle
                  cx="66"
                  cy="50"
                  r="18"
                  fill="var(--surface)"
                  stroke="var(--accent)"
                  strokeOpacity="0.45"
                />
                <text
                  x="66"
                  y="56"
                  textAnchor="middle"
                  fill="var(--accent)"
                  fontSize="18"
                  fontWeight="700"
                >
                  “ ”
                </text>
              </svg>
              <span className="orbit-caption">Quote trace / on</span>
            </div>
          </section>

          <section className="studio-card" aria-labelledby="source-heading">
            <div className="card-head">
              <div className="card-title-group">
                <span className="card-badge" aria-hidden="true">
                  A
                </span>
                <div>
                  <span className="card-kicker">Source material</span>
                  <label id="source-heading" htmlFor="request-input" className="card-title">
                    The original request
                  </label>
                </div>
              </div>

              <div className="card-actions-inline">
                <label htmlFor="example-select" className="sr-only">
                  Load example request
                </label>
                <select
                  id="example-select"
                  className="field-select"
                  value={selectedExample}
                  onChange={handleSelectExample}
                  disabled={isAiLoading}
                  aria-label="Load example"
                >
                  <option value="">Load example...</option>
                  {EXAMPLE_REQUESTS.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="ghost-action"
                  onClick={handleClear}
                  disabled={isAiLoading}
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="editor-frame">
              <span className="editor-gutter" aria-hidden="true">
                01
              </span>
              <textarea
                ref={textareaRef}
                id="request-input"
                className="request-textarea"
                placeholder="Paste one client email, WhatsApp message, or project note here..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
              />
              <span className="char-counter" aria-live="off">
                {inputText.length} CHARS
                {inputText.length > MAX_REQUEST_CHARS
                  ? ` (over ${MAX_REQUEST_CHARS.toLocaleString()} limit)`
                  : ''}
              </span>
            </div>

            <div className="intake-footer">
              <div className="ai-optin-block">
                <label className="checkbox-label" htmlFor="use-ai-checkbox">
                  <input
                    id="use-ai-checkbox"
                    type="checkbox"
                    checked={useAi}
                    onChange={(e) => setUseAi(e.target.checked)}
                  />
                  Use AI to find more
                </label>
                <p className="privacy-hint">
                  Your request text is sent to an AI service only when checked · Rules-based review runs locally.
                </p>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={handleReview}
                disabled={isAiLoading}
                aria-busy={isAiLoading}
              >
                {isAiLoading ? 'Reviewing with AI...' : 'Review request ↗'}
              </button>
            </div>

            <div aria-live="polite">
              {statusMessage && (
                <div
                  className={`status-banner ${
                    statusMessage.type === 'warning'
                      ? 'status-banner-warning'
                      : 'status-banner-info'
                  }`}
                  role="status"
                >
                  {statusMessage.text}
                </div>
              )}
            </div>
          </section>

          {hasReviewed && (
            <>
              <section className="section-block" aria-labelledby="evidence-heading">
                <div className="section-header-row">
                  <div>
                    <span className="eyebrow">Evidence map · 02 – 03</span>
                    <h2 id="evidence-heading" className="section-heading">
                      What the request actually says
                    </h2>
                  </div>

                  <div className="metric-strip" aria-live="polite">
                    <div className="metric-item">
                      <span className="metric-value metric-confirmed">
                        {formatPad(counts.confirmed)}
                      </span>
                      <span>Confirmed</span>
                    </div>
                    <div className="metric-item">
                      <span className="metric-value metric-unclear">
                        {formatPad(counts.unclear)}
                      </span>
                      <span>Unclear</span>
                    </div>
                    <div className="metric-item">
                      <span className="metric-value metric-missing">
                        {formatPad(counts.missing)}
                      </span>
                      <span>Missing</span>
                    </div>
                    {discardedAiCount > 0 && (
                      <span className="discarded-pill">
                        {discardedAiCount} AI suggestion{discardedAiCount === 1 ? '' : 's'} discarded (quote not found)
                      </span>
                    )}
                    {duplicateAiCount > 0 && (
                      <span className="discarded-pill">
                        {duplicateAiCount} AI duplicate{duplicateAiCount === 1 ? '' : 's'} dropped
                      </span>
                    )}
                  </div>
                </div>

                <div className="evidence-grid">
                  <HighlightedText
                    originalText={reviewedText}
                    findings={findings}
                  />
                  <FindingsPanel
                    findings={findings}
                    counts={counts}
                    onEditFinding={handleEditFinding}
                    onDeleteFinding={handleDeleteFinding}
                  />
                </div>
              </section>

              <section className="section-block" aria-labelledby="outputs-heading">
                <div className="section-header-row">
                  <div>
                    <span className="eyebrow">Brief assembly · 03 – 03</span>
                    <h2 id="outputs-heading" className="section-heading">
                      Ready for a client conversation
                    </h2>
                  </div>
                  <div className="card-actions-inline">
                    <span className="status-dot-row" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      <span className="dot dot-accent" aria-hidden="true" />
                      Editable outputs
                    </span>
                    <button
                      type="button"
                      className="btn btn-xs"
                      onClick={handleCopyAll}
                    >
                      {copiedAll ? 'Copied all' : 'Copy all'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-xs"
                      onClick={handleDownloadMarkdown}
                    >
                      Download .md
                    </button>
                    <span className="sr-only" aria-live="polite">
                      {copiedAll ? 'Brief, checklist, and questions copied to clipboard.' : ''}
                    </span>
                  </div>
                </div>

                <div className="outputs-grid">
                  <OutputCard
                    id="output-brief"
                    stepNum="01"
                    kicker="Scope baseline"
                    title="Draft brief"
                    value={displayedOutputs.draftBrief}
                    isManuallyEdited={manualOutputs.draftBrief !== null}
                    onChange={(val) =>
                      setManualOutputs((prev) => ({ ...prev, draftBrief: val }))
                    }
                    onReset={() =>
                      setManualOutputs((prev) => ({ ...prev, draftBrief: null }))
                    }
                  />

                  <OutputCard
                    id="output-checklist"
                    stepNum="02"
                    kicker="Work to confirm"
                    title="Deliverables checklist"
                    value={displayedOutputs.checklist}
                    isManuallyEdited={manualOutputs.checklist !== null}
                    onChange={(val) =>
                      setManualOutputs((prev) => ({ ...prev, checklist: val }))
                    }
                    onReset={() =>
                      setManualOutputs((prev) => ({ ...prev, checklist: null }))
                    }
                  />

                  <OutputCard
                    id="output-questions"
                    stepNum="03"
                    kicker="Next conversation"
                    title="Questions for the client"
                    value={displayedOutputs.questions}
                    isManuallyEdited={manualOutputs.questions !== null}
                    onChange={(val) =>
                      setManualOutputs((prev) => ({ ...prev, questions: val }))
                    }
                    onReset={() =>
                      setManualOutputs((prev) => ({ ...prev, questions: null }))
                    }
                  />
                </div>
              </section>
            </>
          )}

          <footer className="bottom-footer">
            <span className="status-dot-row" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              <span className="dot dot-confirmed" aria-hidden="true" />
              Evidence stays attached
            </span>
            <span>
              Rules-based analysis runs in your browser. AI is optional and off by default.
            </span>
            <button
              type="button"
              className="ghost-action"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            >
              Back to top ↑
            </button>
          </footer>
        </main>
      </div>
    </div>
  );
}
