import React, { useRef, useState } from 'react';

export default function OutputCard({
  id,
  title,
  description,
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
    <article className="panel">
      <div className="output-card-header">
        <label htmlFor={id} className="output-card-title">
          {title}
        </label>
        <button
          type="button"
          className="btn btn-sm"
          onClick={handleCopy}
          aria-label={`Copy ${title}`}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <p className="output-card-desc">{description}</p>
      <textarea
        ref={textareaRef}
        id={id}
        className="output-textarea"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck="false"
      />
      <div className="output-card-footer">
        <span aria-live="polite">
          {copied
            ? `${title} copied to clipboard.`
            : isManuallyEdited
              ? 'Manually edited'
              : 'Synced with findings'}
        </span>
        {isManuallyEdited && (
          <button type="button" className="btn btn-sm" onClick={onReset}>
            Reset
          </button>
        )}
      </div>
    </article>
  );
}
