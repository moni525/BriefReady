import React, { useMemo, useState } from 'react';
import { STATUS, FIELD_LABELS } from '../lib/schema.js';

const STATUS_DOT = {
  [STATUS.CONFIRMED]: 'dot-confirmed',
  [STATUS.UNCLEAR]: 'dot-unclear',
  [STATUS.MISSING]: 'dot-missing',
};

const STATUS_LABEL_CLASS = {
  [STATUS.CONFIRMED]: 'status-label-confirmed',
  [STATUS.UNCLEAR]: 'status-label-unclear',
  [STATUS.MISSING]: 'status-label-missing',
};

export default function FindingsPanel({
  findings,
  counts,
  onEditFinding,
  onDeleteFinding,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [fieldFilter, setFieldFilter] = useState('all');
  const [editingId, setEditingId] = useState(null);
  const [draftValue, setDraftValue] = useState('');

  const availableFields = useMemo(() => {
    const keys = Array.from(new Set(findings.map((f) => f.field)));
    return keys.map((key) => ({
      key,
      label: FIELD_LABELS[key] || key,
    }));
  }, [findings]);

  const visibleFindings = findings.filter((f) => {
    const statusOk = statusFilter === 'all' || f.status === statusFilter;
    const fieldOk = fieldFilter === 'all' || f.field === fieldFilter;
    return statusOk && fieldOk;
  });

  function startEdit(finding) {
    setEditingId(finding.id);
    if (finding.status === STATUS.MISSING) {
      setDraftValue(finding.question || '');
    } else {
      setDraftValue(finding.quote || '');
    }
  }

  function cancelEdit() {
    setEditingId(null);
    setDraftValue('');
  }

  function saveEdit(finding) {
    onEditFinding(finding.id, draftValue);
    setEditingId(null);
    setDraftValue('');
  }

  return (
    <section className="studio-card" aria-labelledby="findings-heading">
      <div className="card-head">
        <div className="card-title-group">
          <span className="card-badge" aria-hidden="true">
            02
          </span>
          <div>
            <span className="card-kicker">Decision register</span>
            <h3 id="findings-heading" className="card-title">
              Findings <span className="mono" style={{ color: 'var(--text-muted)', fontWeight: 400 }}>{findings.length}</span>
            </h3>
          </div>
        </div>

        <label htmlFor="field-filter-select" className="sr-only">
          Filter findings by field
        </label>
        <select
          id="field-filter-select"
          className="field-select"
          value={fieldFilter}
          onChange={(e) => setFieldFilter(e.target.value)}
        >
          <option value="all">All fields</option>
          {availableFields.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </select>
      </div>

      <p className="finding-subnote" style={{ marginBottom: 10 }}>
        Confirmed = the client said it. Unclear = said, but vague. Missing = not mentioned.
      </p>

      <div className="filter-tabs" role="group" aria-label="Filter findings by status">
        <button
          type="button"
          className="filter-tab"
          aria-pressed={statusFilter === 'all'}
          onClick={() => setStatusFilter('all')}
        >
          All <span className="mono">{findings.length}</span>
        </button>
        <button
          type="button"
          className="filter-tab"
          aria-pressed={statusFilter === STATUS.CONFIRMED}
          onClick={() => setStatusFilter(STATUS.CONFIRMED)}
        >
          <span className="dot dot-confirmed" aria-hidden="true" />
          Confirmed <span className="mono">{counts.confirmed}</span>
        </button>
        <button
          type="button"
          className="filter-tab"
          aria-pressed={statusFilter === STATUS.UNCLEAR}
          onClick={() => setStatusFilter(STATUS.UNCLEAR)}
        >
          <span className="dot dot-unclear" aria-hidden="true" />
          Unclear <span className="mono">{counts.unclear}</span>
        </button>
        <button
          type="button"
          className="filter-tab"
          aria-pressed={statusFilter === STATUS.MISSING}
          onClick={() => setStatusFilter(STATUS.MISSING)}
        >
          <span className="dot dot-missing" aria-hidden="true" />
          Missing <span className="mono">{counts.missing}</span>
        </button>
      </div>

      {visibleFindings.length === 0 ? (
        <p className="finding-quote-bar finding-quote-missing" style={{ marginTop: 12 }}>
          No findings match the current filter.
        </p>
      ) : (
        <ul className="findings-list">
          {visibleFindings.map((finding) => {
            const fieldLabel =
              finding.displayField || FIELD_LABELS[finding.field] || finding.field;
            const isEditing = editingId === finding.id;

            return (
              <li key={finding.id} className="finding-row">
                <div className="finding-top">
                  <div className="finding-meta">
                    <span className={`dot ${STATUS_DOT[finding.status]}`} aria-hidden="true" />
                    <span className={STATUS_LABEL_CLASS[finding.status]}>
                      {finding.status}
                    </span>
                    <span className="slash-sep" aria-hidden="true">
                      /
                    </span>
                    <span className="field-label-text">{fieldLabel}</span>
                    {finding.source === 'ai' && (
                      <span
                        className="source-tag source-tag-ai"
                        title="The quote appears in your text. Check that it supports the finding."
                      >
                        AI-found, quote exists in request
                      </span>
                    )}
                    {finding.edited && <span className="source-tag">Edited</span>}
                  </div>

                  <div className="finding-actions">
                    <button
                      type="button"
                      className="btn btn-xs"
                      onClick={() => startEdit(finding)}
                      aria-label={`Edit ${fieldLabel} finding`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn-danger-ghost"
                      onClick={() => onDeleteFinding(finding.id)}
                      aria-label={`Delete ${fieldLabel} finding`}
                      title="Delete finding"
                    >
                      ×
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="inline-edit-box">
                    <label
                      htmlFor={`edit-input-${finding.id}`}
                      className="sr-only"
                    >
                      Edit text for {fieldLabel}
                    </label>
                    <input
                      id={`edit-input-${finding.id}`}
                      type="text"
                      className="inline-edit-input"
                      value={draftValue}
                      onChange={(e) => setDraftValue(e.target.value)}
                    />
                    <div className="inline-edit-actions">
                      <button
                        type="button"
                        className="btn btn-xs btn-primary"
                        onClick={() => saveEdit(finding)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs"
                        onClick={cancelEdit}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {finding.status === STATUS.MISSING ? (
                      <>
                        <div className="finding-quote-bar finding-quote-missing">
                          Not stated in the request
                        </div>
                        <p className="finding-subnote">
                          {finding.edited && finding.question
                            ? finding.question
                            : 'Not stated in the request'}
                        </p>
                      </>
                    ) : (
                      <>
                        <div className="finding-quote-bar">“{finding.quote}”</div>
                        <p className="finding-subnote">
                          {finding.status === STATUS.UNCLEAR
                            ? finding.reason || 'Needs clarification with the client'
                            : finding.start >= 0
                              ? 'Quote verified in original request'
                              : 'Edited by reviewer (unquoted text)'}
                        </p>
                      </>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="register-footer-note">
        ✎ Fields are editable. Unquoted edits stay unconfirmed in the trace.
      </p>
    </section>
  );
}
