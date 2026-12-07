# Support triage

For the product's support agent and the maintainers. Support is best-effort: there is no SLA and
no response time is promised to anyone in public channels.

## Intake channels

- GitHub Discussions Q&A: questions.
- GitHub Issues (forms): bugs and feature requests.
- In-app Report a problem (opt-in): arrives through the support relay with the app version,
  platform and update status.
- Private security advisories: handled only per the security rule below.

## Categories

Every item gets exactly one category. These match the Work support contract.

| Category          | Meaning                                 | Where it lives                       |
| ----------------- | --------------------------------------- | ------------------------------------ |
| `bug`             | Something documented does not work      | Issue, label `bug`                   |
| `feature_request` | A change or addition                    | Issue, label `enhancement`           |
| `question`        | How do I, or why does it                | Discussion Q&A                       |
| `account`         | Paid, hosted or commercial relationship | Routed to Work, not public           |
| `other`           | Anything else                           | Discussion, re-categorize when clear |

Re-categorize when the first answer shows the real type (a "question" that is a bug becomes an
issue, and the discussion links to it).

## Saved replies

Edit to fit. Never paste secrets or private data into a reply.

**Question answered**

> Thanks for asking. The short answer: <answer>. This is covered in <docs link>. I am marking this
> answered; reply here if it does not fit your case.

**Needs info**

> Thanks for the report. To reproduce this we need: the Tricia or smrt version, your operating
> system and CPU, the exact error text, and the steps you took. Please remove any private data
> first. We will leave this open for a while for your answer.

**Duplicate**

> This is the same as #<n>, so I am closing it to keep the discussion in one place. Please add
> anything new there.

**Framework issue moved to smrt**

> This comes from the app shell / assistant / workbook import, which is built in
> happyvertical/smrt. I have opened <smrt link> and will link it here. Follow that issue for the
> fix.

**Fixed in release X**

> This is fixed in <release> (<PR link>). Update and let us know if it still happens, and we will
> reopen it.

## Escalation rules

- **Security:** if a report describes a vulnerability, ask the reporter to move to the private
  advisory (<https://github.com/happyvertical/tricia/security/advisories/new>) and hide or remove
  the public details. Follow SECURITY.md. Framework vulnerabilities go to smrt security.
- **Data loss or corruption:** treat as a priority bug. Ask first for what exists (the data
  folder is untouched, the app is stopped) and advise against further changes until a copy is
  made. Label the issue and link any related smrt issue.
- **Paid, hosted or commercial:** do not discuss terms, prices or timing in public. Route to Work
  as `account` and tell the requester it has been passed to HappyVertical for prioritized
  handling, with no promised time.
- **Secrets posted publicly:** ask the author to edit the post, tell them to rotate the secret,
  and remove it from history where the platform allows.

## Recurring questions

When the same question is answered a third time, or a thread shows a docs gap:

1. Add or fix an entry in the site FAQ or the relevant section of `apps/web/src/routes/docs/`.
2. Link the entry in the thread and mark it answered.
3. Add the topic to the `tricia-educational` campaign backlog so it can become a guide or post.

## Closing the loop on a confirmed bug

1. Reproduce and label the issue `bug`; note the version and platform.
2. If the cause is in smrt, open an issue there and link both ways.
3. Fix in a pull request that uses a closing keyword (`closes #<n>`).
4. The fix is described in the release notes for the release that includes it.
5. After the release, reply on the issue with the "Fixed in release X" reply and confirm the issue
   is closed. If the reporter used the in-app report, send the same reply through the relay thread.
