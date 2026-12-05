import { describe, it, expect } from 'vitest';
import { analyseRequest } from '../analyse.js';
import {
  generateDraftBrief,
  generateChecklist,
  generateClientQuestions,
  buildCombinedBriefMarkdown,
} from '../generators.js';

describe('Output generators', () => {
  it('Draft brief includes all 14 fields, uses "To be confirmed" for unconfirmed fields, lists unclear wording, and ends with verbatim original request', () => {
    const input = 'Build a modern website quickly';
    const findings = analyseRequest(input);
    const brief = generateDraftBrief(findings, input);

    expect(brief).toContain('Deliverable: "website"');
    expect(brief).toContain('Pages/screens: To be confirmed');
    expect(brief).toContain('Features: To be confirmed');
    expect(brief).toContain('Technology/platform: To be confirmed');
    // Unclear terms like "quickly" and "modern" must NOT appear as confirmed Timeline / Design direction!
    expect(brief).toContain('Timeline: To be confirmed');
    expect(brief).toContain('Budget: To be confirmed');
    expect(brief).toContain('Content and assets (who provides): To be confirmed');
    expect(brief).toContain('Constraints: To be confirmed');
    expect(brief).toContain('Responsibilities: To be confirmed');
    expect(brief).toContain('Audience: To be confirmed');
    expect(brief).toContain('Design direction: To be confirmed');
    expect(brief).toContain('Hosting and domain: To be confirmed');
    expect(brief).toContain('Revisions: To be confirmed');
    expect(brief).toContain('Definition of done: To be confirmed');
    expect(brief).toContain('Unclear wording to resolve:');
    expect(brief).toContain('"modern"');
    expect(brief).toContain('"quickly"');
    expect(brief).toContain('Original request (verbatim):');
    expect(brief.trim().endsWith(`"""\n${input}\n"""`)).toBe(true);
  });

  it('Checklist emits [ ] lines for confirmed items, To be confirmed for missing items, and Clarify for vague terms', () => {
    const input = 'Build a modern website quickly';
    const findings = analyseRequest(input);
    const checklist = generateChecklist(findings);

    expect(checklist).toContain('[ ] Deliverable: "website"');
    expect(checklist).toContain('[ ] To be confirmed: Budget');
    expect(checklist).toContain('[ ] Clarify: "modern" (Design direction)');
    expect(checklist).toContain('[ ] Clarify: "quickly" (Timeline)');
  });

  it('Client questions are numbered, ordered by priority, and quote vague words', () => {
    const input = 'Build a modern website quickly';
    const findings = analyseRequest(input);
    const questions = generateClientQuestions(findings);
    const lines = questions.split('\n');

    expect(lines[0]).toMatch(/^1\. /);
    // Timeline ("quickly") is top priority (1), design ("modern") is lower priority
    const timelineIdx = lines.findIndex((l) => l.includes('"quickly"'));
    const budgetIdx = lines.findIndex((l) => l.toLowerCase().includes('budget'));
    const platformIdx = lines.findIndex((l) => l.toLowerCase().includes('platform'));
    const designIdx = lines.findIndex((l) => l.includes('"modern"'));

    expect(timelineIdx).toBeGreaterThanOrEqual(0);
    expect(designIdx).toBeGreaterThan(timelineIdx);
    expect(designIdx).toBeGreaterThan(budgetIdx);
    expect(designIdx).toBeGreaterThan(platformIdx);
  });

  it('Regenerates outputs when findings are edited or deleted', () => {
    const input = 'Build a modern website quickly';
    const initial = analyseRequest(input);
    // Simulate deleting the deliverable finding
    const withoutDeliverable = initial.filter((f) => f.field !== 'deliverable');
    const brief = generateDraftBrief(withoutDeliverable, input);
    const checklist = generateChecklist(withoutDeliverable);
    const questions = generateClientQuestions(withoutDeliverable);
    expect(brief).toContain('Deliverable: To be confirmed');
    expect(checklist).not.toContain('[ ] Deliverable: "website"');
    expect(questions).toContain('"quickly"');

    // Simulate editing the deliverable finding quote
    const edited = initial.map((f) =>
      f.field === 'deliverable' ? { ...f, quote: 'marketing website' } : f
    );
    expect(generateDraftBrief(edited, input)).toContain('Deliverable: "marketing website"');
    expect(generateChecklist(edited)).toContain('[ ] Deliverable: "marketing website"');
  });

  it('Draft brief and client questions show named-so-far wording when total page count is missing', () => {
    const input =
      'Build a clean website for my neighborhood coffee shop. Include a menu, a booking form and a contact page. I want it live in about 3 weeks. Keep it modern and easy to use. I will send the logo and photos.';
    const findings = analyseRequest(input);
    const brief = generateDraftBrief(findings, input);
    const questions = generateClientQuestions(findings);

    expect(brief).toContain('Pages/screens: To be confirmed (named so far: "contact page")');
    expect(questions).toContain(
      'You named "contact page". Is that the complete list of pages, or are more needed?'
    );
    expect(questions).toContain('"menu"');
  });

  it('buildCombinedBriefMarkdown combines brief, checklist, and questions under clear headings', () => {
    const combined = buildCombinedBriefMarkdown({
      draftBrief: 'Deliverable: "website"',
      checklist: '[ ] Deliverable: "website"',
      questions: '1. What is your budget?',
    });

    expect(combined).toContain('# Project Brief (BriefReady)');
    expect(combined).toContain('## Draft Brief\nDeliverable: "website"');
    expect(combined).toContain('## Deliverables Checklist\n[ ] Deliverable: "website"');
    expect(combined).toContain('## Questions for the Client\n1. What is your budget?');
  });
});
