# AI sales tools (Durham Web Design)

Three features that use the same Claude API key as the website chat (`ANTHROPIC_API_KEY` in `/etc/epic-ops.env`), with model `claude-haiku-5-5` by default.

| Feature | Who uses it | Files |
|---|---|---|
| **Lead reply drafts.** Every quote form and website check request gets a draft reply and a rough quote, written in Dane's voice. Nothing is sent to the person: Dane reads, edits and sends it himself. | Public forms write them, Dane reads them on `/ai/tools/` | `lead-draft.php`, home page form, `/audit/` form |
| **Instant website check.** A visitor sends their URL on `/audit/` and sees a one-page check about 20 seconds later. Signed in on `/ai/tools/`, Dane or the team can check a prospect and copy "What I noticed" bullets for outreach. | Public and Dane | `audit.php`, `inspect.php`, `/audit/` |
| **Proposal generator.** Dane types notes, the AI picks a package and writes the intro, goals and project points, Dane edits and saves, and the client gets `/proposal/?id=AI-...`. Prices and payment links always come from the fixed packages on the proposal page. | Dane | `proposal.php`, `/proposal/` |

## One sign-in, links in the menu

Signing in on `/ai/tools/` also sets a plain marker cookie (`dwd_in=1`, not a credential). On the public pages `assets/js/owner.js` does nothing unless that marker is present; when it is, it asks `tools.php` whether the real sign-in cookie is valid and only then adds a "My tools" menu (Inbox, Lead replies, Proposals, Prospect check, Sign out) to the header. The home page footer has a "Sign in" link. `/ai/tools/#inbox` and the other hashes open that tab.

## Inbox (no AI)

`record.php` keeps three kinds of record on this site, in the same private data folder: every enquiry (home page form, `/audit/` form, website chat), every support request from `/support/`, and every proposal acceptance from `/proposal/`. They used to be copied to the Epic OS dashboard (`os.durhamweb.design`); nothing on this site posts there any more. Dane reads them in the Inbox tab on `/ai/tools/` and marks them done or archived. They are business records, so they are not deleted automatically. Support requests, proposal acceptances and chat leads also send Dane an email through Web3Forms (the forms already did).

`/ai/tools/` is Dane's private page for all three, plus today's spending.

## Status (no AI)

The Status tab (`/ai/tools/#status`) is the service status board that used to be Epic OS's Monitoring Bay (moved here when Epic OS was retired on 2026-12-16). `status-board.php` reads each company's official status page (Statuspage JSON for Claude, Notion, GitHub, Zapier, GoDaddy, Wealthsimple; Google's Workspace incidents feed), or StatusGator's page for Bell, Stripe, Scotiabank and Capital One, plus a plain load of each of Dane's sites. KOHO and Neo have no readable feed, so their cards only link out. Readings are cached for 5 minutes in the data folder (`status-board.json`); "Check now" re-reads at most once a minute. The tab also shows this server's load, memory, disk and uptime. To add a service, add one entry to `dwdStatusCatalog()`. `lib.php` holds the shared budget, limits, storage and sign-in code.

## Turning it on

The features work as soon as this is deployed, because the API key is already on the server. Two optional lines in `/etc/epic-ops.env` (no comment lines in that file):

1. `AI_TOOLS_PASSWORD=...` a password Dane picks. Without it `/ai/tools/` stays switched off (the public check and the drafts still work; drafts wait on the server until the tools page is on).
2. Recommended: a data folder that survives restarts, owned by the web server user:
   `mkdir -p /var/lib/dwd-ai && chown www-data:www-data /var/lib/dwd-ai && chmod 700 /var/lib/dwd-ai`
   Without it, data goes to the PHP temp folder, which can be cleared on a restart (drafts lost, and the spend ledger starts again from zero, though the Console limit still holds).

To switch one feature off: `AI_ENABLED_LEAD=0`, `AI_ENABLED_AUDIT=0`, `AI_ENABLED_PROPOSAL=0` or `AI_ENABLED_CHAT=0`.

## Budget

Dane's rule: total API spend never over $100 a month. The Claude Console limit is $100 with email alerts at $50 and $75. On top of that, every call from this site is counted in a spend ledger (`spend-YYYYMM.json`, real cost from the API's token counts) and refused before it is made if it would pass a cap:

| Cap | Default | Env key |
|---|---|---|
| All site AI together, per month (chat included) | $40 | `AI_MONTHLY_CAP_USD` |
| Website chat, per day | $1.00, 800 calls | `AI_DAILY_USD_CHAT`, `AI_DAILY_CALLS_CHAT` |
| Lead reply drafts, per day | $0.50, 40 drafts | `AI_DAILY_USD_LEAD`, `AI_DAILY_CALLS_LEAD` |
| Website checks, per day | $1.00, 60 checks | `AI_DAILY_USD_AUDIT`, `AI_DAILY_CALLS_AUDIT` |
| Proposals, per day | $0.50, 30 | `AI_DAILY_USD_PROPOSAL`, `AI_DAILY_CALLS_PROPOSAL` |

Days run on UTC (they reset at 7 PM Toronto time). At Haiku 5.5 prices ($0.10 / $0.50 per million tokens) one website check or draft costs about a fifth of a cent, so a day's caps are far above normal use. Even if every daily cap were used up every day, the monthly cap stops the site at $40, leaving room under the $100 Console limit for other team use. The chat keeps its own 400-messages-a-day limit too.

Public limits per visitor: 3 website checks an hour and 6 a day; 3 drafts an hour and 6 a day. The same page isn't checked twice in 24 hours (the saved report is reused). Sign-in allows 5 tries per 15 minutes.

## Safety

- The website check fetches a URL typed by the public. `inspect.php` only allows http/https on the normal ports, refuses IP addresses and any name that resolves to a private or reserved address, pins curl to the checked address, checks every redirect again (at most 4), and stops at 10 seconds or 2 MB.
- Page text and enquiries are untrusted. The prompts say so, the model answers in a fixed JSON format, and the pages show the answers as plain text (never as HTML).
- Only this site's own pages can call the endpoints (Origin check). The tools need the sign-in cookie (14 days, HttpOnly, Secure, SameSite=Strict).
- Data is kept outside the web root. Drafts and saved checks are deleted after 30 days. Email addresses and phone numbers are not sent to the model.
- The model never sends anything to anyone. Lead drafts open in Dane's Gmail compose window for him to send.

## Testing

Tested on 2026-12-07 against a local stand-in for the Claude API: drafts from both forms, tools sign-in and limits, proposals (generate, edit, public page), website check page rendering from a saved report, every cap, the off switches, the chat still answering and being counted, and blocked addresses (localhost, private IPs, names resolving to private IPs, ports, user:pass URLs). The sandbox had no internet, so fetching a real website and the live Claude API were not tested: check both after deploy with a real URL on `/audit/` and one proposal on `/ai/tools/`.
