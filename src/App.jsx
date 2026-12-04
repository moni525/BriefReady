import React, { useEffect, useMemo, useState } from 'react';
import { analyseRequest } from './lib/analyse.js';
import { verifyAiFindings, mergeFindings } from './lib/verify.js';
import { generateAllOutputs } from './lib/generators.js';
import { STATUS } from './lib/schema.js';
import HighlightedText from './components/HighlightedText.jsx';
import FindingsPanel from './components/FindingsPanel.jsx';
import OutputCard from './components/OutputCard.jsx';

const EXAMPLE_REQUEST =
  'Hi, we need a modern website for our local bakery customers, quickly. Around 5 pages (Home, Menu, About, Gallery, Contact) with a contact form and WhatsApp integration. Budget is around 25k and we want to launch by 15 Dec. I will send the logo and photos, make it similar to Blue Tokai.';

function getInitialTheme() {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

export default function App() {
  const [theme, setTheme] = useState(getInitialTheme);
  const [inputText, setInputText] = useState('');
  const [reviewedText, setReviewedText] = useState('');
  const [findings, setFindings] = useState([]);
  const [hasReviewed, setHasReviewed] = useState(false);

  const [useAi, setUseAi] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [discardedAiCount, setDiscardedAiCount] = useState(0);
  const [statusMessage, setStatusMessage] = useState(null);

  const [manualOutputs, setManualOutputs] = useState({
    draftBrief: null,
    checklist: null,
    questions: null,
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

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

  async function handleReview() {
    if (!inputText.trim()) {
      setStatusMessage({
        type: 'warning',
        text: 'Please paste a client project request first, or click "Load example" to try one.',
      });
      return;
    }

    const ruleFindings = analyseRequest(inputText);
    setReviewedText(inputText);
    setFindings(ruleFindings);
    setHasReviewed(true);
    setDiscardedAiCount(0);
    setManualOutputs({ draftBrief: null, checklist: null, questions: null });
    setStatusMessage(null);

    if (!useAi) {
      return;
    }

    setIsAiLoading(true);
    try {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: inputText }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(payload.findings)) {
        const reason =
          payload.error || `Service returned status ${response.status}`;
        setStatusMessage({
          type: 'warning',
          text: `AI extraction unavailable (${reason}) — showing rules-based findings only.`,
        });
        return;
      }

      const { verified, discardedCount } = verifyAiFindings(
        payload.findings,
        inputText
      );
      const merged = mergeFindings(ruleFindings, verified);
      setFindings(merged);
      setDiscardedAiCount(discardedCount);

      if (verified.length > 0) {
        setStatusMessage({
          type: 'info',
          text: `AI check added ${verified.length} quote-verified finding${verified.length === 1 ? '' : 's'}.`,
        });
      } else if (discardedCount === 0) {
        setStatusMessage({
          type: 'info',
          text: 'AI check completed with no additional findings beyond the rules engine.',
        });
      }
    } catch {
      setStatusMessage({
        type: 'warning',
        text: 'Could not reach the AI extraction service — showing rules-based findings only.',
      });
    } finally {
      setIsAiLoading(false);
    }
  }

  function handleLoadExample() {
    setInputText(EXAMPLE_REQUEST);
    setStatusMessage(null);
  }

  function handleClear() {
    setInputText('');
    setReviewedText('');
    setFindings([]);
    setHasReviewed(false);
    setDiscardedAiCount(0);
    setStatusMessage(null);
    setManualOutputs({ draftBrief: null, checklist: null, questions: null });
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

  function toggleTheme() {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container header-inner">
          <div className="brand-block">
            <h1 className="brand-title">
              <span className="brand-mark" aria-hidden="true" />
              BriefReady
            </h1>
            <p className="brand-subtitle">
              Separate what the client actually stated from what is unclear or missing.
            </p>
          </div>
          <button
            type="button"
            className="btn"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? 'Dark mode' : 'Light mode'}
          </button>
        </div>
      </header>

      <main className="container main-content">
        <section className="panel" aria-labelledby="input-heading">
          <div className="input-header">
            <label id="input-heading" htmlFor="request-input" className="input-label">
              Client project request
            </label>
            <span className="honesty-note">
              Honesty rule: only exact quotes from this text can be Confirmed.
            </span>
          </div>

          <textarea
            id="request-input"
            className="request-textarea"
            placeholder="Paste one client email, WhatsApp message, or project note here..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />

          <div className="controls-row">
            <div className="button-group">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleReview}
                disabled={isAiLoading}
              >
                {isAiLoading ? 'Reviewing with AI...' : 'Review request'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={handleLoadExample}
                disabled={isAiLoading}
              >
                Load example
              </button>
              <button
                type="button"
                className="btn"
                onClick={handleClear}
                disabled={isAiLoading}
              >
                Clear
              </button>
            </div>

            <div className="ai-optin">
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
                Your request text is sent to an AI service only when checked.
              </p>
            </div>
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
            <section className="panel summary-bar" aria-label="Findings summary">
              <div className="counts-list" aria-live="polite">
                <span className="count-pill badge-confirmed">
                  ✓ {counts.confirmed} confirmed
                </span>
                <span className="count-pill badge-unclear">
                  ? {counts.unclear} unclear
                </span>
                <span className="count-pill badge-missing">
                  — {counts.missing} missing
                </span>
                {discardedAiCount > 0 && (
                  <span className="count-pill badge-missing">
                    {discardedAiCount} AI suggestion{discardedAiCount === 1 ? '' : 's'} discarded (quote not found)
                  </span>
                )}
              </div>
            </section>

            <div className="review-grid">
              <HighlightedText originalText={reviewedText} findings={findings} />
              <FindingsPanel
                findings={findings}
                counts={counts}
                onEditFinding={handleEditFinding}
                onDeleteFinding={handleDeleteFinding}
              />
            </div>

            <section className="outputs-section" aria-labelledby="outputs-heading">
              <div className="outputs-header">
                <h2 id="outputs-heading" className="outputs-title">
                  Editable outputs
                </h2>
                <p className="outputs-subtitle">
                  Edit any finding above to regenerate, or edit these textareas directly before copying.
                </p>
              </div>

              <div className="outputs-grid">
                <OutputCard
                  id="output-brief"
                  title="Draft brief"
                  description="Built strictly from Confirmed quotes. Missing items read To be confirmed."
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
                  title="Deliverables checklist"
                  description="Confirmed scope quoted first, then To be confirmed and Clarify lines."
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
                  title="Questions for the client"
                  description="Prioritized follow-ups quoting vague client wording directly."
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
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <span>
            Rules-based analysis runs in your browser. AI is optional and off by default.
          </span>
          <span>No database, no accounts, no local storage.</span>
        </div>
      </footer>
    </div>
  );
}
