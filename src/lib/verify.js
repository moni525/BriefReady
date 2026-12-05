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

    const end = start + rawQuote.length;
    const realSlice = originalText.slice(start, end);

    verified.push({
      id: `ai-${i + 1}`,
      status,
      field,
      quote: realSlice,
      start,
      end,
      source: 'ai',
      ...(status === STATUS.UNCLEAR
        ? {
            reason:
              typeof item.reason === 'string' && item.reason.trim()
                ? item.reason.trim()
                : 'Flagged as ambiguous wording that needs clarification.',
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

/**
 * Merge rule findings with verified AI findings.
 * Removes Missing placeholders for fields that now have a Confirmed or Unclear AI finding.
 */
export function mergeFindings(ruleFindings, verifiedAiFindings) {
  const nonMissingRules = ruleFindings.filter((f) => f.status !== STATUS.MISSING);
  const combined = dedupeFindings([...nonMissingRules, ...verifiedAiFindings]);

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

  return combined.map((item, idx) => ({
    ...item,
    id: item.id || `finding-${idx + 1}`,
  }));
}
