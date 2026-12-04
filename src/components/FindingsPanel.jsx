import React, { useState } from 'react';
import { STATUS, FIELD_LABELS } from '../lib/schema.js';

const STATUS_PREFIX = {
  [STATUS.CONFIRMED]: '✓ Confirmed',
  [STATUS.UNCLEAR]: '? Unclear',
  [STATUS.MISSING]: '— Missing',
};

const STATUS_CLASS = {
  [STATUS.CONFIRMED]: 'badge-confirmed',
  [STATUS.UNCLEAR]: 'badge-unclear',
  [STATUS.MISSING]: 'badge-missing',
};

export default function FindingsPanel({
  findings,
  counts,
  onEditFinding,
  onDeleteFinding,
}) {
  const [filter, setFilter] = useState('all');
  const [editingId, setEditingId] = useState(null);
  const [draftValue, setDraftValue] = useState('');

  const visibleFindings =
    filter === 'all'
      ? findings
      : findings.filter((f) => f.status === filter);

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
    <section className="panel" aria-labelledby="findings-heading">
      <div className="panel-header">
        <h2 id="findings-heading" className="panel-title">
          Findings
        </h2>
        <div className="filter-tabs" role="group" aria-label="Filter findings by status">
          <button
            type="button"
            className="filter-tab"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            All ({findings.length})
          </button>
          <button
            type="button"
            className="filter-tab"
            aria-pressed={filter === STATUS.CONFIRMED}
            onClick={() => setFilter(STATUS.CONFIRMED)}
          >
            Confirmed ({counts.confirmed})
          </button>
          <button
            type="button"
            className="filter-tab"
            aria-pressed={filter === STATUS.UNCLEAR}
            onClick={() => setFilter(STATUS.UNCLEAR)}
          >
            Unclear ({counts.unclear})
          </button>
          <button
            type="button"
            className="filter-tab"
            aria-pressed={filter === STATUS.MISSING}
            onClick={() => setFilter(STATUS.MISSING)}
          >
            Missing ({counts.missing})
          </button>
        </div>
      </div>

      {visibleFindings.length === 0 ? (
        <p className="finding-missing-text">No findings in this category.</p>
      ) : (
        <ul className="findings-list">
          {visibleFindings.map((finding) => {
            const fieldLabel = FIELD_LABELS[finding.field] || finding.field;
            const isEditing = editingId === finding.id;

            return (
              <li key={finding.id} className="finding-card">
                <div className="finding-top">
                  <div className="finding-meta">
                    <span className={`status-tag ${STATUS_CLASS[finding.status]}`}>
                      {STATUS_PREFIX[finding.status]}
                    </span>
                    <span className="field-name">{fieldLabel}</span>
                    {finding.source === 'ai' && (
                      <span className="source-tag badge-ai">
                        AI-found, quote verified
                      </span>
                    )}
                    {finding.edited && (
                      <span className="source-tag">Edited</span>
                    )}
                  </div>
                  <div className="finding-actions">
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => startEdit(finding)}
                      aria-label={`Edit ${fieldLabel} finding`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => onDeleteFinding(finding.id)}
                      aria-label={`Delete ${fieldLabel} finding`}
                    >
                      Delete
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
                        className="btn btn-sm btn-primary"
                        onClick={() => saveEdit(finding)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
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
                        <p className="finding-missing-text">
                          Not stated in the request
                        </p>
                        {finding.edited && finding.question && (
                          <p className="finding-reason">{finding.question}</p>
                        )}
                      </>
                    ) : (
                      <blockquote className="finding-quote">
                        “{finding.quote}”
                      </blockquote>
                    )}
                    {finding.status === STATUS.UNCLEAR && finding.reason && (
                      <p className="finding-reason">{finding.reason}</p>
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
