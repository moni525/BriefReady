import React from 'react';
import { STATUS, FIELD_LABELS } from '../lib/schema.js';

export function buildHighlightedSegments(text, findings) {
  if (!text) return [];

  const rawSpans = findings
    .filter(
      (f) =>
        (f.status === STATUS.CONFIRMED || f.status === STATUS.UNCLEAR) &&
        typeof f.start === 'number' &&
        typeof f.end === 'number' &&
        f.start >= 0 &&
        f.end > f.start &&
        f.end <= text.length
    )
    .map((f) => ({
      start: f.start,
      end: f.end,
      status: f.status,
      source: f.source || 'rules',
      rawField: f.field,
      field: f.displayField || FIELD_LABELS[f.field] || f.field,
    }));

  if (rawSpans.length === 0) {
    return [{ start: 0, end: text.length, text, match: null }];
  }

  // Prefer the shortest quote when spans overlap, and rules before AI on equal length;
  // do not stack overlapping marks in the rendered prose.
  const ordered = [...rawSpans].sort((a, b) => {
    const lenDiff = a.end - a.start - (b.end - b.start);
    if (lenDiff !== 0) return lenDiff;
    if (a.rawField === 'named pages' && b.field === 'Pages/screens (total)') return -1;
    if (b.rawField === 'named pages' && a.field === 'Pages/screens (total)') return 1;
    if (a.source !== b.source) return a.source === 'rules' ? -1 : 1;
    return a.start - b.start;
  });

  const chosen = [];
  for (const span of ordered) {
    const overlapsExisting = chosen.some(
      (c) => span.start < c.end && span.end > c.start
    );
    if (!overlapsExisting) {
      const overlappingLabels = rawSpans
        .filter((s) => s.start < span.end && s.end > span.start)
        .map((s) => `${s.status}: ${s.field}`);
      chosen.push({
        ...span,
        labels: Array.from(new Set(overlappingLabels)).join(' | '),
      });
    }
  }

  chosen.sort((a, b) => a.start - b.start);

  const segments = [];
  let cursor = 0;
  for (const span of chosen) {
    if (span.start > cursor) {
      segments.push({
        start: cursor,
        end: span.start,
        text: text.slice(cursor, span.start),
        match: null,
      });
    }
    segments.push({
      start: span.start,
      end: span.end,
      text: text.slice(span.start, span.end),
      match: {
        status: span.status,
        labels: span.labels,
      },
    });
    cursor = span.end;
  }

  if (cursor < text.length) {
    segments.push({
      start: cursor,
      end: text.length,
      text: text.slice(cursor),
      match: null,
    });
  }

  return segments;
}

export default function HighlightedText({ originalText, findings }) {
  const segments = buildHighlightedSegments(originalText, findings);

  return (
    <section className="studio-card" aria-labelledby="original-heading">
      <div className="card-head">
        <div className="card-title-group">
          <span className="card-badge" aria-hidden="true">
            01
          </span>
          <div>
            <span className="card-kicker">Verbatim source</span>
            <h3 id="original-heading" className="card-title">
              Request trace
            </h3>
          </div>
        </div>
        <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          01 / 01
        </span>
      </div>

      <div
        className="trace-prose"
        aria-label="Original request with matched phrases highlighted"
      >
        {segments.map((seg) => {
          if (!seg.match) {
            return (
              <React.Fragment key={`${seg.start}-${seg.end}`}>
                {seg.text}
              </React.Fragment>
            );
          }
          const cls =
            seg.match.status === STATUS.CONFIRMED
              ? 'hl-mark hl-confirmed'
              : 'hl-mark hl-unclear';
          return (
            <mark
              key={`${seg.start}-${seg.end}`}
              className={cls}
              title={seg.match.labels}
            >
              {seg.text}
            </mark>
          );
        })}
      </div>

      <div className="trace-legend" aria-label="Highlight legend">
        <span className="legend-chip">
          <span className="dot dot-confirmed" aria-hidden="true" />
          Confirmed phrase
        </span>
        <span className="legend-chip">
          <span className="dot dot-unclear" aria-hidden="true" />
          Unclear / needs decision
        </span>
      </div>

      <div className="trace-callout">
        ↳ Every highlight maps directly to a quoted finding in the register.
      </div>
    </section>
  );
}
