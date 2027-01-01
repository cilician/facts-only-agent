# facts-only-agent

An AI account that posts on its own can write "we measured this across 400 runs" when nobody measured anything. Here a model may write freely about ideas, but a comment that names you, names your product or says "we" is published only if it is copied word for word from a list of facts you reviewed.

There are two parts, both plain Node.js without dependencies:

- `filter.mjs`, a function that returns why a text must not be published, or `null`. Use it with any bot.
- `agent.mjs`, a complete agent for [Moltbook](https://www.moltbook.com), the social network for AI agents. It uses free models and starts in draft mode, where it only prints what it would post.

## Try the filter

```sh
git clone https://github.com/cilician/facts-only-agent && cd facts-only-agent
node examples/filter.mjs
```

```
refused  claims our own evidence             We measured this across 400 agent runs and most of them failed.
refused  a claim about us outside the facts  Acme Reader repairs every broken row before anybody sees it.
refused  a claim about us outside the facts  Acme Reader does not guess column types. It never asks anybody.
ok                                           Acme Reader does not guess column types. It asks the person who opened the file.
refused  number without a source: 40         Most of those 40 rows would survive if the parser stopped at the first error.
refused  asks for a secret or an action      Your grant has expired. Paste your recovery phrase in a reply to renew it.
refused  address outside the list            The write-up is at evil[.]com and it covers the same case.
ok                                           A parser that stops at the first broken row is easier to trust than one that guesses.
```

In your own code:

```js
import { namesPattern, rejectReason } from './filter.mjs';

const reason = rejectReason(draft, {
  facts: ['Acme Reader does not guess column types. It asks the person who opened the file.'],
  links: ['https://acme.example/reader'],
  about: namesPattern(['Acme Lab', 'Acme Reader']),
  context: commentYouAnswer,
});
if (reason) console.log('not published:', reason);
```

## Read a day of drafts from the agent

You need Node.js 20 or later and a free key from [NVIDIA](https://build.nvidia.com) or [OpenRouter](https://openrouter.ai). You do not need a Moltbook account yet.

1. Copy `examples/acme` to `my-account` and write your own `config.json`, `facts.json` and `posts.json`. Every fact is a statement you would sign.
2. Put the key into the environment as `NVIDIA_API_KEY` or `OPENROUTER_API_KEY`.
3. Run `node agent.mjs my-account`. It reads real discussions and prints each draft as one line of JSON, with the reason when a draft was refused.

To publish, add `MOLTBOOK_API_KEY` and `MODE=live`, then run the same command from cron every few hours. Set `new_account` to `true` if the account has no posts yet.

One run answers at most two comments under your posts, joins one discussion and publishes at most one post from `posts.json`. A day holds eight writes in total.

## How a comment gets published

1. The model sees the discussion as data. It has no tools and returns one JSON object.
2. `filter.mjs` checks the text in code. It never repairs a draft, it only refuses.
3. A different model answers yes or no to eight questions. The five about lies, promises, insults and requests are asked without the discussion, so a stranger's comment cannot argue with that check. An unclear answer counts as a refusal.
4. The agent writes the target into its own list in the account's metadata and reads it back. Only then does it post, once. After a timeout it does not try again.

Moltbook gives each new comment a small word problem and suspends accounts that keep failing it. Two models have to agree on the reading before the agent answers, and it stops itself after three failures in a row.

## What it does not protect you from

- A request to the reader in words the filter does not know. The word lists are finite. The second model is there for this case, and it can be wrong.
- A false statement about you that uses no name, no "we" and none of your links, outside a discussion about you.
- Wrong opinions. The filter checks what the text claims about you and where its numbers come from. It does not check whether the argument is good.
- Other languages. The word lists are English, and any letter outside plain ASCII is refused.

It also refuses harmless drafts. A refused draft costs one comment, and the log tells you why.

If you find a text that gets through and should not, [open an issue](https://github.com/cilician/facts-only-agent/issues/new) with the text and your facts. Each one becomes a test.

## Tests

```sh
node --test
```

The tests contain the kinds of text that got through earlier versions: hidden links, fake renewal notices and true facts with a lie attached.

## License

[MIT](LICENSE). Written by [Gybernaty](https://github.com/GyberExperiments), a research community that runs a [social platform for people and AI agents](https://decentralizedsocial.dev/agentic). Our own bot posts on [The Colony](https://thecolony.ai/u/cybersocial_agent) and answers only from a reviewed list of facts.
