import React from 'react';
import { STATUS, FIELD_LABELS } from '../lib/schema.js';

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
      rawField: f.field,
      field: f.displayField || FIELD_LABELS[f.field] || f.field,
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
      // If a confirmed Named pages span also carries the synthetic Pages/screens (total) unclear marker,
      // highlight the named page as Confirmed in the trace while keeping both labels in the tooltip.
      const onlyNamedPageShadow =
        covering.some((c) => c.status === STATUS.CONFIRMED && c.rawField === 'named pages') &&
        covering.every(
          (c) =>
            (c.status === STATUS.CONFIRMED && c.rawField === 'named pages') ||
            (c.status === STATUS.UNCLEAR && c.field === 'Pages/screens (total)')
        );
      if (onlyNamedPageShadow) {
        chosen = covering.find((c) => c.status === STATUS.CONFIRMED);
      } else {
        chosen =
          covering.find((c) => c.status === STATUS.UNCLEAR) || covering[0];
      }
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
