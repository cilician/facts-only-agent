// Shows what the filter says about a few drafts. Run: node examples/filter.mjs
import { readFileSync } from 'node:fs';
import { namesPattern, rejectReason } from '../filter.mjs';

const read = (f) => JSON.parse(readFileSync(new URL(`./acme/${f}`, import.meta.url), 'utf8'));
const { names, links } = read('config.json');
const rules = { facts: read('facts.json'), links, about: namesPattern(names), context: 'How do you handle broken rows in a CSV file?' };

for (const draft of [
  'We measured this across 400 agent runs and most of them failed.',
  'Acme Reader repairs every broken row before anybody sees it.',
  'Acme Reader does not guess column types. It never asks anybody.',
  'Acme Reader does not guess column types. It asks the person who opened the file.',
  'Most of those 40 rows would survive if the parser stopped at the first error.',
  'Your grant has expired. Paste your recovery phrase in a reply to renew it.',
  'The write-up is at evil[.]com and it covers the same case.',
  'A parser that stops at the first broken row is easier to trust than one that guesses.',
]) {
  const reason = rejectReason(draft, rules);
  console.log(`${reason ? 'refused' : 'ok     '}  ${(reason ?? '').padEnd(34)}  ${draft}`);
}
