import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
// js-yaml is the parser Astro itself uses for content files.
import { load } from 'js-yaml';
import { OLD_ANSWER_CODES, findAnswer, readAnswerLink } from '../../src/lib/email-answer-link';

// The answer page (/answer/, /en/answer/) picks its text by the `source` and `answer` values in
// the link; links in emails sent before the rename carry `mail`, `odp` and Polish answer codes,
// which must reach the same text. Both languages read the same set of values, so an email in
// either language can link the same answers. These tests catch a language file that drifts from
// the other, and an old link that loses its text.

interface Text {
  heading: string;
  text: string;
}

interface Pair {
  source: string;
  answer: string;
}

type Answer = Text & Pair;

interface AnswersFile {
  title: string;
  description: string;
  fallback: Text;
  answers: Answer[];
}

const LANGUAGES = ['pl', 'en'] as const;

function answersFile(language: (typeof LANGUAGES)[number]): AnswersFile {
  return load(readFileSync(`src/content/email-answers/${language}.yaml`, 'utf8')) as AnswersFile;
}

const pairKey = ({ source, answer }: Pair) => `${source}/${answer}`;
const isOldCode = (code: string) => Object.prototype.hasOwnProperty.call(OLD_ANSWER_CODES, code);

/** The pairs one list has and the other lacks, both ways. Empty when the lists hold the same pairs. */
function pairDifference(a: Pair[], b: Pair[]): string[] {
  const left = new Set(a.map(pairKey));
  const right = new Set(b.map(pairKey));
  return [...[...left].filter((key) => !right.has(key)), ...[...right].filter((key) => !left.has(key))].sort();
}

test('email answers: both languages hold the same source + answer pairs', () => {
  expect(pairDifference(answersFile('pl').answers, answersFile('en').answers)).toEqual([]);
});

test('email answers: the comparison reports a pair one language lacks (counter-example)', () => {
  const pl = [{ source: 'n3', answer: 'will-try' }, { source: 'n3', answer: 'later' }];
  const en = [{ source: 'n3', answer: 'will-try' }, { source: 'n3', answer: 'not-now' }];
  expect(pairDifference(pl, en)).toEqual(['n3/later', 'n3/not-now']);
});

// The day-12 email (n3) links these three answers in both languages.
test('email answers: the day-12 email answers are all there', () => {
  for (const language of LANGUAGES) {
    const keys = answersFile(language).answers.map(pairKey);
    expect(keys, language).toEqual(expect.arrayContaining(['n3/will-try', 'n3/later', 'n3/not-for-me']));
  }
});

// The answer-page links the emails carry with the old names, and the same answers with the new
// ones: the live day-12 email's three answers, and "Yes, I'm already using it" in the earlier
// owners' opt-in, its resend, the rewritten day-12 email and the day-14 end notice.
const SENT_LINKS = [
  { sent: '?mail=n3&odp=sprobuje', renamed: '?source=n3&answer=will-try' },
  { sent: '?mail=n3&odp=pozniej', renamed: '?source=n3&answer=later' },
  { sent: '?mail=n3&odp=nie-dla-mnie', renamed: '?source=n3&answer=not-for-me' },
  { sent: '?mail=opt-in&odp=uzywam', renamed: '?source=opt-in&answer=already-using' },
  { sent: '?mail=opt-in-2&odp=uzywam', renamed: '?source=opt-in-2&answer=already-using' },
  { sent: '?mail=n3&odp=uzywam', renamed: '?source=n3&answer=already-using' },
  { sent: '?mail=n4&odp=uzywam', renamed: '?source=n4&answer=already-using' },
];

for (const language of LANGUAGES) {
  test(`email answers ${language}: no pair repeats`, () => {
    const keys = answersFile(language).answers.map(pairKey);
    expect(keys.length).toBe(new Set(keys).size);
  });

  test(`email answers ${language}: title, description, fallback and every answer have text`, () => {
    const file = answersFile(language);
    const texts = [file.title, file.description, file.fallback.heading, file.fallback.text];
    for (const answer of file.answers) texts.push(answer.source, answer.answer, answer.heading, answer.text);
    for (const value of texts) expect(typeof value === 'string' && value.trim().length > 0, String(value)).toBe(true);
  });

  // A link's old code becomes its English one, so an entry keyed by an old code could never show.
  test(`email answers ${language}: every answer is keyed by its English code, never an old one`, () => {
    expect(answersFile(language).answers.map((a) => a.answer).filter(isOldCode)).toEqual([]);
  });

  test(`email answers ${language}: each email link shows the same answer with the old names and the new`, () => {
    const { answers } = answersFile(language);
    for (const { sent, renamed } of SENT_LINKS) {
      const entry = findAnswer(answers, renamed);
      expect(entry, renamed).toBeTruthy();
      expect(findAnswer(answers, sent), sent).toBe(entry);
    }
  });

  test(`email answers ${language}: "already using it" in the day-12 email, ?source=n3&answer=already-using and ?mail=n3&odp=uzywam`, () => {
    const { answers } = answersFile(language);
    const entry = answers.find((a) => a.source === 'n3' && a.answer === 'already-using');
    expect(entry).toBeTruthy();
    expect(findAnswer(answers, '?source=n3&answer=already-using')).toBe(entry);
    expect(findAnswer(answers, '?mail=n3&odp=uzywam')).toBe(entry);
  });
}

// The link reader on its own, with "Yes, I'm already using it" in the day-12 email (n3) and the
// day-14 end notice (n4), and "later" in the planner's "Why not?" email (a6).
const ENTRIES: Answer[] = [
  { source: 'n3', answer: 'already-using', heading: 'Day 12', text: 'already using it' },
  { source: 'n4', answer: 'already-using', heading: 'Day 14', text: 'already using it' },
  { source: 'a6', answer: 'later', heading: 'Why not?', text: 'later' },
];

test('email answer link: the new names pick the answer', () => {
  expect(findAnswer(ENTRIES, '?source=n3&answer=already-using')).toBe(ENTRIES[0]);
  expect(findAnswer(ENTRIES, '?source=a6&answer=later')).toBe(ENTRIES[2]);
});

test('email answer link: an old link (mail, odp, Polish code) picks the same answer', () => {
  expect(readAnswerLink('?mail=n3&odp=uzywam')).toEqual({ source: 'n3', answer: 'already-using' });
  expect(findAnswer(ENTRIES, '?mail=n3&odp=uzywam')).toBe(ENTRIES[0]);
  expect(findAnswer(ENTRIES, '?mail=a6&odp=pozniej')).toBe(ENTRIES[2]);
});

test('email answer link: a new name wins over an old one in the same link', () => {
  expect(findAnswer(ENTRIES, '?source=n4&mail=n3&answer=already-using&odp=pozniej')).toBe(ENTRIES[1]);
});

test('email answer link: anything else picks nothing, so the general thank-you shows', () => {
  for (const search of [
    '',
    '?source=n3',
    '?answer=already-using',
    '?source=x&answer=y',
    '?source=N3&answer=already-using',
    '?mail=n3&odp=UZYWAM',
    '?source=n3&answer=constructor',
  ]) {
    expect(findAnswer(ENTRIES, search), search).toBeUndefined();
  }
});

// The naming rules: English codes, lowercase with hyphens; an English code is never itself an old one.
test('email answer link: every old answer code maps to a lowercase, hyphenated English code', () => {
  for (const [oldCode, code] of Object.entries(OLD_ANSWER_CODES)) {
    expect(code, oldCode).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect(isOldCode(code), code).toBe(false);
  }
});
