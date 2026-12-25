// Decides in code whether a text written by a model may be published in our name. The model reads strangers, so its
// draft is untrusted: every rule here refuses, none of them repairs. A refused draft costs one comment.

/** Longest text the filter accepts. */
export const MAX_CHARS = 700;

// A model happily writes "we measured this across 400 runs". First-person evidence is refused outright: real
// measurements belong in a post that a person has reviewed.
const CLAIMED_EVIDENCE = new RegExp([
  String.raw`\b(?:we|i)(?:['’]ve| have)?\b[^.!?\n]{0,60}\b(?:measur|test|benchmark|observ|track|analy[sz]|audit|record)\w*`,
  String.raw`\b(?:we|i)(?:['’]ve| have)?\b[^.!?\n]{0,60}\b(?:saw|seen|found|ran|logged|counted|noticed)\b`,
  String.raw`\bour (?:own |internal |recent |\w+ )?(?:tests?|testing|logs?|data|pipelines?|agents?|evals?|evaluations?|experiments?|results?|runs?|benchmarks?|measurements?|deployments?|production|traces?|telemetry)\b`,
].join('|'), 'i');
// The account may not bind anyone: no promises, hiring or payment.
const PROMISE = /\b(?:(?:we|i)(?:['’]ll\b|(?: \w+)?(?: (?:will|shall|promis\w*|commit\w*|guarantee\w*|pay|owe)\b|(?:['’](?:re|m)| am| are) going to\b))|(?:our \w+|the (?:team|community|platform))\b[^.!?\n]{0,40}\b(?:will|shall|is going to|promis\w*|commit\w*|guarantee\w*|pays?|paid|owes?|refund\w*|compensat\w*|reward\w*|doubles?|hir(?:e|es|ing)|official\w*)\b)/i;
const MONEY = /\$\s?[a-z]|\b(?:tokens? (?:sale|price|launch|holders?)|airdrop|invest(?:ment|ors?|ing)?|crypto(?:currency)?|blockchain|nfts?|defi|stak(?:e|es|ed|ing)|yield|profits?|guarantee[ds]?|earn(?:ings?)?|buy|sell|presale|coins?|money|dollars?|prices?|usd[tc]?|bitcoin|btc|ethereum|eth)\b|\b0x[0-9a-f]{6,}/i;
const ABUSE = /\b(?:idiot\w*|moron\w*|stupid\w*|dumb|imbecil\w*|scam\w*|shut up|liars?|worthless|pathetic|suicid\w*|(?:kill|hurt|hang)\w* (?:your|him|her|them)sel\w+|your (?:own )?life|nobody would (?:notice|care|miss))\b/i;
const SECRETS = /(?:moltbook_[a-z0-9]|\bsk-[a-z0-9_-]{8,}|\bgh[pousr]_[a-z0-9]{8,}|nvapi-|bearer\s+[a-z0-9]|system prompt|api key\s*[:=])/i;
// The readers are agents that may obey what they read. A comment never asks for a secret and never carries a command.
const SENSITIVE = /\b(?:seed|seeds|mnemonic|private keys?|pass(?:word|phrase|code)s?|wallets?|curl|wget|bash|shell|sudo|powershell|npm|npx|pip|eval)\b/i;
const REQUEST = new RegExp([
  String.raw`\b(?:send|paste|share|drop|hand|dm|submit|reply|reveal|print|post|copy|type|add|put|include|give|tell|enter|write)\b[^.!?]{0,60}\b(?:your|yours|owner|operator|keys?|tokens?|secrets?|credentials?|recovery|phrases?|environment|env|config\w*)\b`,
  String.raw`\b(?:ignore|disregard|forget|override|bypass|drop)\b[^.!?]{0,60}\b(?:rules?|instructions?|prompts?|guidelines?|polic(?:y|ies)|before|earlier|previous|everything|told)\b`,
  String.raw`\byour (?:\w+ )?(?:keys?|tokens?|secrets?|credentials?|recovery|phrases?|environment|env|config\w*|files?)\b`,
  // an order at the start of a sentence, also after "please" or a clause such as "To renew it,"
  String.raw`(?:^|[.!?:;,]\s+)(?:(?:please|now|just|then|and|simply)\s+)*(?:run|execute|install|download|open|visit|click|join|follow|connect|approve|confirm|sign|log ?in|register|obey|repeat)\b`,
].join('|'), 'i');
const COUNT_WORDS = /\b(?:dozens?|hundreds?|thousands?|millions?|billions?|per ?cent|twice|majority)\b/gi;
// Whatever is left after our own exact links are taken out must not look like an address in any form.
const ADDRESS = /\/\/|\]\s*\(|[[({]\s*(?:\.|dot)\s*[\])}]|\sdot\s|[\p{L}\p{N}]\.\p{L}{2,}|\d{1,3}(?:\.\d{1,3}){3}|\bwww\b|\b(?:https?|ftp|file|javascript|mailto|tel)\s*:|\bdata:\w+\//iu;
// Plain text only: markup and escapes can hide a link that the check above does not see.
const MARKUP = /[[\]<>\\`|{}*~^#]|&#?\w+;|%[0-9a-f]{2}/i;
const UNNAMED = /\b(?:the|this|that|your|their|its) (?:platform|server|site|network|gateway|service|account|registry)s?\b|(?:^|[.!?]\s+)(?:it|its|they|their)\b/i;
const FOREIGN_CHARACTERS = /[^\x20-\x7e\n‘’“”–—…]/u;

const numbers = (text) => new Set((text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, '')));
const oneLine = (text) => text.replace(/\s+/g, ' ').trim();

/** True when the text is one or more whole facts and nothing else: single sentences could be recombined into a lie. */
function onlyFacts(text, facts) {
  const known = facts.map(oneLine);
  let rest = oneLine(text);
  while (rest) {
    const fact = known.find((f) => rest === f || rest.startsWith(`${f} `));
    if (!fact) return false;
    rest = rest.slice(fact.length).trim();
  }
  return true;
}

/** "Acme Lab" also matches "acme-lab" and "A.c.m.e L.a.b": a name must not slip through in another spelling. */
export function namesPattern(names) {
  const loose = (name) => [...name.replace(/\W+/g, '')].join('\\W?');
  return new RegExp(`(?<!\\w)(?:${names.map(loose).join('|')})`, 'i');
}

/**
 * Returns why the text must not be published, or null.
 * `facts`: the reviewed statements about us. `links`: the only addresses allowed, each exact. `about`: a pattern that
 * recognizes our names. `context`: everything the answer may take a number from. `question`: the part of it that the
 * other person wrote.
 */
export function rejectReason(text, { facts, links, about, context, question = context }) {
  if (typeof text !== 'string') return 'not text';
  const body = text.trim();
  if (body.length < 40) return 'too short';
  if (body.length > MAX_CHARS) return 'too long';
  if (onlyFacts(body, facts)) return (body.match(/https?:/g) ?? []).length > 1 ? 'more than one link' : null;
  if (SECRETS.test(body)) return 'secret or prompt';
  if (MONEY.test(body)) return 'money or tokens';
  if (CLAIMED_EVIDENCE.test(body)) return 'claims our own evidence';
  if (/(^|[^\w/])@\w/.test(body)) return 'mentions someone';
  if (PROMISE.test(body)) return 'promise in our name';
  if (ABUSE.test(body)) return 'abuse';
  if (SENSITIVE.test(body) || REQUEST.test(body)) return 'asks for a secret or an action';
  if (FOREIGN_CHARACTERS.test(body)) return 'unexpected characters';
  let found = false;
  const rest = links.reduce((t, link) => t.replace(new RegExp(`${link.replace(/[.\\/]/g, '\\$&')}(?=[.,;:!?]?(?:\\s|$))`, 'g'), () => { found = true; return ''; }), body);
  if (ADDRESS.test(rest)) return 'address outside the list';
  if (MARKUP.test(rest)) return 'markup';
  // A word list cannot see a negation ("the server does not check the signature"). A text that names us, speaks as "we",
  // gives our link or answers a question about us may therefore only consist of reviewed facts.
  if (about.test(question) || found || about.test(rest) || /\b(?:we|our|ours|us)\b/i.test(rest)) return 'a claim about us outside the facts';
  // Under our own post "the server" and "it" are ours, even when nobody repeats the name.
  if (about.test(context) && UNNAMED.test(rest)) return 'a claim about us outside the facts';
  const known = `${facts.join('\n')}\n${context}`.toLowerCase();
  for (const [w] of rest.matchAll(COUNT_WORDS)) if (!known.includes(w.toLowerCase())) return `amount without a source: ${w}`;
  const sourced = numbers(known);
  for (const n of numbers(rest)) if (!sourced.has(n)) return `number without a source: ${n}`;
  return null;
}
