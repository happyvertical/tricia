# Tricia

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/static/brand/tricia-full-dark.png" />
  <img src="apps/web/static/brand/tricia-full-light.png" alt="Tricia" width="320" />
</picture>

Tricia is an open source desktop back office for small businesses that work in spreadsheets.
It keeps your records on your computer and gives you a chance to review what an Excel
import will change before you approve it.

**[Download](https://tricia.happyvertical.com/download)** ·
**[Documentation](https://tricia.happyvertical.com/docs)** ·
[Website](https://tricia.happyvertical.com)

## Download and install

Tricia is in **desktop beta**. The [rolling desktop release](https://github.com/happyvertical/tricia/releases/tag/desktop-latest)
currently offers **0.1.0** with App Shell. The Stock and orders setup below is planned
for fresh installs of **0.2.0**.

| Platform              | Installer                                                                                                                                 | How to install                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| macOS (Apple silicon) | [Signed and notarized DMG](https://github.com/happyvertical/tricia/releases/download/desktop-latest/Tricia-macos-arm64.dmg)               | Open the DMG and drag Tricia to Applications.                                                                  |
| Windows (x64)         | [Signed and timestamped setup EXE](https://github.com/happyvertical/tricia/releases/download/desktop-latest/Tricia-windows-x64-setup.exe) | Run the installer and follow the prompts.                                                                      |
| Linux (x64, DEB)      | [Unsigned DEB](https://github.com/happyvertical/tricia/releases/download/desktop-latest/Tricia-linux-x64.deb)                             | Open it with your package installer or run `sudo apt install ./Tricia-linux-x64.deb` from the download folder. |

To update manually, download and run the newer installer for your platform. The macOS and
Windows releases also include signed update payloads.

## Stock and orders in 0.2.0

A fresh 0.2.0 profile will open **Stock and orders**, an app built from SMRT's stock and commerce
recipes. The workbook setup runs on your computer and needs no AI account.

1. Create your local owner profile and choose an Excel (`.xlsx`) workbook for stock or past sales.
2. Choose the data to bring in and map the workbook columns. Review decisions such as product
   codes and units, and check the proposed opening stock or sales history.
3. Approve the reviewed import to save it, then use Stock and orders to manage day-to-day stock
   and sales.

The assistant is a separate choice during setup, and 0.2.0 can run it without a cloud account:

- **On an Apple silicon Mac**, download a model inside Tricia, once (from about 3.4 GB; larger ones
  for Macs with more memory). After that it needs no account and no internet.
- **On any computer with [Ollama](https://ollama.com)** 0.40.22 or newer, install a model there and Tricia finds it.
- **Or connect an online AI** with a ChatGPT plan or an API key. Your question, the conversation
  and the app data needed to answer it then go to that provider.

A model that runs on your computer can use all of the assistant's tools. Tricia grades models by
how well they did in its own test, and a model with a low grade or none asks before every change.
**Settings → All AI settings** lets you give it more or less freedom.

Open the account menu to reach **Support & Privacy**. Crash and error reporting is off by default.

## App Shell and existing profiles

Tricia 0.1.0 opens App Shell. An upgrade to 0.2.0 will reopen your existing App Shell profile
with its records still in place. App Shell and Stock and orders keep separate local data.

In App Shell, you can use existing lists, forms and reports with the AI connection skipped.
Connect your own provider on the welcome screen or under **Settings → Assistant** to use the
assistant or **Import workbook**. The assistant sends your request and the app data it needs
to your chosen provider. App Shell workbook import sends the workbook's structure, formulas
and a few sample rows to propose new tables. You review the staged results before applying
them. For help, choose **Report a problem** in the account menu when available, or use the
link at the bottom of the App Shell page. [Read the privacy policy](https://tricia.happyvertical.com/privacy).

## Screenshots

These captures show the earlier App Shell on SMRT 0.76.1, with sample data from a fictional
bakery and the assistant disconnected. Dark-theme captures are in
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

## ChatGPT integration

The [Tricia Cloud plugin](plugins/tricia-cloud/README.md) is in private development.
Its packaging and synthetic workbook tests run separately from the desktop installer.

## Development

[SMRT](https://github.com/happyvertical/smrt) provides the app shell, assistant, cookbook
recipes and desktop wrapper. This repository packages them as [Tricia Desktop](apps/desktop) and hosts the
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
