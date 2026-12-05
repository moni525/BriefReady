import { ALLOWED_FIELDS, STATUS, REQUIRED_DECISIONS, DEFAULT_MISSING_QUESTIONS } from './schema.js';
import { dedupeFindings } from './analyse.js';

const FIELD_ALIASES = {
  deliverable: 'deliverable',
  deliverables: 'deliverable',
  'pages/screens': 'pages/screens',
  'pages/screens (total)': 'pages/screens',
  'named pages': 'named pages',
  pages: 'pages/screens',
  screens: 'pages/screens',
  features: 'features',
  feature: 'features',
  platform: 'platform',
  'technology/platform': 'platform',
  technology: 'platform',
  tech: 'platform',
  timeline: 'timeline',
  deadline: 'timeline',
  budget: 'budget',
  'content owner': 'content owner',
  'content and assets': 'content owner',
  'content and assets (who provides)': 'content owner',
  content: 'content owner',
  'definition of done': 'definition of done',
  dod: 'definition of done',
  audience: 'audience',
  'target audience': 'audience',
  'design direction': 'design direction',
  design: 'design direction',
  'hosting/domain': 'hosting/domain',
  hosting: 'hosting/domain',
  domain: 'hosting/domain',
  revisions: 'revisions',
  constraints: 'constraints',
  responsibilities: 'responsibilities',
  general: 'general',
};

export const MAX_AI_QUOTE_LENGTH = 80;

function spansMultipleClauses(quote) {
  if (/[;\n]/.test(quote)) return true;
  if (/[.!?]\s+\S/.test(quote)) return true;
  if (/\b(?:and|but|so|then|while|because)\s+(?:I|we|you|they)\s+/i.test(quote)) {
    return true;
  }
  return false;
}

const VAGUE_TERM_IN_QUOTE_RE =
  /\b(?:clean|modern|minimal|minimalist|sleek|professional|nice|beautiful|attractive|easy(?:\s+to\s+use)?|simple|user-friendly|intuitive|fast|quickly|asap|soon|urgent|urgently|about|around|roughly|approximately|a\s+few|some|several|many)\b|\betc\.?(?=\s|$|[.,;!?])/i;

const LEADING_VAGUE_MODIFIER_RE =
  /^(?:clean|modern|minimal|minimalist|sleek|professional|nice|beautiful|attractive|simple|fast)\s+/i;

const AI_CONFIRMED_ALWAYS_FIELDS = new Set([
  'deliverable',
  'features',
  'platform',
  'content owner',
  'constraints',
  'responsibilities',
  'audience',
  'hosting/domain',
]);

function isFeatureOrNamedPageList(quote) {
  const hasExplicitCount =
    /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|single)\s*[-–]?\s*(?:pages?|screens?|views?|tabs?)\b/i.test(
      quote
    );
  if (hasExplicitCount) return false;
  return (
    /,/.test(quote) ||
    /\band\b/i.test(quote) ||
    /\b(?:form|menu|gallery|blog|dashboard|cart|checkout|login|home|about|contact|services|pricing|faq)\b/i.test(
      quote
    )
  );
}

function hasExplicitEvidenceForRestrictedField(field, quote) {
  if (field === 'pages/screens') {
    if (isFeatureOrNamedPageList(quote)) return false;
    return /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|single)\s*[-–]?\s*(?:pages?|screens?|views?|tabs?)\b/i.test(
      quote
    );
  }
  if (field === 'timeline') {
    const hasApproximate =
      /\b(?:about|around|roughly|approximately|maybe|soon|asap|quickly|urgent|urgently|jaldi)\b/i.test(
        quote
      );
    if (hasApproximate) return false;
    return (
      /\b(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/i.test(
        quote
      ) ||
      /\b(?:within|in|by)\s+(?:\d+|one|two|three|four|six)\s+(?:days?|weeks?|months?)\b/i.test(
        quote
      ) ||
      /\bby\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i.test(
        quote
      )
    );
  }
  if (field === 'budget') {
    return /(?:₹|\$|\€|\£|Rs\.?|INR|USD)\s*\d|\b\d[\d,]*(?:\.\d+)?\s*(?:k|lakh|lakhs|lac|thousand|rupees|dollars)\b/i.test(
      quote
    );
  }
  if (field === 'design direction') {
    return (
      /#[0-9a-fA-F]{6}\b/.test(quote) ||
      /\b(?:brand\s+(?:guidelines|colours|colors)|Figma|Poppins|Inter|Roboto|dark\s+mode|serif)\b/i.test(
        quote
      )
    );
  }
  if (field === 'revisions') {
    return /\b(?:\d+|one|two|three|four|five)\s+(?:rounds?|revisions?|cycles?|edits?)\b/i.test(
      quote
    );
  }
  if (field === 'definition of done') {
    return (
      /\b(?:SVG|PNG|EPS|PDF|GitHub|Figma|Play\s+Store|App\s+Store|UAT|live\s+on\s+(?:our\s+)?domain|accept\s+(?:live\s+)?(?:orders|payments))\b/i.test(
        quote
      ) || /\b\d+\b/.test(quote)
    );
  }
  return false;
}

function normalizeField(rawField) {
  if (typeof rawField !== 'string') return null;
  const key = rawField.trim().toLowerCase();
  const mapped = FIELD_ALIASES[key];
  if (mapped && ALLOWED_FIELDS.has(mapped)) return mapped;
  return null;
}

/**
 * Verify AI-returned findings against the exact original text.
 * Only findings whose quote exists verbatim (case-insensitive allowed,
 * storing the exact original slice and start/end indices) are kept.
 * Everything else is discarded and counted.
 *
 * @param {Array} aiSuggestions
 * @param {string} originalText
 * @returns {{ verified: Array, discardedCount: number }}
 */
export function verifyAiFindings(aiSuggestions, originalText) {
  if (!Array.isArray(aiSuggestions) || typeof originalText !== 'string' || !originalText) {
    return { verified: [], discardedCount: Array.isArray(aiSuggestions) ? aiSuggestions.length : 0 };
  }

  const lowerOriginal = originalText.toLowerCase();
  const verified = [];
  let discardedCount = 0;

  for (let i = 0; i < aiSuggestions.length; i += 1) {
    const item = aiSuggestions[i];
    if (!item || typeof item !== 'object') {
      discardedCount += 1;
      continue;
    }

    const status =
      item.status === STATUS.CONFIRMED
        ? STATUS.CONFIRMED
        : item.status === STATUS.UNCLEAR
          ? STATUS.UNCLEAR
          : null;

    const field = normalizeField(item.field);
    const rawQuote = typeof item.quote === 'string' ? item.quote.trim() : '';

    if (!status || !field || !rawQuote) {
      discardedCount += 1;
      continue;
    }

    // Try exact match first, then case-insensitive match
    let start = originalText.indexOf(rawQuote);
    if (start === -1) {
      start = lowerOriginal.indexOf(rawQuote.toLowerCase());
    }

    if (start === -1) {
      discardedCount += 1;
      continue;
    }

    let end = start + rawQuote.length;
    let realSlice = originalText.slice(start, end);

    if (realSlice.length > MAX_AI_QUOTE_LENGTH || spansMultipleClauses(realSlice)) {
      discardedCount += 1;
      continue;
    }

    // Rule 5: AI must never create Pages/screens Confirmed from a list of features or named pages
    if (
      field === 'pages/screens' &&
      status === STATUS.CONFIRMED &&
      isFeatureOrNamedPageList(realSlice)
    ) {
      discardedCount += 1;
      continue;
    }

    let effectiveStatus = status;
    let downgradeReason = null;

    if (effectiveStatus === STATUS.CONFIRMED && VAGUE_TERM_IN_QUOTE_RE.test(realSlice)) {
      if (AI_CONFIRMED_ALWAYS_FIELDS.has(field)) {
        // Attempt to trim leading vague modifiers (e.g. "simple booking form" -> "booking form")
        let trimmedStart = start;
        let candidate = realSlice;
        let m = candidate.match(LEADING_VAGUE_MODIFIER_RE);
        while (m) {
          trimmedStart += m[0].length;
          candidate = originalText.slice(trimmedStart, end);
          m = candidate.match(LEADING_VAGUE_MODIFIER_RE);
        }
        if (candidate.trim() && !VAGUE_TERM_IN_QUOTE_RE.test(candidate)) {
          start = trimmedStart;
          realSlice = candidate;
        } else {
          effectiveStatus = STATUS.UNCLEAR;
          downgradeReason =
            'AI quote contains vague wording and needs clarification.';
        }
      } else {
        effectiveStatus = STATUS.UNCLEAR;
        downgradeReason =
          'AI quote contains vague or approximate wording and needs clarification.';
      }
    }

    if (
      effectiveStatus === STATUS.CONFIRMED &&
      !AI_CONFIRMED_ALWAYS_FIELDS.has(field) &&
      !hasExplicitEvidenceForRestrictedField(field, realSlice)
    ) {
      effectiveStatus = STATUS.UNCLEAR;
      downgradeReason =
        'AI suggested Confirmed without an explicit number, date, amount, or named tool; requires confirmation.';
    }

    verified.push({
      id: `ai-${i + 1}`,
      status: effectiveStatus,
      field,
      quote: realSlice,
      start,
      end,
      source: 'ai',
      ...(effectiveStatus === STATUS.UNCLEAR
        ? {
            reason:
              downgradeReason ||
              (typeof item.reason === 'string' && item.reason.trim()
                ? item.reason.trim()
                : 'Flagged as ambiguous wording that needs clarification.'),
            question:
              typeof item.question === 'string' && item.question.trim()
                ? item.question.trim()
                : `You mentioned "${realSlice}" — can you clarify the exact requirement here?`,
          }
        : {}),
    });
  }

  return {
    verified: dedupeFindings(verified),
    discardedCount,
  };
}

function spansOverlap(a, b) {
  if (a.start < 0 || a.end <= a.start || b.start < 0 || b.end <= b.start) {
    return false;
  }
  return a.start < b.end && a.end > b.start;
}

/**
 * Merge rule findings with verified AI findings while enforcing RULES WIN:
 * AI findings never override or duplicate a rules-engine finding (same field or overlapping quote span).
 * Returns { findings, duplicateCount, acceptedCount }.
 */
export function mergeFindingsWithStats(ruleFindings, verifiedAiFindings) {
  const nonMissingRules = ruleFindings.filter((f) => f.status !== STATUS.MISSING);
  const ruleFields = new Set(nonMissingRules.map((f) => f.field));

  const keptAi = [];
  let duplicateCount = 0;

  for (const ai of verifiedAiFindings) {
    const fillsSameField = ruleFields.has(ai.field);
    const overlapsRuleSpan = nonMissingRules.some((r) => spansOverlap(ai, r));

    if (fillsSameField || overlapsRuleSpan) {
      duplicateCount += 1;
      continue;
    }

    // Also prevent duplicate AI findings on the same field or overlapping spans
    const overlapsKeptAi = keptAi.some(
      (k) => k.field === ai.field || spansOverlap(ai, k)
    );
    if (overlapsKeptAi) {
      duplicateCount += 1;
      continue;
    }

    keptAi.push(ai);
  }

  const combined = dedupeFindings([...nonMissingRules, ...keptAi]);

  const covered = new Set(combined.map((f) => f.field));
  for (const requiredField of REQUIRED_DECISIONS) {
    if (!covered.has(requiredField)) {
      combined.push({
        status: STATUS.MISSING,
        field: requiredField,
        quote: '',
        start: -1,
        end: -1,
        source: 'rules',
        question: DEFAULT_MISSING_QUESTIONS[requiredField] || `Please clarify ${requiredField}.`,
      });
    }
  }

  const statusRank = {
    [STATUS.CONFIRMED]: 0,
    [STATUS.UNCLEAR]: 1,
    [STATUS.MISSING]: 2,
  };

  combined.sort((a, b) => {
    const rankDiff = statusRank[a.status] - statusRank[b.status];
    if (rankDiff !== 0) return rankDiff;
    if (a.start >= 0 && b.start >= 0) return a.start - b.start;
    return 0;
  });

  return {
    findings: combined.map((item, idx) => ({
      ...item,
      id: item.id || `finding-${idx + 1}`,
    })),
    duplicateCount,
    acceptedCount: keptAi.length,
  };
}

/**
 * Merge rule findings with verified AI findings.
 * Removes Missing placeholders for fields that now have a Confirmed or Unclear AI finding.
 */
export function mergeFindings(ruleFindings, verifiedAiFindings) {
  return mergeFindingsWithStats(ruleFindings, verifiedAiFindings).findings;
}

/**
 * Format a friendly user-facing status banner for AI extraction outcomes.
 */
export function formatAiOutcomeMessage({
  ok,
  status,
  error,
  timedOut = false,
  acceptedCount = 0,
  discardedCount = 0,
  duplicateCount = 0,
}) {
  if (timedOut || status === 504) {
    return {
      type: 'warning',
      text: 'AI extraction timed out — keeping the rules-based findings.',
    };
  }
  if (!ok) {
    const detail = error ? ` (${error})` : '';
    return {
      type: 'warning',
      text: `AI extraction failed${detail} — keeping the rules-based findings.`,
    };
  }
  if (acceptedCount > 0) {
    return {
      type: 'info',
      text: `AI check added ${acceptedCount} quote-verified finding${acceptedCount === 1 ? '' : 's'}.`,
    };
  }
  const skippedParts = [];
  if (discardedCount > 0) {
    skippedParts.push(`${discardedCount} discarded`);
  }
  if (duplicateCount > 0) {
    skippedParts.push(`${duplicateCount} duplicate${duplicateCount === 1 ? '' : 's'} dropped`);
  }
  const detailSuffix = skippedParts.length > 0 ? ` (${skippedParts.join(', ')})` : '';
  return {
    type: 'info',
    text: `AI returned no usable new findings${detailSuffix} — keeping the rules-based findings.`,
  };
}
