import { describe, it, expect } from 'vitest';
import {
  verifyAiFindings,
  mergeFindings,
  mergeFindingsWithStats,
  formatAiOutcomeMessage,
} from '../verify.js';
import { analyseRequest } from '../analyse.js';
import { STATUS } from '../schema.js';
import { buildHighlightedSegments } from '../../components/HighlightedText.jsx';

describe('verifyAiFindings (grounded AI quote verifier)', () => {
  const original = 'We need a web app for B2B SaaS founders with Stripe billing by 15 Dec.';

  it('accepts exact quotes and preserves exact start/end indices and source="ai"', () => {
    const aiRaw = [
      { field: 'audience', status: 'Confirmed', quote: 'B2B SaaS founders' },
      { field: 'features', status: 'Confirmed', quote: 'Stripe billing' },
    ];
    const { verified, discardedCount } = verifyAiFindings(aiRaw, original);
    expect(discardedCount).toBe(0);
    expect(verified).toHaveLength(2);
    expect(verified[0].source).toBe('ai');
    expect(original.slice(verified[0].start, verified[0].end)).toBe(verified[0].quote);
    expect(original.slice(verified[1].start, verified[1].end)).toBe(verified[1].quote);
  });

  it('allows case-insensitive match but stores the real text slice from the original', () => {
    const aiRaw = [
      { field: 'audience', status: 'Confirmed', quote: 'b2b saas founders' },
    ];
    const { verified, discardedCount } = verifyAiFindings(aiRaw, original);
    expect(discardedCount).toBe(0);
    expect(verified).toHaveLength(1);
    expect(verified[0].quote).toBe('B2B SaaS founders');
    expect(original.slice(verified[0].start, verified[0].end)).toBe('B2B SaaS founders');
  });

  it('discards made-up or paraphrased quotes and counts them', () => {
    const aiRaw = [
      { field: 'budget', status: 'Confirmed', quote: '$5,000 budget' }, // hallucinated
      { field: 'platform', status: 'Confirmed', quote: 'React and Node' }, // hallucinated
      { field: 'timeline', status: 'Confirmed', quote: 'December 15th deadline' }, // paraphrased, not exact substring
      { field: 'audience', status: 'Confirmed', quote: 'B2B SaaS founders' }, // real
    ];
    const { verified, discardedCount } = verifyAiFindings(aiRaw, original);
    expect(discardedCount).toBe(3);
    expect(verified).toHaveLength(1);
    expect(verified[0].quote).toBe('B2B SaaS founders');
  });

  it('discards AI suggestions with empty quotes, invalid status, or unknown fields', () => {
    const aiRaw = [
      { field: 'budget', status: 'Missing', quote: '' },
      { field: 'budget', status: 'Confirmed', quote: '' },
      { field: 'madeup_field', status: 'Confirmed', quote: 'web app' },
      { field: 'deliverable', status: 'Assumed', quote: 'web app' },
    ];
    const { verified, discardedCount } = verifyAiFindings(aiRaw, original);
    expect(discardedCount).toBe(4);
    expect(verified).toHaveLength(0);
  });

  it('mergeFindings replaces Missing placeholders when AI finds a verified quote', () => {
    const text = 'Need an app for working moms who commute by train.';
    const ruleFindings = analyseRequest(text);
    expect(
      ruleFindings.find((f) => f.field === 'audience' && f.status === STATUS.MISSING)
    ).toBeTruthy();

    const { verified } = verifyAiFindings(
      [{ field: 'audience', status: 'Confirmed', quote: 'working moms who commute by train' }],
      text
    );
    const merged = mergeFindings(ruleFindings, verified);
    const audienceConfirmed = merged.find(
      (f) => f.field === 'audience' && f.status === STATUS.CONFIRMED
    );
    const audienceMissing = merged.find(
      (f) => f.field === 'audience' && f.status === STATUS.MISSING
    );
    expect(audienceConfirmed).toBeTruthy();
    expect(audienceConfirmed.source).toBe('ai');
    expect(audienceConfirmed.quote).toBe('working moms who commute by train');
    expect(audienceMissing).toBeUndefined();
  });

  it('RULES WIN: drops AI findings that overlap or fill the same field as a rules finding and counts duplicates', () => {
    const text = 'Build a website with a booking form by 15 Dec.';
    const ruleFindings = analyseRequest(text);
    const { verified } = verifyAiFindings(
      [
        { field: 'deliverable', status: 'Confirmed', quote: 'website' },
        { field: 'features', status: 'Confirmed', quote: 'booking' },
      ],
      text
    );
    const { findings, duplicateCount, acceptedCount } = mergeFindingsWithStats(
      ruleFindings,
      verified
    );
    expect(duplicateCount).toBe(2);
    expect(acceptedCount).toBe(0);
    expect(findings.filter((f) => f.source === 'ai')).toHaveLength(0);
  });

  it('FIELD ALLOWLIST: downgrades AI Confirmed on restricted fields lacking explicit number/date/amount/tool to Unclear', () => {
    const text = 'Launch next season with a flexible budget and darkish vibe.';
    const { verified } = verifyAiFindings(
      [
        { field: 'timeline', status: 'Confirmed', quote: 'next season' },
        { field: 'budget', status: 'Confirmed', quote: 'flexible budget' },
        { field: 'design direction', status: 'Confirmed', quote: 'darkish vibe' },
      ],
      text
    );
    expect(verified).toHaveLength(3);
    expect(verified.every((v) => v.status === STATUS.UNCLEAR)).toBe(true);
  });

  it('QUOTE LENGTH: discards AI quotes over 80 characters or spanning multiple clauses', () => {
    const longInput =
      'Build a clean website for my neighborhood coffee shop with a custom loyalty program for regulars. I want it live by 15 Dec and we will host on Vercel.';
    const { verified, discardedCount } = verifyAiFindings(
      [
        {
          field: 'features',
          status: 'Confirmed',
          quote:
            'Build a clean website for my neighborhood coffee shop with a custom loyalty program for regulars',
        },
        {
          field: 'timeline',
          status: 'Confirmed',
          quote: 'I want it live by 15 Dec and we will host on Vercel',
        },
        {
          field: 'features',
          status: 'Confirmed',
          quote: 'loyalty program',
        },
      ],
      longInput
    );
    expect(discardedCount).toBe(2);
    expect(verified).toHaveLength(1);
    expect(verified[0].quote).toBe('loyalty program');
  });

  it('VAGUE WORDS INSIDE QUOTES: trims leading vague words or downgrades to Unclear', () => {
    const text = 'Need a simple loyalty program and launch in about 3 weeks with modern dark mode.';
    const { verified } = verifyAiFindings(
      [
        { field: 'features', status: 'Confirmed', quote: 'simple loyalty program' },
        { field: 'timeline', status: 'Confirmed', quote: 'about 3 weeks' },
        { field: 'design direction', status: 'Confirmed', quote: 'modern dark mode' },
      ],
      text
    );
    const feat = verified.find((v) => v.field === 'features');
    const timeline = verified.find((v) => v.field === 'timeline');
    const design = verified.find((v) => v.field === 'design direction');

    expect(feat.status).toBe(STATUS.CONFIRMED);
    expect(feat.quote).toBe('loyalty program');
    expect(text.slice(feat.start, feat.end)).toBe('loyalty program');

    expect(timeline.status).toBe(STATUS.UNCLEAR);
    expect(design.status).toBe(STATUS.UNCLEAR);
  });

  it('NEVER LIST PAGES AS A TOTAL: discards AI Pages/screens Confirmed from a list of features or named pages', () => {
    const text = 'Include a menu, a booking form and a contact page.';
    const { verified, discardedCount } = verifyAiFindings(
      [
        {
          field: 'pages/screens',
          status: 'Confirmed',
          quote: 'a menu, a booking form and a contact page',
        },
        {
          field: 'pages/screens',
          status: 'Confirmed',
          quote: 'a contact page',
        },
      ],
      text
    );
    expect(discardedCount).toBe(2);
    expect(verified).toHaveLength(0);
  });

  it('hardens coffee shop request against aggressive mocked AI responses', () => {
    const request =
      'Build a clean website for my neighborhood coffee shop. Include a menu, a booking form and a contact page. I want it live in about 3 weeks. Keep it modern and easy to use. I will send the logo and photos.';
    const ruleFindings = analyseRequest(request);

    const mockedAiResponse = [
      {
        field: 'pages/screens',
        status: 'Confirmed',
        quote: 'Include a menu, a booking form and a contact page.',
      },
      {
        field: 'features',
        status: 'Confirmed',
        quote: 'Include a menu, a booking form and a contact page.',
      },
      {
        field: 'deliverable',
        status: 'Confirmed',
        quote: 'Build a clean website for my neighborhood coffee shop.',
      },
      {
        field: 'timeline',
        status: 'Confirmed',
        quote: 'about 3 weeks',
      },
      {
        field: 'budget',
        status: 'Confirmed',
        quote: '$3,000 fixed price',
      },
      {
        field: 'audience',
        status: 'Confirmed',
        quote: 'neighborhood coffee shop',
      },
    ];

    const { verified, discardedCount } = verifyAiFindings(mockedAiResponse, request);
    const { findings, duplicateCount } = mergeFindingsWithStats(ruleFindings, verified);

    // Made-up quote ("$3,000 fixed price") and Pages/screens feature-list Confirmed must be discarded
    expect(discardedCount).toBe(2);
    // Reused feature sentence, vague deliverable sentence, and "about 3 weeks" collide with rules
    expect(duplicateCount).toBe(3);

    // Every quote shown exists verbatim in the input
    for (const f of findings) {
      if (f.status !== STATUS.MISSING) {
        expect(request.slice(f.start, f.end)).toBe(f.quote);
      }
    }

    // Pages/screens stays Unclear
    const pagesFindings = findings.filter((f) => f.field === 'pages/screens');
    expect(pagesFindings.some((f) => f.status === STATUS.CONFIRMED)).toBe(false);
    expect(pagesFindings.some((f) => f.status === STATUS.UNCLEAR)).toBe(true);

    // Timeline stays Unclear
    const timelineFindings = findings.filter((f) => f.field === 'timeline');
    expect(timelineFindings.some((f) => f.status === STATUS.CONFIRMED)).toBe(false);
    expect(timelineFindings.some((f) => f.status === STATUS.UNCLEAR)).toBe(true);

    // Legitimate new AI finding ("neighborhood coffee shop" for audience) is kept
    const audience = findings.find(
      (f) => f.field === 'audience' && f.status === STATUS.CONFIRMED
    );
    expect(audience).toBeTruthy();
    expect(audience.source).toBe('ai');
    expect(audience.quote).toBe('neighborhood coffee shop');

    // No Confirmed finding contains a vague word
    const vagueRe =
      /\b(?:clean|modern|easy|simple|fast|quickly|about|around|some|a\s+few|several|many|etc)\b/i;
    const confirmedFindings = findings.filter((f) => f.status === STATUS.CONFIRMED);
    for (const c of confirmedFindings) {
      expect(vagueRe.test(c.quote), `Confirmed quote "${c.quote}" should not contain vague words`).toBe(false);
    }
  });

  it('buildHighlightedSegments prefers the shortest quote and does not stack overlapping marks', () => {
    const text = 'Include a menu, a booking form and a contact page.';
    const segments = buildHighlightedSegments(text, [
      { status: STATUS.CONFIRMED, field: 'features', source: 'ai', start: 0, end: 30 },
      { status: STATUS.CONFIRMED, field: 'features', source: 'rules', start: 18, end: 30 },
    ]);
    const marked = segments.filter((s) => s.match !== null);
    expect(marked).toHaveLength(1);
    expect(marked[0].text).toBe('booking form');
    expect(segments.map((s) => s.text).join('')).toBe(text);
  });

  it('formatAiOutcomeMessage handles timeout, failure, no usable findings, and success', () => {
    const timedOut = formatAiOutcomeMessage({ ok: false, status: 504 });
    expect(timedOut.type).toBe('warning');
    expect(timedOut.text).toContain('timed out');
    expect(timedOut.text).toContain('rules-based');

    const failed = formatAiOutcomeMessage({
      ok: false,
      status: 503,
      error: 'GEMINI_API_KEY is missing',
    });
    expect(failed.type).toBe('warning');
    expect(failed.text).toContain('GEMINI_API_KEY is missing');
    expect(failed.text).toContain('rules-based');

    const noUsable = formatAiOutcomeMessage({
      ok: true,
      status: 200,
      acceptedCount: 0,
      discardedCount: 1,
      duplicateCount: 2,
    });
    expect(noUsable.type).toBe('info');
    expect(noUsable.text).toContain('no usable new findings');
    expect(noUsable.text).toContain('1 discarded');
    expect(noUsable.text).toContain('2 duplicates dropped');

    const added = formatAiOutcomeMessage({
      ok: true,
      status: 200,
      acceptedCount: 2,
    });
    expect(added.type).toBe('info');
    expect(added.text).toContain('2 quote-verified findings');
  });
});
