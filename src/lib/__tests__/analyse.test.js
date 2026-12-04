import { describe, it, expect } from 'vitest';
import { analyseRequest } from '../analyse.js';
import { REQUIRED_DECISIONS, STATUS } from '../schema.js';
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
});
