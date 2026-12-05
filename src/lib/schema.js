export const MAX_REQUEST_CHARS = 10000;

export const STATUS = {
  CONFIRMED: 'Confirmed',
  UNCLEAR: 'Unclear',
  MISSING: 'Missing',
};

export const BRIEF_FIELDS = [
  { key: 'deliverable', label: 'Deliverable' },
  { key: 'pages/screens', label: 'Pages/screens' },
  { key: 'features', label: 'Features' },
  { key: 'platform', label: 'Technology/platform' },
  { key: 'timeline', label: 'Timeline' },
  { key: 'budget', label: 'Budget' },
  { key: 'content owner', label: 'Content and assets (who provides)' },
  { key: 'constraints', label: 'Constraints' },
  { key: 'responsibilities', label: 'Responsibilities' },
  { key: 'audience', label: 'Audience' },
  { key: 'design direction', label: 'Design direction' },
  { key: 'hosting/domain', label: 'Hosting and domain' },
  { key: 'revisions', label: 'Revisions' },
  { key: 'definition of done', label: 'Definition of done' },
];

export const REQUIRED_DECISIONS = [
  'deliverable',
  'pages/screens',
  'features',
  'platform',
  'timeline',
  'budget',
  'content owner',
  'definition of done',
  'audience',
  'design direction',
  'hosting/domain',
  'revisions',
];

export const FIELD_LABELS = {
  ...Object.fromEntries(BRIEF_FIELDS.map((f) => [f.key, f.label])),
  'named pages': 'Named pages',
};

export const ALLOWED_FIELDS = new Set([
  ...BRIEF_FIELDS.map((f) => f.key),
  'named pages',
  'general',
]);

// Question priority order:
// 1: deadline, scope, content, budget, definition of done
// 2: platform, audience, hosting
// 3: design, revisions
export const FIELD_PRIORITY = {
  timeline: 1,
  deliverable: 2,
  'pages/screens': 3,
  'named pages': 3,
  features: 4,
  'content owner': 5,
  budget: 6,
  'definition of done': 7,
  platform: 8,
  audience: 9,
  'hosting/domain': 10,
  'design direction': 11,
  revisions: 12,
  constraints: 13,
  responsibilities: 14,
  general: 15,
};

export const DEFAULT_MISSING_QUESTIONS = {
  deliverable: 'What exact deliverable do you need (for example: website, web app, mobile app, or logo)?',
  'pages/screens': 'Which specific pages or screens need to be included?',
  features: 'What core features or user actions must work in the first version?',
  platform: 'Do you have a preferred platform or technology stack, or should we recommend one?',
  timeline: 'What is your target launch date or hard deadline?',
  budget: 'What budget range have you allocated for this project?',
  'content owner': 'Who will provide the text copy, logo, photos, and other brand assets?',
  'definition of done': 'What needs to be true for you to consider the project complete and ready for sign-off?',
  audience: 'Who is the primary target audience or user group for this project?',
  'design direction': 'Do you have brand guidelines, colour preferences, or reference sites you like (and why)?',
  'hosting/domain': 'Do you already own a domain and hosting account, or should setup be included?',
  revisions: 'How many rounds of feedback and revisions should be included in the scope?',
};
