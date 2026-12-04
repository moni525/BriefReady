import React, { useRef, useState } from 'react';

export default function OutputCard({
  id,
  stepNum,
  kicker,
  title,
  value,
  isManuallyEdited,
  onChange,
  onReset,
}) {
  const textareaRef = useRef(null);
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    let ok = false;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(value);
        ok = true;
      } catch {
        ok = false;
      }
    }

    if (!ok && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <article className="studio-card">
      <div className="card-head">
        <div className="card-title-group">
          <span className="card-badge" aria-hidden="true">
            {stepNum}
          </span>
          <div>
            <span className="card-kicker">{kicker}</span>
            <label htmlFor={id} className="card-title">
              {title}
            </label>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-xs"
          onClick={handleCopy}
          aria-label={`Copy ${title}`}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <textarea
        ref={textareaRef}
        id={id}
        className="output-textarea"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck="false"
      />

      <div className="output-footer">
        <span aria-live="polite">
          {copied
            ? `${title} copied to clipboard.`
            : isManuallyEdited
              ? 'Manually edited'
              : 'Synced with findings'}
        </span>
        {isManuallyEdited && (
          <button type="button" className="btn btn-xs" onClick={onReset}>
            Reset
          </button>
        )}
      </div>
    </article>
  );
}
