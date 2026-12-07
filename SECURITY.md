# Security policy

## Reporting a vulnerability

Report vulnerabilities privately through GitHub:
**<https://github.com/happyvertical/tricia/security/advisories/new>**

Please do not open a public issue or discussion for a vulnerability. Include what you found, the
steps to reproduce it, the version or commit affected, and the impact you expect.

There is no `security@` mailbox yet. This file will be updated when one exists. Until then the
private advisory is the only reporting channel.

## Supported versions

Only the latest release is supported. No release has been published yet, so until the first
release the `main` branch is the only code that receives fixes.

## Scope

In scope: this repository's desktop app packaging (`apps/desktop`), the website and its relay
endpoints (`apps/web`), the release and CI workflows, and the screenshot tooling.

Out of scope here: the app shell, the assistant, workbook import and other framework code. Report
those to [happyvertical/smrt](https://github.com/happyvertical/smrt/security). If you are unsure,
report here and we will route it.

## What not to do

- Do not access, change or delete data that is not yours.
- Do not run denial-of-service, spam or social-engineering attacks against anyone.
- Do not disclose the issue publicly before a fix is available or a disclosure date is agreed.
- Do not include real personal data in your report.

## Disclosure

We follow coordinated disclosure. We will acknowledge and assess reports on a best-effort basis,
work on a fix with you, and publish an advisory when a fix is released. We credit reporters who
want credit. There is no bug bounty.
