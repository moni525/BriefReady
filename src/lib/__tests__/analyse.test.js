import { describe, it, expect } from 'vitest';
import { analyseRequest, validateRequestInput } from '../analyse.js';
import { MAX_REQUEST_CHARS, REQUIRED_DECISIONS, STATUS } from '../schema.js';
import { SAMPLE_REQUESTS } from './samples.js';

describe('analyseRequest (pure rules engine)', () => {
  it('returns empty array for empty or whitespace-only input', () => {
    expect(analyseRequest('')).toEqual([]);
    expect(analyseRequest('   \n  ')).toEqual([]);
    expect(analyseRequest(null)).toEqual([]);
  });

  it('has at least 15 sample vague/detailed requests', () => {
    expect(SAMPLE_REQUESTS.length).toBeGreaterThanOrEqual(15);
  });

  for (const sample of SAMPLE_REQUESTS) {
    describe(`Sample: ${sample.name}`, () => {
      const findings = analyseRequest(sample.text);

      it('enforces the honesty rule: every Confirmed/Unclear quote exists verbatim at [start, end]', () => {
        for (const finding of findings) {
          if (finding.status === STATUS.MISSING) {
            expect(finding.quote).toBe('');
            expect(finding.start).toBe(-1);
            expect(finding.end).toBe(-1);
          } else {
            expect(finding.quote.length).toBeGreaterThan(0);
            expect(finding.start).toBeGreaterThanOrEqual(0);
            expect(finding.end).toBeGreaterThan(finding.start);
            expect(sample.text.slice(finding.start, finding.end)).toBe(finding.quote);
          }
          expect(finding.source).toBe('rules');
        }
      });

      it('covers all 12 required decisions', () => {
        const coveredFields = new Set(findings.map((f) => f.field));
        for (const req of REQUIRED_DECISIONS) {
          expect(coveredFields.has(req)).toBe(true);
        }
      });

      it('detects expected Confirmed, Unclear, and Missing findings', () => {
        for (const exp of sample.expectedConfirmed) {
          const match = findings.find(
            (f) =>
              f.status === STATUS.CONFIRMED &&
              f.field === exp.field &&
              f.quote.toLowerCase().includes(exp.quote.toLowerCase())
          );
          expect(match, `Expected Confirmed(${exp.field}: "${exp.quote}")`).toBeTruthy();
        }

        for (const exp of sample.expectedUnclear) {
          const match = findings.find(
            (f) =>
              f.status === STATUS.UNCLEAR &&
              f.field === exp.field &&
              f.quote.toLowerCase() === exp.quote.toLowerCase()
          );
          expect(match, `Expected Unclear(${exp.field}: "${exp.quote}")`).toBeTruthy();
          expect(match.reason).toBeTruthy();
          expect(match.question).toContain(match.quote);
        }

        for (const missingField of sample.expectedMissingFields) {
          const match = findings.find(
            (f) => f.status === STATUS.MISSING && f.field === missingField
          );
          expect(match, `Expected Missing(${missingField})`).toBeTruthy();
        }
      });
    });
  }

  describe('Fixes 1-3: named pages, ambiguous nouns, and edge cases', () => {
    it('flags named pages vs Pages/screens (total) and ambiguous nouns on the coffee shop request', () => {
      const request =
        'Build a clean website for my neighborhood coffee shop. Include a menu, a booking form and a contact page. I want it live in about 3 weeks. Keep it modern and easy to use. I will send the logo and photos.';
      const findings = analyseRequest(request);

      for (const f of findings) {
        if (f.status !== STATUS.MISSING) {
          expect(request.slice(f.start, f.end)).toBe(f.quote);
        }
      }

      expect(
        findings.find((f) => f.status === STATUS.CONFIRMED && f.field === 'deliverable' && f.quote === 'website')
      ).toBeTruthy();
      expect(
        findings.find((f) => f.status === STATUS.CONFIRMED && f.field === 'features' && f.quote === 'booking form')
      ).toBeTruthy();
      expect(
        findings.find((f) => f.status === STATUS.CONFIRMED && f.field === 'named pages' && f.quote === 'contact page')
      ).toBeTruthy();
      expect(
        findings.find((f) => f.status === STATUS.CONFIRMED && f.field === 'content owner' && f.quote === 'I will send the logo and photos')
      ).toBeTruthy();
      expect(
        findings.find((f) => f.status === STATUS.CONFIRMED && f.field === 'deliverable' && f.quote === 'logo')
      ).toBeUndefined();

      const totalPagesUnclear = findings.find(
        (f) =>
          f.status === STATUS.UNCLEAR &&
          f.displayField === 'Pages/screens (total)'
      );
      expect(totalPagesUnclear).toBeTruthy();
      expect(totalPagesUnclear.reason).toBe(
        'Only some pages are named; the total number is not stated'
      );

      const menuUnclear = findings.find(
        (f) => f.status === STATUS.UNCLEAR && f.quote === 'menu'
      );
      expect(menuUnclear).toBeTruthy();
      expect(menuUnclear.reason).toBe('Could be a page, a section or a feature');
      expect(menuUnclear.question).toContain('menu');

      for (const q of ['about 3 weeks', 'clean', 'modern', 'easy to use']) {
        expect(
          findings.find((f) => f.status === STATUS.UNCLEAR && f.quote === q),
          `Expected Unclear "${q}"`
        ).toBeTruthy();
      }
    });

    it('marks Pages/screens as Confirmed for "a 5-page website"', () => {
      const request = 'Build a 5-page website for our clinic.';
      const findings = analyseRequest(request);
      const pagesConfirmed = findings.find(
        (f) => f.status === STATUS.CONFIRMED && f.field === 'pages/screens'
      );
      expect(pagesConfirmed).toBeTruthy();
      expect(pagesConfirmed.quote).toBe('5-page website');
      expect(request.slice(pagesConfirmed.start, pagesConfirmed.end)).toBe(pagesConfirmed.quote);
      expect(
        findings.find((f) => f.displayField === 'Pages/screens (total)')
      ).toBeUndefined();
    });

    it('rejects empty and over-10,000-character inputs cleanly', () => {
      expect(validateRequestInput('').ok).toBe(false);
      expect(validateRequestInput('   ').ok).toBe(false);
      const tooLong = 'a'.repeat(MAX_REQUEST_CHARS + 1);
      const longCheck = validateRequestInput(tooLong);
      expect(longCheck.ok).toBe(false);
      expect(longCheck.error).toContain('10,000');
      expect(analyseRequest(tooLong)).toEqual([]);
    });

    it('handles HTML-like input safely as plain text with exact quote indices', () => {
      const xssInput = '<script>alert(1)</script> Build a <b>hi</b> website by 15 Dec.';
      const findings = analyseRequest(xssInput);
      const deliverable = findings.find(
        (f) => f.status === STATUS.CONFIRMED && f.field === 'deliverable'
      );
      expect(deliverable.quote).toBe('website');
      expect(xssInput.slice(deliverable.start, deliverable.end)).toBe('website');
    });

    it('handles a detailed request with zero vague terms', () => {
      const detailed =
        'Build a 5-page website in Next.js for college students with a contact form and Stripe. Follow our brand guidelines, deploy on Vercel, 2 rounds of revisions, I will send the copy and photos, budget is ₹40,000, launch by 15 Dec, done when live on our domain.';
      const findings = analyseRequest(detailed);
      expect(findings.filter((f) => f.status === STATUS.UNCLEAR)).toHaveLength(0);
      expect(findings.filter((f) => f.status === STATUS.MISSING)).toHaveLength(0);
    });
  });
});
