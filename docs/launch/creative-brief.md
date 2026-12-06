# Creative brief

Status: draft for owner approval. Nothing here is published or paid. Tricia is in development and not released; no signed installer exists.

## Who it is for

Ideal customer: a sole owner or very small business whose operations live in spreadsheets (orders, customers, stock, invoices), who wants real lists, forms and reports without hiring a developer or learning database tools, and who is comfortable connecting their own AI account.

Not for (say so plainly):

- Teams that need several users or permissions. Tricia is for one person, the owner; "you are the only user" (docs).
- Anyone who wants a finished installer today. Nothing is released; running the app shell from source is possible but technical.
- Anyone who wants fully offline AI. The assistant needs the owner's own AI provider.
- Windows users, for now. First builds are macOS (Apple silicon) and Linux (x64).
- Anyone expecting cloud sync or hosted services. Optional cloud services are planned, none are built.

## Before-to-after hook

Before: the business runs on a workbook that only its owner understands, and every new need means more formulas and tabs.

After (the goal, not a measured result): the same data as real lists, forms and reports, changed by telling an assistant what you want, with risky changes waiting for your approval.

Hook lines (all conditional on being "being built", not "available"):

- "Your spreadsheet, as a real app you steer by talking to it."
- "Tricia builds herself from the spreadsheets you already run on." (current homepage headline)
- "The assistant proposes. You approve."

## Proof-backed angles

| Angle                                | Claim we can make                                                                                                                                             | Evidence in the repo                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Start from your workbook             | Import an .xlsx into a reviewed draft, checked against the workbook (row counts, numeric totals) before anything goes live; a failed proof discards the draft | README "Works in the app shell today"; docs #import; smrt app shell            |
| Real lists, forms, calculated fields | Lists and forms with calculated fields such as Total = Quantity x Unit price, shown with the formula and not editable by hand                                 | docs/screenshots/02-orders-list.png, 03-order-form.png; docs #calculated       |
| Reports you can export               | Sales by customer as a chart or table, with CSV download                                                                                                      | docs/screenshots/04-report.png; docs #reports                                  |
| You stay in control                  | Draft is a test copy; publishing is a risky change that waits for Approve or Deny                                                                             | docs/screenshots/05-draft-review.png, 06-approval.png; docs #draft, #approvals |
| Undo                                 | Every change in a history; latest change can usually be undone; removed-field values are archived and restored by undo                                        | docs/screenshots/07-history.png; docs #approvals                               |
| Open source                          | MIT licence, public repo, built on smrt                                                                                                                       | LICENSE, README, github.com/happyvertical/tricia                               |

Screenshot caveat: they show smrt 0.62.0, a made-up bakery with invented data, assistant off, and predate workbook import. Caption accordingly.

## Objection answers

1. "Where is my data?" In a local database on your own machine, in the data folder you chose at setup (README, docs FAQ). Caveat to keep: what the assistant needs to answer you, including your data, goes to the AI provider you chose. For import only structure, formulas and a handful of sample rows are sent, never the whole file (docs #import).
2. "Whose AI account?" Yours: Claude Code or ChatGPT plan, or an API key from Anthropic, OpenAI or Gemini. Tricia does not supply one. Without one the assistant and workbook import are off; existing lists, forms and reports still work (docs FAQ).
3. "Can the assistant break my data?" Changes that could lose or overwrite data (removing a field, changing a type, deleting a record, publishing a draft) wait until you press Approve; the assistant does not decide that. Changes are versioned and the latest can usually be undone. Say "usually", never "always".

## Claims

Allowed (each is in README or docs today):

- Open source, MIT, built on the smrt app shell.
- Not released yet; macOS (Apple silicon) and Linux (x64) first; Windows not yet.
- Data in a local database on the owner's machine.
- Assistant on the owner's own AI account.
- Draft, approval, history and undo as described above; calculated fields; reports with CSV download; .xlsx import with a proof against the workbook.
- Desktop error reporting is strictly opt-in and off by default (docs #privacy).

Off limits:

- Anything implying a download, release, price, date or availability that does not exist.
- Saved time, saved money, accuracy rates, user counts, customers, testimonials, benchmarks.
- "Fully offline", "private AI", "no cloud" (the assistant uses a cloud provider).
- "Safe", "can never lose data", "always undoable".
- "Replaces Excel" or competitor comparisons; roadmap dates; pricing; security or vulnerability statements.
- Screenshots passed off as the final look, or invented data presented as a real business.
- Emojis, hype words ("revolutionary", "transform").
- Wording flagged in positioning: "existing components", "self-hosted", "less computer time" without their caveats.

## Approved CTAs

Before a release exists:

- "See how it works" (homepage)
- "Read the documentation"
- "Follow the build on GitHub"
- "Run the app shell from source" (download page, technical)

After a published, signed release (owner decides when): "Download Tricia for macOS" / "for Linux", with the real version.

Do not use "Buy", "Sign up", "Start free trial", or anything implying pricing.

## Destination URLs and UTM convention

| Purpose                  | URL                                              |
| ------------------------ | ------------------------------------------------ |
| Home                     | https://tricia.happyvertical.com/                |
| Docs                     | https://tricia.happyvertical.com/docs/           |
| Download page            | https://tricia.happyvertical.com/download/       |
| Repo                     | https://github.com/happyvertical/tricia          |
| Releases (after release) | https://github.com/happyvertical/tricia/releases |

Convention: `?utm_source=<platform>&utm_medium=<social|email|video|article|paid>&utm_campaign=<campaignKey>` where campaignKey is one of: `tricia-launch`, `tricia-test`, `tricia-social`, `tricia-educational`, `tricia-lifecycle`, `tricia-house`. Lowercase, no spaces. Example: `https://tricia.happyvertical.com/?utm_source=linkedin&utm_medium=social&utm_campaign=tricia-launch`. No personal data in any parameter. The site records cookieless page views by route template only (docs #privacy), so query strings may not appear in site analytics; verify attribution before relying on it (unverified).

## Channels and approval

Posts go under the HappyVertical accounts on X, LinkedIn and YouTube, through Garrula in Work at Shadow level: the owner approves or edits before anything goes out. Video is made in ergot. Official launch is the owner's call.
