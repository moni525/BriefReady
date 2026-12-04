import React from 'react';
import { STATUS, FIELD_LABELS } from '../lib/schema.js';

/**
 * Split originalText into non-overlapping segments using verified [start, end) ranges.
 * Renders plain React text nodes and <mark> tags only (never dangerouslySetInnerHTML).
 */
function buildHighlightedSegments(text, findings) {
  if (!text) return [];

  const spans = findings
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
      field: FIELD_LABELS[f.field] || f.field,
    }));

  if (spans.length === 0) {
    return [{ start: 0, end: text.length, text, match: null }];
  }

  const points = new Set([0, text.length]);
  for (const s of spans) {
    points.add(s.start);
    points.add(s.end);
  }
  const sortedPoints = Array.from(points).sort((a, b) => a - b);

  const segments = [];
  for (let i = 0; i < sortedPoints.length - 1; i += 1) {
    const start = sortedPoints[i];
    const end = sortedPoints[i + 1];
    if (end <= start) continue;

    const covering = spans.filter((s) => s.start <= start && s.end >= end);
    let chosen = null;
    if (covering.length > 0) {
      // Prefer Unclear if overlapping so ambiguity is never hidden; otherwise Confirmed
      chosen =
        covering.find((c) => c.status === STATUS.UNCLEAR) || covering[0];
    }

    segments.push({
      start,
      end,
      text: text.slice(start, end),
      match: chosen
        ? {
            status: chosen.status,
            labels: Array.from(
              new Set(covering.map((c) => `${c.status}: ${c.field}`))
            ).join(' | '),
          }
        : null,
    });
  }

  return segments;
}

export default function HighlightedText({ originalText, findings }) {
  const segments = buildHighlightedSegments(originalText, findings);

  return (
    <section className="panel" aria-labelledby="original-heading">
      <div className="panel-header">
        <h2 id="original-heading" className="panel-title">
          Original request
        </h2>
        <div className="legend-row" aria-label="Highlight legend">
          <span className="legend-item badge-confirmed">Confirmed</span>
          <span className="legend-item badge-unclear">Unclear</span>
        </div>
      </div>
      <div className="highlighted-prose" aria-label="Original request with matched phrases highlighted">
        {segments.map((seg) => {
          if (!seg.match) {
            return <React.Fragment key={`${seg.start}-${seg.end}`}>{seg.text}</React.Fragment>;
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
    </section>
  );
}
