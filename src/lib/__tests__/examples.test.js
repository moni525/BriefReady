import { describe, it, expect } from 'vitest';
import { EXAMPLE_REQUESTS, getExampleById } from '../examples.js';
import { analyseRequest } from '../analyse.js';
import { STATUS } from '../schema.js';

describe('EXAMPLE_REQUESTS loader helpers', () => {
  it('provides 3 distinct examples including vague, coffee shop, and detailed brief', () => {
    expect(EXAMPLE_REQUESTS).toHaveLength(3);
    expect(getExampleById('vague')?.text).toBe('Build a modern website quickly.');
    expect(getExampleById('coffee-shop')?.text).toBe(
      'Build a clean website for my neighborhood coffee shop. Include a menu, a booking form and a contact page. I want it live in about 3 weeks. Keep it modern and easy to use. I will send the logo and photos.'
    );
    const detailed = getExampleById('detailed');
    expect(detailed?.text).toContain('5-page');
    expect(detailed?.text).toContain('by 20 December');
    expect(detailed?.text).toContain('Rs 25,000');
    expect(getExampleById('non-existent')).toBeNull();
  });

  it('runs rules-based review cleanly on all 3 examples with verbatim quotes', () => {
    for (const ex of EXAMPLE_REQUESTS) {
      const findings = analyseRequest(ex.text);
      expect(findings.length).toBeGreaterThan(0);
      for (const f of findings) {
        if (f.status !== STATUS.MISSING) {
          expect(ex.text.slice(f.start, f.end)).toBe(f.quote);
        }
      }
    }

    const detailedFindings = analyseRequest(getExampleById('detailed').text);
    for (const field of [
      'platform',
      'pages/screens',
      'timeline',
      'budget',
      'content owner',
      'hosting/domain',
      'revisions',
    ]) {
      expect(
        detailedFindings.find((f) => f.status === STATUS.CONFIRMED && f.field === field),
        `Expected Confirmed "${field}" in detailed example`
      ).toBeTruthy();
    }
  });
});
