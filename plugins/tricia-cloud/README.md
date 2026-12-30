# Tricia Cloud for ChatGPT

Private integration under development. The package contains the owner workflow,
listing and connection metadata. It needs a compatible Tricia Cloud service.
The public website currently describes the desktop product. No hosted endpoint,
marketplace approval or installation is implied by a successful build.

The first release targets one business owner, one current app, an empty
workspace for the initial Excel import, and reports on saved records.
[Owner guide](owner-guide.md) · [SMRT integration](https://github.com/happyvertical/smrt/issues/6663) · [Tricia tracking](https://github.com/happyvertical/tricia/issues/84)

## Build a private package

From the repository root use Node 26, pnpm 11, Info-ZIP `zip` and `unzip`.

```sh
pnpm install --frozen-lockfile
pnpm --dir apps/desktop install --frozen-lockfile --ignore-scripts
node --test scripts/chatgpt/
node scripts/chatgpt/package.mjs --config plugins/tricia-cloud/private.example.json
```

The example generates a test archive with non-working example URLs. To connect,
supply an untracked JSON file in `dist/chatgpt/` with the same three fields,
using the operator's approved public HTTPS service and issuer URLs. Run the
same command with that file. The two output lines name a plugin directory and
its ZIP. Each invocation uses a fresh directory. The script never connects,
installs, uploads or publishes the plugin.

The host must support Streamable HTTP, a protected resource at `/mcp/remote`,
OAuth client ID metadata documents (CIMD) and the `app-shell.remote` scope.
Browser sign-in and the consent grant serve different purposes. The service
must recheck owner, current tenant and explicit eligibility on each operation.
The feature for installing remote catalog plugins does not grant inbound access.
Do not put credentials or temporary download URLs in the configuration.

## Confirm the service contract

Use an approved private connection and a synthetic owner. Save only the
`tools/list` JSON-RPC response or its `result` in the ignored output directory.
Run the following command against that snapshot.

```sh
node scripts/chatgpt/check-tools.mjs dist/chatgpt/tools-list.json
```

| Tool                    | Input                          | Expected effect                                |
| ----------------------- | ------------------------------ | ---------------------------------------------- |
| `get_workspace`         | Empty object                   | Read workspace and available reports.          |
| `run_report`            | `reportId` from discovery      | Read the selected report against current data. |
| `start_workbook_import` | `file` selected in ChatGPT     | Stage a private draft after consent.           |
| `get_import_review`     | `importId`                     | Read the draft, issues, review link or result. |
| `revise_import`         | `importId`, `revision`, `note` | Revise the draft and recheck the source.       |

The workbook tool is the only operation marked open-world because it fetches
the owner-selected file from an approved external attachment service. The
other four tools stay within the connected workspace. Verify the server
advertises the file parameter in
[`openai/fileParams`](https://developers.openai.com/plugins/reference).
The operator must authorize the actual ChatGPT file delivery origin. Keep
uploads unavailable if the origin is unknown. Record the client, release,
file size and observed result without logging temporary URLs or file content.
A local workbook parse alone cannot establish ChatGPT transport support.

Use the SMRT CLI containing the OpenAI OAuth manifest support to run
`smrt mcp-apps validate --output-dir PATH_TO_PLUGIN_DIRECTORY`.
The CLI in desktop 0.81.0 rejects the OpenAI extension and mistakes the two
public OAuth endpoint fields for credentials. Preserve the required fields.

## Rehearse with two owners

```sh
node scripts/chatgpt/bakery.mjs
```

This writes a synthetic workbook larger than 16 KiB and its independent
expected values to `dist/chatgpt/`. The dates cover the previous complete UTC
month. Use `--as-of 2026-12-30 --out-dir dist/chatgpt/rehearsal` to reproduce
November 2026. Use a fresh directory for a repeat run.

1. Seed owner A with Products and Sales using the expected JSON as the
   reference. The three lines total nine units, Bread five and Cake four.
   Ask for units sold by product. In the browser add the two Cake units
   on the date in `browserAdd`. Close the conversation and reopen the app
   in a new one. Expect Cake six and Bread five, eleven total.
2. Owner B starts empty. Use only Products and Sales. Ignore the hidden
   Production Notes sheet. Confirm Qty means units sold and skip the
   Sales subtotal on row 5. Review and apply in the browser once. Retry
   after a lost response and check that only one version was published.
   After eviction and restart B must still see nine units and A eleven.
3. Exercise failed reconciliation, a stale revision, cancellation, expiry,
   an interrupted import and an attempt to replace the populated workspace.
   Verify that failed attempts leave live records unchanged and staging
   data is cleaned up according to the service policy.
4. Confirm each owner sees only their own app, reports and import. Test
   grant revocation and service eligibility withdrawal separately. The next
   remote call must fail while the owner's browser remains usable.
5. Use a separate resettable reviewer workspace for the five positive
   cases in [review.json](review.json), in order. After case four, add the
   two Cake units in that workspace before case five. Repeat all three
   negative cases without supplying restricted files. Use current-month
   fixtures when recording the walkthrough and at review time. If the UTC
   month changes, regenerate the workbook and refresh the attachment.

## Prepare a review candidate

After the private rehearsal, copy the three service fields into a fresh
configuration and add a `review` object. Supply the actual approved values.

| Field                                   | Value                                              |
| --------------------------------------- | -------------------------------------------------- |
| `websiteURL`, `supportURL`              | Public Cloud product and support pages             |
| `privacyPolicyURL`, `termsOfServiceURL` | Published policies covering Cloud and ChatGPT      |
| `demoURL`, `workbookURL`                | Accessible recording and public synthetic workbook |
| `countries`                             | Array of approved two-letter country codes         |

```sh
node scripts/chatgpt/package.mjs --review --config dist/chatgpt/review-config.json
```

The review build adds test cases, attachment, recording, markets and release
notes. Check the ZIP, run the CLI validator and verify every URL against the
actual deployed release. Confirm the publisher and approved markets, domain
verification, tool and skill scans, reviewer access and the service's recovery
and capacity evidence. Give the reviewer dedicated access through the portal
only. Request separate approval for submission and publication.

Follow the [OpenAI submission process](https://developers.openai.com/plugins/deploy/submission)
and [plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines).
