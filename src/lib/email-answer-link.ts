// How the email answer page (/answer/, /en/answer/) reads its link. `source` is the email the
// click came from (an email code such as `n3`) and `answer` the answer clicked (an English code
// such as `already-using`), named by the shared naming rules
// (D:/Dev/Creative-Sparks/AI-Agents/_Shared context/naming/README.md). The content files in
// src/content/email-answers/ key their entries by the same two values.
//
// EmailAnswerSection.astro runs these steps in an inline script (so the right text shows before
// the page is painted), with OLD_ANSWER_CODES passed in. Change both together.

/**
 * Old links. Emails sent before the rename of 2026-11-30 carry `mail` for `source`, `odp` for
 * `answer`, and Polish answer codes. Each old code maps to its English code (the naming page's
 * table, plus the three answers of the day-12 planner email live before its 2026-11-29 rewrite),
 * so those links still find their text.
 *
 * Remove this map, and the `mail` and `odp` fallback below and in EmailAnswerSection.astro, once
 * no sent email carries the old names: the live day-12 reminders and the planner's "Why not?"
 * email have switched to `source` and `answer`, and their last old-name send is a few weeks old.
 */
export const OLD_ANSWER_CODES: Readonly<Record<string, string>> = {
  chce: 'want-it',
  uzywam: 'already-using',
  'nie-teraz': 'not-now',
  'nie-dziala': 'not-working',
  inne: 'other',
  wkrotce: 'soon',
  uruchomione: 'already-ran',
  'nie-startuje': 'wont-start',
  cena: 'price',
  pozniej: 'later',
  dopasowanie: 'fit',
  'darmowy-wystarcza': 'free-is-enough',
  sprobuje: 'will-try',
  'nie-dla-mnie': 'not-for-me',
};

export interface AnswerLink {
  source: string | null;
  answer: string | null;
}

/** The email and the answer a link names. New names win over old ones; an old answer code becomes its English code. */
export function readAnswerLink(search: string): AnswerLink {
  const params = new URLSearchParams(search);
  const source = params.get('source') ?? params.get('mail');
  const answer = params.get('answer') ?? params.get('odp');
  const isOldCode = answer !== null && Object.prototype.hasOwnProperty.call(OLD_ANSWER_CODES, answer);
  return { source, answer: isOldCode ? OLD_ANSWER_CODES[answer] : answer };
}

/** The entry a link picks, or undefined, which shows the general thank-you. */
export function findAnswer<T extends { source: string; answer: string }>(entries: readonly T[], search: string): T | undefined {
  const { source, answer } = readAnswerLink(search);
  return entries.find((entry) => entry.source === source && entry.answer === answer);
}
