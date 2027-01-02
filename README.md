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
currently offers **0.1.0** with App Shell. The next desktop version opens Tricia's application builder on fresh installs.

| Platform              | Installer                                                                                                                                 | How to install                                                                                                 |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| macOS (Apple silicon) | [Signed and notarized DMG](https://github.com/happyvertical/tricia/releases/download/desktop-latest/Tricia-macos-arm64.dmg)               | Open the DMG and drag Tricia to Applications.                                                                  |
| Windows (x64)         | [Signed and timestamped setup EXE](https://github.com/happyvertical/tricia/releases/download/desktop-latest/Tricia-windows-x64-setup.exe) | Run the installer and follow the prompts.                                                                      |
| Linux (x64, DEB)      | [Unsigned DEB](https://github.com/happyvertical/tricia/releases/download/desktop-latest/Tricia-linux-x64.deb)                             | Open it with your package installer or run `sudo apt install ./Tricia-linux-x64.deb` from the download folder. |

To update manually, download and run the newer installer for your platform. The macOS and
Windows releases also include signed update payloads.

## Build and use your own app

In the next desktop version, you can skip AI setup and choose a template such
as **Customers and invoices**. Review what the template adds, then apply it to
start entering records. You can close Tricia and pick up where you left off.

For an offline Excel import, choose **Products and inventory**. Use a sheet
named **Stock** with **Code**, **Item** and **Quantity** in the first row.
Review the opening quantities for the **Shop** location before saving them.

To turn a different workbook into lists or build a blank app with the assistant,
connect your own provider on the welcome screen. You can also connect later
under **Settings → Assistant**.

The assistant sends your request and the app data it needs to your chosen
provider. Workbook import sends the workbook's structure, formulas and a few
sample rows to propose new tables. Review the staged changes before applying
them. Choose **Report a problem** in the account menu when available, or use
the link at the bottom of the page. [Read the privacy policy](https://tricia.happyvertical.com/privacy).

Existing App Shell installations open in the Tricia builder at their original
data path. Previously selected Stock and orders Cookbook profiles continue
to use their own runtime and data. Each profile keeps its records at its original path.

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

[Tricia Desktop](apps/desktop) builds the [application builder](apps/desktop/builder/ORIGIN.md)
and the [Stock and orders compatibility app](apps/desktop/stock-orders/ORIGIN.md)
from this repository. [SMRT](https://github.com/happyvertical/smrt) supplies the SDK
packages and desktop wrapper. For a local app session in your browser, follow the
[desktop guide](apps/desktop/README.md). The [website](apps/web) uses SvelteKit.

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

For [hosted sign-in and offline capture in one Android test app](apps/android/README.md#combined-android-test-build),
run `pnpm build:android:combined /path/to/cloud-endpoints.json` from the repository
root. Notes and photos stay on the device. The hosted-only and standalone
debug builds remain available.

CI builds and smoke-tests unsigned installers for all three desktop platforms. The release workflow
signs the macOS and Windows installers and publishes the Linux DEB. See
[CONTRIBUTING.md](CONTRIBUTING.md) for validation commands and the [release guide](docs/releasing.md)
for publishing steps.

## Help and contributing

Ask a question in [Discussions](https://github.com/happyvertical/tricia/discussions), file a bug
or feature request in [Issues](https://github.com/happyvertical/tricia/issues/new/choose), or see
[SUPPORT.md](SUPPORT.md) for support options. Report vulnerabilities privately using the steps in
[SECURITY.md](SECURITY.md).

Tricia is released under the [MIT licence](LICENSE).
