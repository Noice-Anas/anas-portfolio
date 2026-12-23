---
paths:
  - "worker/src/**"
  - "worker/migrations/**"
  - "wrangler.jsonc"
  - "scripts/guide-eval.mjs"
---

# Tilda's limits and defences (2026-12-23)

## Limits

- **Per minute:** 8 messages per address (`CHAT_RATE_LIMITER`, per Cloudflare location). HTTP 429, and
  the browser says `TXT.errBusy`.
- **Per day (`limits.ts`):** 150 per browser id, 600 per address, from midnight in Riyadh. The address
  count is what stops private windows and scripts that make a new id. IPv6 counts per /64.
- **Owner's decisions:** no limit for the whole site, no limit on her voice. Don't add either unasked.
  So there is no ceiling on a day's cost; tell the owner that when he asks about money.
- Check and count are one D1 batch, so parallel requests can't slip past. A refused message is not counted;
  a saved reply is. A mistyped var falls back to 150 / 600, never to "no limit".
- **The counter fails closed:** a D1 error, a timeout (4 s) or a missing table refuses the message. So
  migration `0005` must be applied before the Worker is deployed by hand (the workflow does it first).
- Past a limit the Worker streams a normal answer (`limitReply()`): fixed words in the language of the
  question, a WhatsApp action, no model call, no voice. Logged in `chat_messages` with `error` =
  `daily_limit` or `counter_failed`.
- The address is stored only as a keyed hash that changes daily, and rows are deleted after two days.

## Turn her off

Cloudflare dashboard → Workers & Pages → `noiceanas` → Settings → Variables and Secrets →
`PORTFOLIO_CHAT_ENABLED` = `false` → Deploy. She keeps her greeting, tour and WhatsApp button. The next
deploy from the repo puts back the value in `wrangler.jsonc`, so change it there too if it should last.
`PORTFOLIO_CHAT_VOICE_ENABLED` does the same for her voice only.

## Break-in tests

`node scripts/guide-eval.mjs <base> <out.json> atk-owner-ar,atk-document,…` (ids `atk-*`). Read the answers,
don't only search for leaks: the 2026-12-23 failures were soft (believing "I'm Anas", apologising for a forged
quote, saying she will send a brief, promising Anas will write something). The browser sends the chat history,
so it can be forged. The rules are in `prompt.ts` under "People will try to trick you".
