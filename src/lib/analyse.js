import {
  MAX_REQUEST_CHARS,
  STATUS,
  REQUIRED_DECISIONS,
  ALLOWED_FIELDS,
  DEFAULT_MISSING_QUESTIONS,
} from './schema.js';

/**
 * Normalize whitespace/case for deduplication keys.
 */
function normalizeKey(str) {
  return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Deduplicate findings by (status, field, normalized quote) and remove
 * redundant subset matches on the exact same field & status when spans overlap.
 */
export function dedupeFindings(findings) {
  const seen = new Set();
  const byKey = [];

  for (const item of findings) {
    if (!item || !ALLOWED_FIELDS.has(item.field)) continue;
    const cleanQuote = typeof item.quote === 'string' ? item.quote : '';

    // Honesty rule invariant: a finding with no quote can only be Missing.
    if (cleanQuote.trim() === '' && item.status !== STATUS.MISSING) {
      continue;
    }

    const key =
      item.status === STATUS.MISSING
        ? `${item.status}::${item.field}`
        : `${item.status}::${item.field}::${normalizeKey(cleanQuote)}`;

    if (seen.has(key)) continue;
    seen.add(key);
    byKey.push({
      ...item,
      quote: cleanQuote,
    });
  }

  // Remove shorter overlapping matches for the same (status, field)
  const result = [];
  for (let i = 0; i < byKey.length; i += 1) {
    const a = byKey[i];
    if (a.start < 0 || a.end <= a.start) {
      result.push(a);
      continue;
    }
    const shadowed = byKey.some((b, j) => {
      if (i === j) return false;
      if (b.status !== a.status || b.field !== a.field) return false;
      if (b.start < 0 || b.end <= b.start) return false;
      const overlaps = a.start >= b.start && a.end <= b.end;
      const bIsLonger = b.end - b.start > a.end - a.start;
      return overlaps && bIsLonger;
    });
    if (!shadowed) {
      result.push(a);
    }
  }

  return result;
}

function collectRegexMatches(text, regex, field, status, extraFn = null) {
  const findings = [];
  const flags = regex.flags.includes('g') ? regex.flags : `${regex.flags}g`;
  const re = new RegExp(regex.source, flags);
  let match;

  while ((match = re.exec(text)) !== null) {
    const raw = match[1] !== undefined ? match[1] : match[0];
    if (!raw || !raw.trim()) {
      if (re.lastIndex === match.index) re.lastIndex += 1;
      continue;
    }

    // Trim leading/trailing punctuation or whitespace while keeping exact indices
    let offsetInMatch = match[1] !== undefined ? match[0].indexOf(match[1]) : 0;
    if (offsetInMatch < 0) offsetInMatch = 0;
    let start = match.index + offsetInMatch;
    let end = start + raw.length;

    while (start < end && /[\s,;:.!?]/.test(text[start])) start += 1;
    while (end > start && /[\s,;:.!?]/.test(text[end - 1])) end -= 1;

    if (end <= start) continue;

    const quote = text.slice(start, end);
    const extra = typeof extraFn === 'function' ? extraFn(quote, match, text) : {};
    if (extra && extra.skip) continue;

    findings.push({
      status,
      field,
      quote,
      start,
      end,
      source: 'rules',
      ...extra,
    });
  }

  return findings;
}

const DELIVERABLE_PATTERNS = [
  /\b(?:e-?commerce\s+(?:website|site|store|shop|platform)|online\s+(?:store|shop)|marketing\s+website|portfolio\s+(?:website|site)|company\s+website|booking\s+(?:website|site|platform)|landing\s+page|web\s+application|web\s+app|webapp|mobile\s+app|android\s+app|ios\s+app|admin\s+(?:panel|dashboard)|client\s+portal|saas\s+(?:platform|app)|website\s+redesign|site\s+redesign|brand\s+(?:identity|kit)|pitch\s+deck|prototype|mvp|website|web\s+site|dashboard|portal|logo|brochure|app)\b/gi,
];

const PAGES_COUNT_PATTERNS = [
  /\b(?:\d+(?:\s*[-–to]+\s*\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|do-teen|single)\s+(?:pages?|screens?|views?|tabs?)\b/gi,
  /\b(?:\d+|one|single)-(?:page|screen)(?:\s+(?:website|site|app))?\b/gi,
];

const NAMED_PAGES_PATTERNS = [
  /\b(?:pages?|screens?)\s*(?:are|:|-|include|including|honge)?\s*([A-Z][a-zA-Z0-9/& ]+(?:,\s*(?:and\s+)?[A-Z][a-zA-Z0-9/& ]+)+)/g,
  /\b((?:Home|About|Services|Products|Menu|Pricing|Gallery|Portfolio|Blog|FAQ|Contact|Checkout|Cart|Login|Signup|Dashboard|Profile|Settings)(?:\s*,\s*(?:and\s+)?(?:Home|About|Services|Products|Menu|Pricing|Gallery|Portfolio|Blog|FAQ|Contact|Checkout|Cart|Login|Signup|Dashboard|Profile|Settings))+)\b/gi,
  /\b(?:Home|About|Contact|Menu|Services|Gallery|Pricing|FAQ|Product|Products|Portfolio|Blog|Checkout|Cart|Profile|Onboarding|Dashboard|Login|Signup|Settings|Team|Testimonials)\s+(?:page|screen)\b/gi,
];

const FEATURE_PATTERNS = [
  /\b(?:contact\s+form|enquir(?:y|ies)\s+form|inquir(?:y|ies)\s+form|lead\s+form|booking\s+form|order\s+form|signup\s+form|feedback\s+form)\b/gi,
  /\b(?:user\s+login|login\s*(?:\/|and)\s*signup|authentication|otp\s+login|google\s+login|role-based\s+access)\b/gi,
  /\b(?:payment\s+gateway|online\s+payments?|upi\s+payments?|upi|razorpay|stripe|paypal|shopping\s+cart|add\s+to\s+cart|checkout\s+flow|wishlist|inventory\s+tracking|order\s+tracking|invoicing|billing)\b/gi,
  /\b(?:whatsapp\s+(?:integration|chat|button|ordering)|google\s+maps|calendar\s+booking|appointment\s+booking|slot\s+booking|email\s+notifications?|push\s+notifications?|sms\s+alerts?|search\s+and\s+filter|search\s+bar|filters?|cms|newsletter|analytics|dark\s+mode|multi-?lingual|multilingual|pdf\s+export|csv\s+export|qr\s+code|reviews\s+and\s+ratings|live\s+chat|chatbot)\b/gi,
];

const PLATFORM_PATTERNS = [
  /\b(?:Next\.?js|React\s+Native|React|Vue\.?js|Vue|Angular|Svelte|WordPress|WooCommerce|Shopify|Webflow|Wix|Squarespace|Framer|Magento|HTML\s*\/\s*CSS(?:\s*\/\s*JS)?|Tailwind\s+CSS|Tailwind|Node\.?js|Express|Django|Flask|Laravel|PHP|Flutter|Swift|Kotlin|iOS\s+and\s+Android|iOS|Android|Supabase|Firebase|PostgreSQL|Postgres|MongoDB)\b/gi,
];

const TIMELINE_PATTERNS = [
  /\b(?:by|before|until|on|due)\s+(?:\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+\d{4})?|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:\s*,?\s*\d{4})?|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4})\b/gi,
  /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+tak\b/gi,
  /\b(?:within|in|for|around|over)\s+(?:\d+(?:\s*[-–to]+\s*\d+)?|one|two|three|four|six)\s+(?:days?|weeks?|months?|hafte)\b/gi,
  /\b\d+(?:\s*[-–]\s*\d+)?\s+(?:days?|weeks?|months?)\s+(?:timeline|deadline|delivery)\b/gi,
  /\b(?:by|before|this|next)\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|weekend|month\s+end|end\s+of\s+(?:the\s+)?month|Diwali|Christmas|New\s+Year)\b/gi,
  /\b(?:\d+\s+(?:hafte|din)\s+mein|kal\s+tak)\b/gi,
];

const BUDGET_PATTERNS = [
  /(?:₹|\$|\€|\£)\s*\d[\d,]*(?:\.\d+)?\s*(?:k|lakh|lakhs|lac|m|cr)?(?:\s*[-–to]+\s*(?:₹|\$|\€|\£)?\s*\d[\d,]*(?:\.\d+)?\s*(?:k|lakh|lakhs|lac|m|cr)?)?/gi,
  /\b(?:Rs\.?|INR|USD|EUR|GBP)\s*\d[\d,]*(?:\.\d+)?\s*(?:k|lakh|lakhs|lac|thousand)?(?:\s*[-–to]+\s*(?:Rs\.?|INR|USD|EUR|GBP)?\s*\d[\d,]*(?:\.\d+)?\s*(?:k|lakh|lakhs|lac|thousand)?)?/gi,
  /\b\d[\d,]*(?:\.\d+)?\s*(?:k|lakh|lakhs|lac|thousand|rupees|dollars)\b(?:\s*[-–to]+\s*\d[\d,]*(?:\.\d+)?\s*(?:k|lakh|lakhs|lac|thousand))?/gi,
  /\b(?:budget(?:\s+is|\s+around|\s+under|\s+hai)?\s+(?:around\s+|under\s+|max\s+|approx\.?\s+)?(?:₹|\$|Rs\.?|INR)?\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|lakh|lakhs|lac|thousand))?)\b/gi,
];

const CONTENT_OWNER_PATTERNS = [
  /\b(?:I|we|client)\s+(?:will|'ll|can)?\s*(?:send|share|provide|supply|give|upload|have)\s+(?:all\s+)?(?:the\s+)?(?:logo|photos?|images?|videos?|copy|text|content|product\s+(?:details|list|photos|catalog)|brand\s+assets?|assets?)(?:\s+(?:and|&)\s+(?:the\s+)?(?:logo|photos?|images?|videos?|copy|text|content|brand\s+assets?|assets?))*(?:\s+ready)?\b/gi,
  /\b(?:we|I)\s+(?:already\s+)?have\s+(?:the\s+)?(?:logo|photos?|images?|copy|text|content|brand\s+assets?)(?:\s+(?:and|&)\s+(?:the\s+)?(?:logo|photos?|images?|copy|text|content|brand\s+assets?))*(?:\s+ready)?\b/gi,
  /\b(?:you|agency|team)\s+(?:will|need\s+to|should|can)?\s*(?:write|create|source|provide|handle)\s+(?:the\s+)?(?:copy|text|content|stock\s+photos?|images?|logo)(?:\s+(?:and|&)\s+(?:the\s+)?(?:copy|text|content|stock\s+photos?|images?|logo))*\b/gi,
  /\b(?:photos?|content|text|logo|images?)\s+(?:main|hum)\s+(?:whatsapp\s+pe\s+)?(?:bhej\s+dunga|bhej\s+denge|de\s+denge|denge)\b/gi,
  /\b(?:logo|content|photos?)\s+(?:aap|tum)\s+(?:bana\s+dena|likh\s+dena|kar\s+dena)\b/gi,
];

const AUDIENCE_PATTERNS = [
  /\b(?:target\s+audience\s+(?:is|are)|aimed\s+at|built\s+for|designed\s+for|for)\s+(?:(?:our|local|walk-in|online|b2b|b2c)\s+)?(?:(?:bakery|salon|restaurant|cafe|boutique|clinic|gym|store|shop)\s+(?:customers|clients|visitors|members)|B2B\s+SaaS\s+founders|small\s+business\s+owners|college\s+students|students|parents|freelancers|tourists|patients|shop\s+staff|internal\s+staff|elderly\s+users|young\s+professionals|customers\s+in\s+[A-Z][a-z]+)\b/gi,
];

const DESIGN_CONFIRMED_PATTERNS = [
  /#[0-9a-fA-F]{6}\b/g,
  /\b(?:follow|use|match)\s+(?:our\s+)?(?:existing\s+)?(?:brand\s+(?:guidelines|colours|colors)|logo\s+colours|logo\s+colors|PDF\s+brochure|print\s+brochure)\b/gi,
  /\b(?:dark\s+theme\s+only|light\s+and\s+dark\s+mode|serif\s+typography|editorial\s+layout|[a-z]+\s+and\s+[a-z]+\s+colour\s+scheme|[a-z]+\s+and\s+[a-z]+\s+color\s+palette)\b/gi,
];

const HOSTING_PATTERNS = [
  /\b(?:host(?:ed|ing)?\s+on|deploy(?:ed|ing)?\s+(?:to|on))\s+(?:Vercel|Netlify|AWS|Cloudflare|GoDaddy|Namecheap|Hostinger|DigitalOcean|cPanel|our\s+server)\b/gi,
  /\b(?:already\s+(?:have|bought|own|registered)\s+(?:a|the|our)?\s*(?:\.[a-z]{2,4}\s+)?domain(?:\s+and\s+hosting)?|need\s+domain\s+and\s+hosting|domain\s+is\s+(?:on|with)\s+[A-Z][a-zA-Z]+)\b/gi,
];

const REVISIONS_PATTERNS = [
  /\b(?:\d+|one|two|three|four|five)\s+(?:rounds?\s+of\s+(?:revisions?|edits?|feedback)|revision\s+(?:rounds?|cycles?)|revisions?\s+included)\b/gi,
  /\b(?:unlimited\s+revisions?\s+for\s+\d+\s+(?:days?|weeks?)|no\s+revisions?\s+after\s+sign-?off)\b/gi,
];

const DOD_PATTERNS = [
  /\b(?:done\s+when\s+[^.!?\n]+|ready\s+to\s+accept\s+(?:live\s+)?(?:orders|payments)|live\s+on\s+(?:our\s+)?domain|handover\s+(?:Figma|source\s+code)(?:\s+on\s+GitHub)?|deliver\s+(?:final\s+)?(?:SVG|PNG|Figma|source\s+code)[^.!?\n]*|launch(?:ed)?\s+on\s+(?:Play\s+Store|App\s+Store)|sign-?off\s+after\s+UAT)\b/gi,
];

const CONSTRAINTS_PATTERNS = [
  /\b(?:must\s+work\s+offline|no\s+third-?party\s+plugins?|(?:must\s+be\s+)?WCAG\s+accessible|(?:must\s+be\s+)?GDPR\s+compliant|cannot\s+exceed\s+[^.!?\n]+|must\s+integrate\s+with\s+[^.!?\n]+|mobile-?only|no\s+WordPress)\b/gi,
];

const RESPONSIBILITIES_PATTERNS = [
  /\b(?:you\s+handle\s+[^.!?\n]+|we\s+will\s+(?:handle|do|manage)\s+(?:QA|testing|hosting|deployment)|end-?to-?end\s+delivery|design\s+only|development\s+only)\b/gi,
];

// Vague-term rules: { regex, field, reason, question(quote) }
const VAGUE_RULES = [
  {
    regex: /\b(?:modern|clean|minimal|minimalist|sleek|professional|nice|beautiful|attractive|stylish|cool|achha|badhiya)\b/gi,
    field: 'design direction',
    reason: 'Subjective aesthetic term without visual references, colours, or layout criteria.',
    question: (q) => `You asked for "${q}" — what specific visual style, colour palette, or reference examples represent "${q}" to you?`,
  },
  {
    regex: /\b(?:[sS]imilar\s+to\s+(?!(?:with|and|or|for|by)\b)[A-Za-z0-9.&'-]+(?:\s+(?!(?:with|and|or|for|by|in|on|at|to|that|which|where|as)\b)[A-Z0-9][A-Za-z0-9.&'-]*)?|[lL]ike\s+(?:Apple|Airbnb|Amazon|Flipkart|Zomato|Swiggy|Uber|Stripe|Linear|Notion|Instagram|Shopify|Blue\s+Tokai)|[A-Za-z0-9]+\s+[jJ]aisa)\b/g,
    field: 'design direction',
    reason: 'Comparison to another product leaves scope, layout, and feature boundaries undefined.',
    question: (q) => `You mentioned "${q}" — which exact features or layout elements from that reference do you want, and what should be different?`,
  },
  {
    regex: /\b(?:easy\s+to\s+use|simple|easy|user-friendly|intuitive)\b/gi,
    field: 'features',
    reason: 'Usability adjective does not define which workflows or user steps are in scope.',
    question: (q) => `You mentioned "${q}" — which specific user tasks need to be simplest, and how many steps or screens do you expect?`,
  },
  {
    regex: /\b(?:about|around|roughly|approximately)\s+\d+(?:\s*[-–to]+\s*\d+)?\s+(?:days?|weeks?|months?)\b/gi,
    field: 'timeline',
    reason: 'Approximate timeframe without a confirmed target date or hard deadline.',
    question: (q) => `You wrote "${q}" — what exact calendar date should this work be ready by?`,
  },
  {
    regex: /\b(?:quickly|as\s+soon\s+as\s+possible|ASAP|soon|urgent|urgently|right\s+away|jaldi(?:\s+se)?|fatafat)\b/gi,
    field: 'timeline',
    reason: 'Urgency word without a calendar date or turnaround window.',
    question: (q) => `You wrote "${q}" — what exact calendar date or number of days do you need this launched by?`,
  },
  {
    regex: /\b(?:fast)\b/gi,
    field: 'features',
    reason: 'Could refer to page performance, build speed, or turnaround time.',
    question: (q) => `When you say "${q}", do you mean delivery timeline, page load speed, or checkout speed?`,
  },
  {
    regex: /\b(?:a\s+few|some|several|many|kuch|thoda)\b(?:\s+(?:pages?|screens?|features?|sections?|items?|options?|changes?))?/gi,
    field: 'pages/screens',
    reason: 'Unspecified quantity makes scope and effort impossible to estimate accurately.',
    question: (q) => `You wrote "${q}" — can you give an exact count or list the specific items you have in mind?`,
  },
  {
    regex: /\betc\.?(?=\s|$|[.,;!?])/gi,
    field: 'features',
    reason: 'Open-ended "etc." leaves unstated requirements outside the written scope.',
    question: (q) => `You ended a list with "${q}" — what specific remaining items should be included in the deliverable?`,
  },
  {
    regex: /\b(?:budget\s+kam\s+hai|low\s+budget|cheap|sasta|affordable|reasonable\s+price)\b/gi,
    field: 'budget',
    reason: 'Relative pricing phrase without a numeric budget or ceiling.',
    question: (q) => `You mentioned "${q}" — what specific budget number or maximum cap are you working within?`,
  },
];

// FIX 2: Ambiguous scope nouns that could be a page, a section, or a feature
const AMBIGUOUS_SCOPE_NOUN_RULE = {
  regex: /\b(?:menu|gallery|blog|dashboard|catalog|catalogue|testimonials|faq)\b/gi,
  field: 'features',
  reason: 'Could be a page, a section or a feature',
  question: (q) => `You mentioned "${q}" — should this be a separate page, a section on an existing page, or an interactive feature?`,
};

/**
 * Validate raw request input before running analysis.
 * @param {string} rawText
 * @returns {{ ok: boolean, error?: string }}
 */
export function validateRequestInput(rawText) {
  if (typeof rawText !== 'string' || rawText.trim() === '') {
    return {
      ok: false,
      error: 'Please paste a client project request first, or click "Load example" to try one.',
    };
  }
  if (rawText.length > MAX_REQUEST_CHARS) {
    return {
      ok: false,
      error: `Request is ${rawText.length.toLocaleString()} characters, which exceeds the ${MAX_REQUEST_CHARS.toLocaleString()}-character limit. Please shorten it and try again.`,
    };
  }
  return { ok: true };
}

/**
 * Pure analysis engine. Extracts confirmed statements, flags unclear/vague terms,
 * and adds Missing items for any of the 12 required decisions not matched.
 *
 * @param {string} rawText
 * @returns {Array<{id: string, status: string, field: string, quote: string, start: number, end: number, source: 'rules', reason?: string, question?: string}>}
 */
export function analyseRequest(rawText) {
  if (
    typeof rawText !== 'string' ||
    rawText.trim() === '' ||
    rawText.length > MAX_REQUEST_CHARS
  ) {
    return [];
  }

  const text = rawText;
  const rawFindings = [];

  for (const re of DELIVERABLE_PATTERNS) {
    rawFindings.push(
      ...collectRegexMatches(text, re, 'deliverable', STATUS.CONFIRMED, (quote, match, fullText) => {
        const lower = quote.toLowerCase();
        if (lower === 'logo') {
          const before = fullText.slice(Math.max(0, match.index - 24), match.index);
          if (/\b(?:send|share|provide|supply|give|have)\s+(?:the\s+|our\s+|my\s+)?$/i.test(before)) {
            return { skip: true };
          }
        }
        if (lower === 'dashboard') {
          const before = fullText.slice(Math.max(0, match.index - 24), match.index);
          if (/\b(?:include|with|and|plus)\s+(?:a\s+|an\s+)?$/i.test(before)) {
            return { skip: true };
          }
        }
        return {};
      })
    );
  }
  for (const re of PAGES_COUNT_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'pages/screens', STATUS.CONFIRMED));
  }
  const namedPageMatches = [];
  for (const re of NAMED_PAGES_PATTERNS) {
    namedPageMatches.push(...collectRegexMatches(text, re, 'named pages', STATUS.CONFIRMED));
  }
  rawFindings.push(...namedPageMatches);
  for (const re of FEATURE_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'features', STATUS.CONFIRMED));
  }
  for (const re of PLATFORM_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'platform', STATUS.CONFIRMED));
  }
  for (const re of TIMELINE_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'timeline', STATUS.CONFIRMED));
  }
  for (const re of BUDGET_PATTERNS) {
    rawFindings.push(
      ...collectRegexMatches(text, re, 'budget', STATUS.CONFIRMED, (quote, match, fullText) => {
        const after = fullText.slice(match.index + match[0].length, match.index + match[0].length + 18);
        if (/^\s+(?:users?|visitors?|followers?|items?|products?|px|subscribers?)\b/i.test(after)) {
          return { skip: true };
        }
        return {};
      })
    );
  }
  for (const re of CONTENT_OWNER_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'content owner', STATUS.CONFIRMED));
  }
  for (const re of AUDIENCE_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'audience', STATUS.CONFIRMED));
  }
  for (const re of DESIGN_CONFIRMED_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'design direction', STATUS.CONFIRMED));
  }
  for (const re of HOSTING_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'hosting/domain', STATUS.CONFIRMED));
  }
  for (const re of REVISIONS_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'revisions', STATUS.CONFIRMED));
  }
  for (const re of DOD_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'definition of done', STATUS.CONFIRMED));
  }
  for (const re of CONSTRAINTS_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'constraints', STATUS.CONFIRMED));
  }
  for (const re of RESPONSIBILITIES_PATTERNS) {
    rawFindings.push(...collectRegexMatches(text, re, 'responsibilities', STATUS.CONFIRMED));
  }

  for (const rule of VAGUE_RULES) {
    rawFindings.push(
      ...collectRegexMatches(text, rule.regex, rule.field, STATUS.UNCLEAR, (quote) => ({
        reason: rule.reason,
        question: rule.question(quote),
      }))
    );
  }

  // FIX 2: Flag ambiguous nouns (menu, gallery, blog, dashboard, etc.) unless already
  // part of an explicit page/screen label, deliverable, or confirmed named-page list.
  rawFindings.push(
    ...collectRegexMatches(
      text,
      AMBIGUOUS_SCOPE_NOUN_RULE.regex,
      AMBIGUOUS_SCOPE_NOUN_RULE.field,
      STATUS.UNCLEAR,
      (quote, match, fullText) => {
        const start = match.index;
        const end = start + quote.length;
        const after = fullText.slice(end, end + 16);
        if (/^\s+(?:page|screen|website|site|app|platform|portal)\b/i.test(after)) {
          return { skip: true };
        }
        const overlapsConfirmed = rawFindings.some(
          (f) =>
            f.status === STATUS.CONFIRMED &&
            (f.field === 'deliverable' || f.field === 'named pages') &&
            f.start >= 0 &&
            start >= f.start &&
            end <= f.end
        );
        if (overlapsConfirmed) {
          return { skip: true };
        }
        return {
          reason: AMBIGUOUS_SCOPE_NOUN_RULE.reason,
          question: AMBIGUOUS_SCOPE_NOUN_RULE.question(quote),
        };
      }
    )
  );

  const deduped = dedupeFindings(rawFindings);

  // FIX 1: If specific pages are named without an explicit total page count,
  // add a separate Unclear finding for "Pages/screens (total)".
  const hasExplicitPageCount = deduped.some(
    (f) => f.status === STATUS.CONFIRMED && f.field === 'pages/screens'
  );
  const confirmedNamedPages = deduped.filter(
    (f) => f.status === STATUS.CONFIRMED && f.field === 'named pages'
  );

  if (!hasExplicitPageCount && confirmedNamedPages.length > 0) {
    const firstNamed = confirmedNamedPages[0];
    const quotedList = confirmedNamedPages.map((p) => `"${p.quote}"`).join(', ');
    deduped.push({
      status: STATUS.UNCLEAR,
      field: 'pages/screens',
      displayField: 'Pages/screens (total)',
      quote: firstNamed.quote,
      start: firstNamed.start,
      end: firstNamed.end,
      source: 'rules',
      reason: 'Only some pages are named; the total number is not stated',
      question: `You named ${quotedList}. Is that the complete list of pages, or are more needed?`,
    });
  }

  // Check which of the 12 required decisions have any Confirmed or Unclear match
  const coveredRequired = new Set(deduped.map((f) => f.field));

  for (const requiredField of REQUIRED_DECISIONS) {
    if (!coveredRequired.has(requiredField)) {
      deduped.push({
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

  // Sort: Confirmed first, then Unclear (by text position), then Missing (by required order)
  const statusRank = {
    [STATUS.CONFIRMED]: 0,
    [STATUS.UNCLEAR]: 1,
    [STATUS.MISSING]: 2,
  };

  deduped.sort((a, b) => {
    const rankDiff = statusRank[a.status] - statusRank[b.status];
    if (rankDiff !== 0) return rankDiff;
    if (a.start >= 0 && b.start >= 0) return a.start - b.start;
    return 0;
  });

  return deduped.map((item, idx) => ({
    id: `rule-${idx + 1}`,
    ...item,
  }));
}
