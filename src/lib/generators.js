import {
  BRIEF_FIELDS,
  FIELD_LABELS,
  FIELD_PRIORITY,
  REQUIRED_DECISIONS,
  DEFAULT_MISSING_QUESTIONS,
  STATUS,
} from './schema.js';

function quoteList(quotes) {
  return quotes.map((q) => `"${q}"`).join(', ');
}

/**
 * Generate the Draft Brief built ONLY from Confirmed quoted phrases.
 * Every field with no confirmed phrase reads exactly "To be confirmed".
 */
export function generateDraftBrief(findings, originalText = '') {
  const confirmedByField = new Map();
  const unclearItems = [];

  for (const f of findings) {
    if (f.status === STATUS.CONFIRMED && f.quote && f.quote.trim()) {
      const list = confirmedByField.get(f.field) || [];
      list.push(f.quote.trim());
      confirmedByField.set(f.field, list);
    } else if (f.status === STATUS.UNCLEAR && f.quote && f.quote.trim()) {
      unclearItems.push(f);
    }
  }

  const lines = BRIEF_FIELDS.map(({ key, label }) => {
    const quotes = confirmedByField.get(key);
    if (!quotes || quotes.length === 0) {
      if (key === 'pages/screens') {
        const namedPages = confirmedByField.get('named pages');
        if (namedPages && namedPages.length > 0) {
          return `${label}: To be confirmed (named so far: ${quoteList(namedPages)})`;
        }
      }
      return `${label}: To be confirmed`;
    }
    return `${label}: ${quoteList(quotes)}`;
  });

  if (unclearItems.length > 0) {
    const unclearSummary = unclearItems
      .map((u) => `"${u.quote.trim()}" (${u.displayField || FIELD_LABELS[u.field] || u.field})`)
      .join('; ');
    lines.push('');
    lines.push(`Unclear wording to resolve: ${unclearSummary}`);
  } else {
    lines.push('');
    lines.push('Unclear wording to resolve: None');
  }

  lines.push('');
  lines.push('Original request (verbatim):');
  lines.push(`"""\n${originalText}\n"""`);

  return lines.join('\n');
}

/**
 * Generate the Deliverables Checklist with "[ ]" lines:
 * 1) Confirmed deliverables, scope, and features quoted (plus other confirmed details)
 * 2) "To be confirmed" lines for missing required items
 * 3) "Clarify" lines for vague/unclear terms
 */
export function generateChecklist(findings) {
  const confirmed = findings.filter(
    (f) => f.status === STATUS.CONFIRMED && f.quote && f.quote.trim()
  );
  const missing = findings.filter((f) => f.status === STATUS.MISSING);
  const unclear = findings.filter(
    (f) => f.status === STATUS.UNCLEAR && f.quote && f.quote.trim()
  );

  // Order confirmed items: deliverable, pages/screens, features first, then remaining fields
  const confirmedRank = {
    deliverable: 1,
    'pages/screens': 2,
    'named pages': 2,
    features: 3,
    platform: 4,
    timeline: 5,
    budget: 6,
    'content owner': 7,
    'definition of done': 8,
    audience: 9,
    'design direction': 10,
    'hosting/domain': 11,
    revisions: 12,
    constraints: 13,
    responsibilities: 14,
  };

  const sortedConfirmed = [...confirmed].sort(
    (a, b) => (confirmedRank[a.field] || 99) - (confirmedRank[b.field] || 99)
  );

  const lines = [];

  for (const item of sortedConfirmed) {
    const label = FIELD_LABELS[item.field] || item.field;
    lines.push(`[ ] ${label}: "${item.quote.trim()}"`);
  }

  // Missing required items (respecting current findings list; also check required fields with no Missing/Confirmed/Unclear? Keep strictly driven by findings so deleting a finding updates checklist!)
  const sortedMissing = [...missing].sort(
    (a, b) => (FIELD_PRIORITY[a.field] || 99) - (FIELD_PRIORITY[b.field] || 99)
  );

  for (const item of sortedMissing) {
    const label = FIELD_LABELS[item.field] || item.field;
    lines.push(`[ ] To be confirmed: ${label}`);
  }

  const sortedUnclear = [...unclear].sort(
    (a, b) => (FIELD_PRIORITY[a.field] || 99) - (FIELD_PRIORITY[b.field] || 99)
  );

  for (const item of sortedUnclear) {
    const label = item.displayField || FIELD_LABELS[item.field] || item.field;
    const reasonText = item.reason ? ` — ${item.reason}` : '';
    lines.push(`[ ] Clarify: "${item.quote.trim()}" (${label})${reasonText}`);
  }

  if (lines.length === 0) {
    return '[ ] No checklist items yet. Run a review or add findings.';
  }

  return lines.join('\n');
}

/**
 * Generate short, numbered Questions for the Client ordered by priority:
 * 1: deadline, scope (deliverable, pages/screens, features), content, budget, definition of done
 * 2: platform, audience, hosting
 * 3: design, revisions
 */
export function generateClientQuestions(findings) {
  const candidates = [];

  for (const item of findings) {
    if (item.status === STATUS.UNCLEAR && item.quote && item.quote.trim()) {
      const qText =
        item.question && item.question.includes(item.quote.trim())
          ? item.question.trim()
          : `You mentioned "${item.quote.trim()}" — could you clarify what specific requirement this means for ${FIELD_LABELS[item.field] || item.field}?`;
      candidates.push({
        field: item.field,
        priority: FIELD_PRIORITY[item.field] || 99,
        kindRank: 0, // Unclear (has specific client quote) before generic Missing
        text: qText,
      });
    } else if (item.status === STATUS.MISSING) {
      const qText =
        (item.question && item.question.trim()) ||
        DEFAULT_MISSING_QUESTIONS[item.field] ||
        `Could you share details for ${FIELD_LABELS[item.field] || item.field}?`;
      candidates.push({
        field: item.field,
        priority: FIELD_PRIORITY[item.field] || 99,
        kindRank: 1,
        text: qText,
      });
    }
  }

  candidates.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.kindRank !== b.kindRank) return a.kindRank - b.kindRank;
    return 0;
  });

  // Deduplicate identical question strings
  const seen = new Set();
  const uniqueQuestions = [];
  for (const c of candidates) {
    const key = c.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueQuestions.push(c.text);
  }

  if (uniqueQuestions.length === 0) {
    return 'No open questions — all 12 required decisions have confirmed details.';
  }

  return uniqueQuestions.map((q, idx) => `${idx + 1}. ${q}`).join('\n');
}

export function generateAllOutputs(findings, originalText) {
  return {
    draftBrief: generateDraftBrief(findings, originalText),
    checklist: generateChecklist(findings),
    questions: generateClientQuestions(findings),
  };
}

/**
 * Combine Draft brief, Deliverables checklist, and Questions for the client
 * under clear Markdown headings for "Copy all" and "Download .md".
 */
export function buildCombinedBriefMarkdown({ draftBrief, checklist, questions }) {
  return [
    '# Project Brief (BriefReady)',
    '',
    '## Draft Brief',
    draftBrief || '',
    '',
    '## Deliverables Checklist',
    checklist || '',
    '',
    '## Questions for the Client',
    questions || '',
  ].join('\n');
}
