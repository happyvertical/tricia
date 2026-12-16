# Tricia

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/static/brand/tricia-full-dark.png" />
  <img src="apps/web/static/brand/tricia-full-light.png" alt="Tricia" width="320" />
</picture>

Tricia is an open source desktop back office for a business owner who runs their business
from spreadsheets. Import an Excel workbook to build an app with lists, forms and reports.
Then ask the built-in assistant to change the app in plain language. Review proposed
changes to the app’s structure before applying them.

**[Download](https://tricia.happyvertical.com/download)** ·
**[Documentation](https://tricia.happyvertical.com/docs)** ·
[Website](https://tricia.happyvertical.com)

## Download and install

Tricia is in **desktop beta**. The current rolling release is **0.1.0**.

| Platform | Installer | How to install |
| --- | --- | --- |
| macOS (Apple silicon) | [Signed and notarized DMG](https://github.com/happyvertical/tricia/releases/download/desktop-latest/Tricia-macos-arm64.dmg) | Open the DMG and drag Tricia to Applications. |
| Windows (x64) | [Signed and timestamped setup EXE](https://github.com/happyvertical/tricia/releases/download/desktop-latest/Tricia-windows-x64-setup.exe) | Run the installer and follow the prompts. |
| Linux (x64, DEB) | [Unsigned DEB](https://github.com/happyvertical/tricia/releases/download/desktop-latest/Tricia-linux-x64.deb) | Open it with your package installer or run `sudo apt install ./Tricia-linux-x64.deb` from the download folder. |

To update manually, download and run the newer installer for your platform. The macOS and
Windows releases also include signed update payloads. See all assets on the [rolling desktop release](https://github.com/happyvertical/tricia/releases/tag/desktop-latest).

## Get started

1. Open Tricia and follow the first-run setup to create your local owner profile.
2. Connect your own AI provider on the welcome screen or skip that step and connect later in
   **Settings → Assistant**. You can use existing lists, forms and reports without an AI
   connection. The assistant and workbook import require one.
3. Open **Import workbook** and choose an `.xlsx` file. Tricia proposes tables and fields,
   checks the staged data against the workbook, and lets you review the result before you
   select **Apply**. Each workbook import creates new tables.

You can use calculated fields in lists and forms and download reports as CSV. Tricia stages
app-structure changes for your review. Ordinary record additions and edits take effect
immediately, and risky changes require explicit approval. When there are no pending changes,
use **History** to undo the latest applied batch.

### Where your data goes

Tricia stores your records in a local database in its data folder on your computer. When
you use the assistant, your request and the app data needed to answer it go to the AI
provider you chose. For a workbook import, the provider receives the workbook's structure,
formulas and a few sample rows. Tricia keeps the full workbook out of the provider request.
Desktop crash and error reporting is off by default. [Read the privacy policy](https://tricia.happyvertical.com/privacy).

## Screenshots

These captures show the app shell running with sample data from a fictional bakery. They were
taken on SMRT 0.76.1 with the assistant disconnected. Dark-theme captures are in
[`docs/screenshots`](docs/screenshots), and [the capture guide](tools/screenshots) explains how to
regenerate them.

<img src="docs/screenshots/07-import.png" alt="Workbook import screen with an Excel file chooser" width="800" />

_Choose an Excel workbook to import._

<img src="docs/screenshots/05-changes-waiting.png" alt="Waiting changes showing two proposed fields and an Apply button" width="800" />

_Review proposed changes before applying them._

<img src="docs/screenshots/02-orders-list.png" alt="Order list with a calculated total column" width="800" />

_Browse the orders in a list._

<img src="docs/screenshots/03-order-form.png" alt="Order details showing quantity, unit price and calculated total" width="800" />

_See the calculated total on an order._

<img src="docs/screenshots/04-report.png" alt="Sales by customer report shown as a bar chart" width="800" />

_View a report as a chart or table and download it as CSV._

<img src="docs/screenshots/06-history.png" alt="Change history with an undo button on the latest batch" width="800" />

_Review the history and undo the latest batch._

## Development

[SMRT](https://github.com/happyvertical/smrt) provides the app shell, assistant and desktop
wrapper. This repository packages them as [Tricia Desktop](apps/desktop) and hosts the
[SvelteKit website](apps/web). For a local app session in your browser, follow the
[published app-shell setup](tools/screenshots#steps).

With Node 26 and pnpm 11, run these commands from the repository root to start the website.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Build the desktop app from its standalone project.

```sh
pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts
pnpm --dir apps/desktop build
```

CI builds and smoke-tests unsigned installers for all three platforms. The release workflow
signs the macOS and Windows installers and publishes the Linux DEB. See
[CONTRIBUTING.md](CONTRIBUTING.md) for validation commands and the [release guide](docs/releasing.md)
for publishing steps.

## Help and contributing

Ask a question in [Discussions](https://github.com/happyvertical/tricia/discussions), file a bug
or feature request in [Issues](https://github.com/happyvertical/tricia/issues/new/choose), or see
[SUPPORT.md](SUPPORT.md) for support options. Report vulnerabilities privately using the steps in
[SECURITY.md](SECURITY.md).

Tricia is released under the [MIT licence](LICENSE).
