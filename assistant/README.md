# Website assistant (Durham Web Design)

A chat assistant for durhamweb.design, named Epic. The name is set in two places: `NAME` at the top of `/assets/js/assistant.js` and the first line of the system prompt in `chat.php`. It answers questions about the business from a fixed set of facts and can pass a visitor's details to the Epic OS lead inbox.

- `chat.php`: the server endpoint. Holds the facts and rules (the system prompt), calls the Claude API, enforces limits.
- `/assets/js/assistant.js`: the chat button and panel.
- Styles: the "Website assistant widget" block at the end of `/assets/css/site.css`.

The API key stays on the server. With no key, `chat.php?status=1` returns `{"enabled":false}` and the chat button never appears, so this code is safe to deploy before the key exists.

## Going live

1. Add one line to `/etc/epic-ops.env` on the server (no comment lines in that file):
   `ANTHROPIC_API_KEY=...`
2. Set a monthly spend limit on the key in the Claude Console.
3. Open https://durhamweb.design/assistant/chat.php?status=1 and confirm `{"enabled":true}`.
4. Reload the home page, open the chat button, and test:
   - a pricing question (should match the site),
   - a question it can't know (should say so and offer to pass it on),
   - a lead: give a name, an email and a need, then check the lead arrives in Epic OS.
5. To switch it off without removing the key: add `ASSISTANT_ENABLED=0`.

## Not yet tested against the real services (as of 2026-11-30)

Everything was tested against a local stand-in for the Claude API and the lead inbox. Two things can only be confirmed with the real key:

- the live Claude API accepts the request as written (model `claude-haiku-5-5`, header `anthropic-version: 2023-06-01`; both can be changed with `ASSISTANT_MODEL` and `ANTHROPIC_VERSION` in the env file);
- Leads from the chat are saved on this site (`ai_record_save` in `/ai/lib.php`) and show in the Inbox on `/ai/tools/`.

## Limits

| Limit | Value |
|---|---|
| One visitor message | 600 characters |
| Conversation sent to the model | last 12 messages |
| Reply length | 350 tokens |
| Per visitor | 12 messages per 10 minutes, 40 per day |
| All visitors | 400 messages per day (`ASSISTANT_DAILY_CAP`) |

The chat is also counted in the shared AI spend ledger in `/ai/lib.php` (default $1.00 a day, and the site-wide $40 a month cap). See `/ai/README.md`.

Only pages on durhamweb.design can call the endpoint. No conversation text is written to disk; only message counts are kept, against a keyed hash of the visitor's address.

## Changing what it knows

Edit the FACTS and RULES text in `chat.php`. Keep prices in step with the home page.
